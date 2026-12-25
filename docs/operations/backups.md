# Backups and restores

There are two ways to back up, and one way to restore both:

- [By hand](#back-up-by-hand), with the database's own tools. Works on every PostgreSQL
  version gulgrir supports.
- [On a schedule](#back-up-on-a-schedule), with an optional service. Works only up to
  PostgreSQL 16.

If your database service isn't called `db` or your app service `app`, use your names in the
commands.

## Back up by hand

Run this beside your compose file. It writes a dump of the whole database to a new file
there:

```
docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > gulgrir-$(date +%F-%H%M).dump
```

If it prints an error, the file is incomplete: delete it.

## Back up on a schedule

The backup service runs the standalone
[kethuroth](https://github.com/TheBitBanger/kethuroth) image, which documents every option,
and writes dumps to `./backups` on the host. It carries the PostgreSQL 16 tools, which
refuse to dump a newer database.

### Turn it on

Add it under `services:` in your compose file:

```yaml
  backup:
    image: ghcr.io/thebitbanger/kethuroth:v0.1.1
    restart: unless-stopped
    env_file: .env
    environment:
      POSTGRES_USER: ${GULGRIR_DB_USER:-${POSTGRES_USER:-gulgrir}}
      POSTGRES_PASSWORD: ${GULGRIR_DB_PASSWORD:-${POSTGRES_PASSWORD:-}}
      POSTGRES_DB: ${GULGRIR_DB_NAME:-${POSTGRES_DB:-gulgrir}}
      POSTGRES_HOST: ${GULGRIR_DB_HOST:-${POSTGRES_HOST:-db}}
      POSTGRES_PORT: ${GULGRIR_DB_PORT:-${POSTGRES_PORT:-5432}}
    depends_on:
      - db
    user: "${BACKUP_UID:-1000}:${BACKUP_GID:-1000}"
    volumes:
      - ./backups:/backups
```

It runs as `BACKUP_UID`:`BACKUP_GID`, 1000:1000 unless `.env` sets them. Create `backups/`
owned by that user before starting it: Docker creates a missing one owned by root, and the
service can't write to it. Then `docker compose up -d`.

### Back up now

```
docker compose run --rm backup backup
```

### How long dumps are kept

After every backup, manual ones included, the service deletes the dumps in `backups/` older
than `BACKUP_RETENTION_DAYS`, 7 by default, and all but the newest `BACKUP_RETENTION_COUNT`,
30 by default. It doesn't spare dumps you made by hand. To keep every dump, set both to `0`
in `.env` and recreate the service with `docker compose up -d`.

## Restore

This replaces what is in the database. Stop the app, and any other service that connects to
the database:

```
docker compose stop app
```

Restore the dump, made either way, then start the app:

```
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction' < <dump file>.dump
docker compose start app
```

If the restore prints an error, it changed nothing.
