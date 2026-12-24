# Round 50, 2026-12-24: Security updates in the Docker images

Model: Opus 5.6. Budget: a fix from a scan.

Asked (pasted by the owner): Arcane's Trivy scan of 2026-12-24 lists fixable critical and high findings in the api, updater, photon, overpass and web images. (1) `deploy.sh` fetches the base images and never takes OS updates from the cache; (2) api: Alpine updates, no package managers, say where `tar` and `undici` come from; (3) updater: the same; (4) which of photon and overpass run when, move photon to a fixed release, can a data-build image be removed after use; (5) `check.sh` fails when npm is in the api container.

Answers used: none.

Did:
- **`deploy/Dockerfile`** (flagged): `api` runs `apk upgrade`, `updater` runs `apt-get upgrade`, both behind `ARG OS_UPDATES`; both delete npm, npx, corepack and yarn.
- **`deploy/deploy.sh`** (flagged): `build --pull --build-arg OS_UPDATES=<now> web api`; it no longer builds the updater.
- **`deploy/update-data.sh`, `deploy/docker-compose.yml`** (flagged): the updater image is built fresh, run, and removed, also after a failed run (whose exit code is kept).
- **`deploy/check.sh`** (flagged): fails when a package manager is in the api container, or when it couldn't look.
- **Tests first:** `tests/deployScripts.test.ts` (10; 8 seen failing): the scripts against stand-ins for docker, git and curl, and the Dockerfile's two stages.

Found: `tar`, `undici`, `brace-expansion` and `http-cache-semantics` are in `/usr/local/lib/node_modules/npm/node_modules` of the base image, not in our bundle. The base image of 2026-12-16 still has tar 7.5.22, so fetching it isn't enough. Photon and Overpass left the stack in rounds 22 and 23; their images are leftovers, so there was no photon to update (`docker image prune` only removes untagged images). `nginx:stable-alpine` of 2026-12-09 has nginx 1.30.9 but still busybox 1.37.0-r31 (Q61).

Checked: vitest 588 passed; both builds; Playwright's full run had 92 passed, 8 skipped, 12 timed out with the laptop's load at about 90 (exit 1), and those 12 passed when rerun (exit 0); no app code changed. The two stages' `RUN` steps ran on the real base filesystems in an unprivileged sandbox: the API started and answered its health check, the backup's SQLite copy worked, and the updater's tools are there. Not checked: a Docker build, the scan, a real data build (S10). `npm run lint:check` fails only on the untracked `dashfolio-ui-review/`.
Root-run files changed: the five above.
Decisions: decisions.md, round 50. Steps added: S10. Questions added: Q61.
Commit message: Round 50: security updates in the Docker images (current base images and OS updates on every build, no npm in api and updater, the updater image removed after each data build, check.sh fails if npm is back)
