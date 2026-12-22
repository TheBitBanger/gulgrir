# Checks

Everything that judges a change automatically, and when it runs. Two targets hold them all
([0010](../system/decisions/0010-every-push-is-checked-as-on-the-developers-machine.md)):

| Target                  | Runs                                    | Where |
| ----------------------- | --------------------------------------- | ----- |
| `make check`            | every check a commit must pass          | locally before every commit and push, and in CI on every push to any branch |
| `make smoke-test-image` | the release image's build and smoke test | locally before a release, and in the publish workflow before anything is pushed |

Each verification item in a domain's `design.md` names its method: test, inspection,
demonstration or analysis. They run as follows:

| Kind              | What it is                                                                                     | When it runs |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------ |
| test: code test   | Automated test of logic we wrote, run by `make check`                                          | before every commit |
| demonstration: probe | A manual check, such as `curl` against the dev stack, that an invariant holds where it rests on a library or on wiring rather than on our logic | once, when the invariant is set up or its wiring changes |
| test: image smoke test | `make smoke-test-image`: builds the release image and starts it through `compose.yml`, as an install does, on a fresh database | before a release, and in the publish workflow before anything is pushed |
| demonstration: rehearsal | Restore a copy of the production backup into dev, run the release on it, and compare          | before a release that changes data or routing |
| inspection        | A checklist read against the change                                                           | at the commit checkpoint |

## make check

`make check` runs `scripts/check.sh` in the dev container, so results don't depend on the
host. It runs every check in full, even after one fails, prints one line per check, and
shows a check's output only when it fails.

| Checks           | Tools |
| ---------------- | ----- |
| tests            | Django's test runner; Vitest for the new app |
| lint             | ruff, djlint, stylelint; Biome for the new app, with warnings as errors |
| format           | `ruff format --check`; Biome for the new app |
| types            | mypy; `tsc` for the new app |
| build            | Vite builds the new app's screens into a temporary folder |
| Django           | `check --deploy` |
| secrets          | gitleaks, over the staged changes and over every commit in history |
| dependencies     | the new app installs from its lockfile; `pnpm audit`; pip-audit and `npm audit` for the Django side |

Any failure fails the run, except bandit and the audits of the Django side's development
tools, which no install receives: they print a one-line warning naming the command that lists
their findings
([0017](../system/decisions/0017-a-known-hole-in-a-shipped-package-fails-the-check.md)). The
audits of what a release ships fail it:

| Check                 | Judges | Fails on |
| --------------------- | ------ | -------- |
| `pip-audit (shipped)` | the main group in `poetry.lock` | any finding |
| `npm audit (shipped)` | `dependencies` in the root `package.json` | any finding |
| `pnpm audit`          | every package of the new app | high and critical findings |

They read the lockfiles, not what the dev container has installed.
[Dependencies](dependencies.md#known-security-holes) says what to do when one fails.

No check changes the code; only ignored tool caches get written. The formatters report what
to change and you change it; `pnpm -C
app fix` applies Biome's fixes when you ask it to.

The full-history secret scan takes about a second today. When it grows slow, scan only the
commits not yet pushed.

### Before every push

`.githooks/pre-push` runs `make check` and refuses the push when it fails. Git runs hooks
from the repository only once each clone opts in; [environment](environment.md) gives the
step. The hook checks the working tree, so uncommitted changes count toward its result.

### In CI

`.github/workflows/check.yml` runs `make check` on every push to any branch, after writing
an `.env` with throwaway secrets and the first superuser, which the dev stack needs to
start. It builds the same dev image the local stack uses, so only the host differs. It
checks out the whole history for the secret scan.

## make smoke-test-image

`scripts/smoke-test-image.sh` starts the image through `compose.yml`, copied unchanged into
an empty directory beside an install's `.env`, and checks it as an install would see it.
Locally it builds the `runtime` image first, labelled `org.opencontainers.image.version`
`local`, and removes it afterwards. Given `SMOKE_IMAGE`, an image already on the host, it
tests that image instead and leaves it in place; the publish workflow uses this
([releasing](releasing.md)).

## Environment

Django's test runner creates a disposable test database on the Compose PostgreSQL and drops
it after the run; each test case runs in a transaction rolled back at its end.

The new app's tests form two Vitest projects. Those in `app` touch nothing outside the process.
Those in `database` share one database on the Compose PostgreSQL, created for that run by
Django's migrations and dropped at its end. Several runs can go on at once, and a run drops what
an interrupted one left behind. What these tests write is committed, so each one:

- creates its own users and items, with the helpers in `app/test/app-on-database.ts`;
- reads and changes only its own rows;
- takes fixed values that must be unique, such as a user's id in a session Django signed or a
  library title, that no other test uses.

A new test file that needs the database goes in the `database` project's list in
`app/vitest.config.ts`.

The image smoke test runs `compose.yml` from a temporary directory under its own project name,
so it never touches the dev stack, and removes its containers, volume and directory afterwards.
Nothing else is shared.
