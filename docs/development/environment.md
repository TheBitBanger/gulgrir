# Development environment

Development runs in Docker Compose: `compose.yml`, the stack installs start from, with
`compose.dev.yml` on top to build the app locally, mount the repository into it and set
`GULGRIR_DEBUG` to `true`. The dev app container builds the Dockerfile's `qa` target, which
carries the lint, type and security tools; published images build the `runtime` target. The
dev stack has no backup service. The app listens on 8765
(`GULGRIR_PORT`), and Compose reads `.env` as described in
[configuration](../operations/configuration.md).

After cloning, turn on the repository's pre-push hook, which runs `make check` before every
push ([checks](checks.md#before-every-push)):

```
git config core.hooksPath .githooks
```

| Task                                  | Command            |
| ------------------------------------- | ------------------ |
| Start db and app                      | `make dev-up`      |
| Start after dependency or Docker changes | `make dev-build` |

The dev container starts like an install's, through the image's entrypoint
([design](../system/design.md#start-up)): gunicorn behind the new app's front
door. Because `GULGRIR_DEBUG` is true, changes show up as you save them:

| You edit       | What happens |
| -------------- | ------------ |
| `app/web/`     | The open page updates in place and keeps what you typed. |
| `app/src/`     | Node restarts and the open page reloads. |
| Python in `src/` | gunicorn restarts; reload the page. |

All three are bind-mounted. A change to the entrypoint, the Dockerfile or dependencies needs
`make dev-build`.

The dev stack needs `GULGRIR_DEBUG` on. With it off, Django pages answer 500, because the
mounted `src/` hides the static files collected into the image, and the new app's screens
answer 404, because the `qa` image holds no built ones. `make smoke-test-image` runs the
release image, which has both, with it off.

Migrations run when the app container starts. The first start on an empty database also
creates a superuser, and stops unless `.env` sets `GULGRIR_ADMIN_USER` and
`GULGRIR_ADMIN_PASSWORD`; set both in your dev `.env`.

## Django commands

The database host is `db`, reachable only on the Compose network, so run Django commands in
the container:

```
docker compose -f compose.yml -f compose.dev.yml exec app python /app/src/manage.py <command>
```

`makemigrations` needs the bind mount so new migration files land on the host.

After a migration changes a table the new app uses, regenerate its schema from the dev
database and commit the result unedited:

```
docker compose -f compose.yml -f compose.dev.yml exec -w /workspace app pnpm -C app db:pull
```

## Restore a production backup

A release rehearsal runs on a copy of production's data. The dumps are `pg_dump` custom
format, so the dev database container restores them itself. This replaces the dev data, so
dump it first if you want it back:

```
docker compose -f compose.yml -f compose.dev.yml exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > backups/dev_pre_restore.dump
scp <prod host>:<prod install>/backups/<dump file>.dump backups/
docker compose -f compose.yml -f compose.dev.yml stop app
docker compose -f compose.yml -f compose.dev.yml exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < backups/<dump file>.dump
make dev-up
```

`backups/` is ignored by git. Migrations newer than the dump apply when the app starts.
