# Dependencies

How packages are added, locked and updated.

## Minimum age

A version is locked only once it has been public for seven days, so a hijacked release is
usually caught before it reaches us. A security fix younger than that is let in by package
name; remove the name once the fix is seven days old.

| Packages | Minimum age set by | Younger fix let in by |
| -------- | ------------------ | --------------------- |
| New app  | `minimumReleaseAge` in `app/pnpm-workspace.yaml` | `minimumReleaseAgeExclude`, in the same file |
| Python   | `solver.min-release-age` in `poetry.toml` | `poetry config --local solver.min-release-age-exclude <package>`, then `poetry update --lock <package>`; undo with `poetry config --local --unset solver.min-release-age-exclude` |

The Django screens' browser libraries, in the root `package.json`, have no minimum age.

## New app

The new app's packages are managed with pnpm in `app/` and installed from
`app/pnpm-lock.yaml`.

In the dev container the packages live in their own volume over `app/node_modules`, so
packages built for the host and for the container never mix; `make check` installs them
there from the lockfile.

## Updates

Dependabot (`.github/dependabot.yml`) opens one grouped pull request a month for the new
app's packages, one for the Python packages and one for the GitHub Actions, against `dev`. It
waits seven days after a version's release, matching the minimum age. The Python one changes
only `poetry.lock`, within the ranges in `pyproject.toml`. CI checks each pull request's
branch; merge it when it passes.

## Known security holes

`make check` fails when a published advisory names a package a release ships
([checks](checks.md#make-check)), so it can fail on a change that touched no dependency.
Update the package, letting in a [younger fix](#minimum-age) if needed.

When no version fixes the advisory yet, exempt it by its id, under a comment naming the
package:

| Check                 | Exempted with |
| --------------------- | ------------- |
| `pip-audit (shipped)` | `--ignore-vuln <id>` on its `pip-audit` command in `scripts/check.sh` |
| `pnpm audit`          | the id under `auditConfig.ignoreGhsas` in `app/pnpm-workspace.yaml`. Never `--ignore` in the script: it writes the id to that file and passes without judging the other findings. |
| `npm audit (shipped)` | npm has no option for it; the command in `scripts/check.sh` has to filter the id out of `npm audit --json` |

Remove the exemption when the fix is out.

## Pinning

| What                         | Pinned by | Why |
| ---------------------------- | --------- | --- |
| New app and Python packages  | lockfile  | Exact versions, updated only through Dependabot or by hand. |
| GitHub Actions               | commit SHA, with the version in a comment | A tag can be moved to other code, and the publish workflow holds the token that pushes images. |
| Tools the Dockerfile downloads | version and SHA-256 checksum | Same risk as a moved tag. |
| Base images                  | tag       | Rebuilds pick up security fixes with no work. |
| `postgres` in `compose.yml`  | major version and Debian release, as in `16-trixie` | `docker compose pull` picks up security fixes with no work. Another major version can't read the data, and another Debian release can break its indexes ([design](../system/design.md#compose-files)). |

`compose.yml` names the lowest PostgreSQL version gulgrir supports, so `make check` runs on
that one. When a new major version comes out, check it once as SYS-V37 in the
[system design](../system/design.md#verification) says, then name it as the newest checked in
[install](../operations/install.md#postgresql-versions).

## Django stack

Python dependencies are managed with Poetry 2.4 or newer on the host: `poetry install`
installs them, and `poetry update --lock` updates the lockfile alone. Older versions can't
apply the minimum age and refuse to run.
Don't run Poetry inside the dev container: the bind mount exposes the host's `.venv`, and
Poetry in the container replaces it with one the host can't use. The root `package.json`
holds the Django screens' front-end tools, managed with npm.
