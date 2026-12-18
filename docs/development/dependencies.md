# Dependencies

How packages are added, locked and updated. The rules below bind the new app; the Django
stack keeps what it has until it is retired.

## New app

The new app's packages are managed with pnpm in `app/` and installed from
`app/pnpm-lock.yaml`. A version must be public for seven days before it installs
(`minimumReleaseAge` in `app/pnpm-workspace.yaml`), so a hijacked release is usually caught
before it reaches us. A security fix younger than that is let in by name with
`minimumReleaseAgeExclude`.

In the dev container the packages live in their own volume over `app/node_modules`, so
packages built for the host and for the container never mix; `make check` installs them
there from the lockfile.

## Updates

Dependabot (`.github/dependabot.yml`) opens one grouped pull request a month for the new
app's packages and one for the GitHub Actions, against `dev`. It waits seven days after a
version's release, matching the minimum age. CI checks each pull request's branch; merge it
when it passes.

## Pinning

| What                         | Pinned by | Why |
| ---------------------------- | --------- | --- |
| New app packages             | lockfile  | Exact versions, updated only through Dependabot or by hand. |
| GitHub Actions               | commit SHA, with the version in a comment | A tag can be moved to other code, and the publish workflow holds the token that pushes images. |
| Tools the Dockerfile downloads | version and SHA-256 checksum | Same risk as a moved tag. |
| Base images and `postgres`   | tag       | Rebuilds and `docker compose pull` pick up security fixes with no work. |

## Django stack

Python dependencies are managed with Poetry on the host (`poetry install`, `poetry lock`).
Don't run Poetry inside the dev container: the bind mount exposes the host's `.venv`, and
Poetry in the container replaces it with one the host can't use. The root `package.json`
holds the Django screens' front-end tools, managed with npm.
