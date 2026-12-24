import { execFileSync, spawnSync } from "node:child_process";
import {
    chmodSync,
    cpSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The deploy scripts run against stand-ins for docker, git and curl that
// write down how they were called: no daemon, no network.
const deployDir = resolve(__dirname, "../deploy");
let dir: string;
let log: string;

function stub(name: string, body: string) {
    const file = join(dir, "bin", name);
    writeFileSync(
        file,
        `#!/usr/bin/env bash\necho "${name} $*" >> "${log}"\n${body}\n`,
    );
    chmodSync(file, 0o755);
}

function run(script: string, args: string[] = [], env = {}) {
    const result = spawnSync("bash", [join(dir, "deploy", script), ...args], {
        encoding: "utf8",
        env: {
            HOME: dir,
            PATH: `${join(dir, "bin")}:/usr/bin:/bin`,
            ...env,
        },
    });
    const calls = existsSync(log)
        ? readFileSync(log, "utf8").trim().split("\n")
        : [];
    return { ...result, calls };
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "deploy-scripts-"));
    log = join(dir, "calls.log");
    mkdirSync(join(dir, "bin"));
    mkdirSync(join(dir, "deploy"));
    for (const name of ["deploy.sh", "check.sh", "update-data.sh"])
        cpSync(join(deployDir, name), join(dir, "deploy", name));
    stub("git", 'case "$1" in rev-parse) echo abc1234 ;; esac');
    stub("curl", "exit 7");
    stub("crontab", "exit 1");
    stub("docker", "exit 0");
});

afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
});

describe("deploy.sh", () => {
    it("fetches the base images and renews the OS updates on every build", () => {
        const { status, calls } = run("deploy.sh", ["--no-pull"]);
        expect(status).toBe(0);
        const builds = calls.filter((c) => / build /.test(c));
        expect(builds).toHaveLength(1);
        expect(builds[0]).toMatch(/ --pull /);
        expect(builds[0]).toMatch(/ --build-arg OS_UPDATES=\d+ /);
        expect(builds[0]).toMatch(/ web api$/);
    });
});

describe("update-data.sh on the server", () => {
    const order = (calls: string[]) =>
        calls.map((c) =>
            / build /.test(c) ? "build" : / run /.test(c) ? "run" : c,
        );

    it("builds the updater fresh, runs it, and removes its image", () => {
        const { status, calls } = run("update-data.sh", [], {
            AREA: "munich",
        });
        expect(status).toBe(0);
        expect(order(calls)).toEqual([
            "build",
            "run",
            "docker image rm jetlag-updater",
        ]);
        expect(calls[0]).toMatch(/ --pull .*OS_UPDATES=\d+ updater$/);
        expect(calls[1]).toContain("AREA=munich");
    });

    it("removes the image after a failed run and keeps the failure", () => {
        stub("docker", 'case "$*" in *" run "*) exit 3 ;; esac');
        const { status, calls } = run("update-data.sh");
        expect(status).toBe(3);
        expect(calls.at(-1)).toBe("docker image rm jetlag-updater");
    });

    it("keeps a good run good when the image can't be removed", () => {
        stub("docker", 'case "$*" in "image rm"*) exit 1 ;; esac');
        expect(run("update-data.sh").status).toBe(0);
    });
});

describe("check.sh and the api container's package managers", () => {
    // Runs the script's own look inside the container against a folder here.
    const inContainer = (body: string) =>
        stub("docker", `case "$*" in *" exec "*) ${body} ;; esac`);
    const line = (out: string) =>
        out.split("\n").find((l) => l.includes("package manager"));

    it("fails when npm is there", () => {
        inContainer("echo /usr/local/lib/node_modules/npm; echo looked");
        const { status, stdout } = run("check.sh");
        expect(status).toBe(1);
        expect(line(stdout)).toMatch(/^FAIL .*node_modules\/npm/);
    });

    it("is ok when none is there", () => {
        inContainer("echo looked");
        expect(line(run("check.sh").stdout)).toMatch(/^ok /);
    });

    it("doesn't say ok when it couldn't look", () => {
        inContainer("exit 1");
        expect(line(run("check.sh").stdout)).toMatch(/^FAIL .*couldn't look/);
    });
});

describe("the scripts", () => {
    it("are valid bash", () => {
        for (const name of ["deploy.sh", "check.sh", "update-data.sh"])
            execFileSync("bash", ["-n", join(deployDir, name)]);
    });
});

describe("Dockerfile", () => {
    const stages = readFileSync(join(deployDir, "Dockerfile"), "utf8").split(
        /^FROM /m,
    );
    const stage = (name: string) =>
        stages.find((s) => s.split("\n")[0].endsWith(` AS ${name}`))!;

    it.each([
        ["api", /apk upgrade/],
        ["updater", /apt-get upgrade/],
    ])("%s: OS updates behind OS_UPDATES, no package managers", (name, up) => {
        const text = stage(name);
        // Docker reuses a layer unless an ARG it can see has changed.
        expect(text.indexOf("ARG OS_UPDATES")).toBeGreaterThan(-1);
        expect(text.indexOf("ARG OS_UPDATES")).toBeLessThan(text.search(up));
        for (const path of [
            "/usr/local/lib/node_modules",
            "/opt/yarn-*",
            "/usr/local/bin/npm",
            "/usr/local/bin/npx",
            "/usr/local/bin/corepack",
        ])
            expect(text).toContain(path);
    });
});
