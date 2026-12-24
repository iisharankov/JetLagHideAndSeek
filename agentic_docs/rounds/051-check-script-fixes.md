# Round 51, 2026-12-24: check.sh's far areas and crontab checks

Model: Opus 5.6. Budget: quick.

Asked: the owner pasted the server's output after round 50 and the Toronto build.

Answers used: S10 done (images clean of npm, old images removed, no leftover data), S9 done ("Areas: Munich, Toronto", "Done (toronto)"; the updater image was removed afterwards).

Did:
- **`deploy/check.sh`** (flagged): far areas are found in `areas.json` as jq writes it (a space after the colon), where before none was checked and nothing was said; an empty list says so; the crontab check looks for this checkout's full path, since it said ok for Firefly's and Dashfolio's `backup.sh`.
- **`.gitignore`, `.dockerignore`**: `deploy/backups` stays out of git and image builds (it holds the games database and the push keys).
- **Tests first:** 4 more in `tests/deployScripts.test.ts`, 3 seen failing.

Checked: vitest, the script tests against stand-ins, Prettier and eslint on the changed files. Not run: Playwright and the builds, because no app code changed. Not checked: the new `check.sh` on the server; the Arcane rescan.
Root-run files changed: `deploy/check.sh`.
Commit message: Round 51: check.sh checks the far areas and this project's own crontab line, backups kept out of Docker builds
