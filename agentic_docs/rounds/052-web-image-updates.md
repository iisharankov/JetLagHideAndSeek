# Round 52, 2026-12-24: OS updates in the web image

Model: Opus 5.6. Budget: quick.

Asked (pasted by the owner): the scan after the deploy shows `jetlag-api` clean and `jetlag-web` with 9 high rows: busybox, busybox-binsh and ssl_client 1.37.0-r31 (CVE-2026-124747, CVE-2026-140044, CVE-2026-38754; fixed in r35). Give the web stage the api stage's `ARG OS_UPDATES` and `apk upgrade --no-cache`.

Answers used: Q61, yes (in chat).

Did:
- **`deploy/Dockerfile`** (flagged): the web stage installs the OS updates behind `ARG OS_UPDATES`, before our nginx config is copied in. `deploy.sh` already passes the number to `web`, so it didn't change.
- **Test first:** `tests/deployScripts.test.ts` checks the web stage as well; seen failing.

Checked: vitest 595 passed; types, eslint and Prettier clean on the changed files. The step ran on the real `nginx:stable-alpine` files (of 2026-12-09) in an unprivileged sandbox: the three packages went to r35, zlib to 1.4-r0, apk-tools to 3.0.15-r0, nginx stayed 1.30.9-r1; nginx then served the built app with `web.conf`, and the health check's command worked. Not run: Playwright and the builds, because no app code changed. Not checked: a Docker build and the scan (S11).
Root-run files changed: `deploy/Dockerfile`.
Decisions: decisions.md, round 52. Steps added: S11.
Commit message: Round 52: OS updates in the web image too
