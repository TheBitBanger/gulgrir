# Install

Requires Docker with Compose.

## compose.yml

In an empty directory, copy or download [`compose.yml`](../../compose.yml), the required
stack of app and database:

```
curl -fsSLO https://raw.githubusercontent.com/TheBitBanger/gulgrir/dev/compose.yml
```

The file is yours from then on, and an upgrade never replaces it. Edit it, add to it, such as
the optional [backup service](backups.md#back-up-on-a-schedule), or move its services into a
[stack of your own](#a-stack-of-your-own).

It runs the image `GULGRIR_VERSION` names, `dev` until the first release is promoted. To pin
a release `rN`, download from `rN` instead of `dev` and set `GULGRIR_VERSION=rN` in `.env`;
[releasing](../development/releasing.md) says what each tag means.

## .env

Write a `.env` next to `compose.yml`, with the secrets and first administrator
[configuration](configuration.md#minimal-env) asks for. Every other setting has a default.

## Start

```
docker compose up -d
```

Visit `http://localhost:8765`. Migrations run automatically when the container starts.
`docker ps` shows the app container as unhealthy when Django's sign-in page, `/login/`,
answers anything but 200 or doesn't answer; the container keeps running, so read its log
before restarting it. On
first run the entrypoint creates a superuser from `GULGRIR_ADMIN_USER` /
`GULGRIR_ADMIN_PASSWORD`, and stops if either is missing; the Django admin is an
operational fallback, not the product UI.

If the sign-in screen doesn't work, sign in at `http://localhost:8765/login/` instead: the
previous screen stays available and signs you in to the whole app.

A reverse proxy in front is optional and not bundled; see
[configuration](configuration.md#behind-a-reverse-proxy).

## A stack of your own

The app runs in any stack that gives it:

- your `.env`, passed to its container with `env_file:`;
- a way to reach the container's port 8765, such as a published port or a reverse proxy;
- a [supported PostgreSQL](#postgresql-versions) that the `GULGRIR_DB_*`
  [settings](configuration.md#settings) lead to.

## Upgrade

[Back up](backups.md) first. If you pinned a release, set `GULGRIR_VERSION` to the new one.
Then:

```
docker compose down
docker compose pull
docker compose up -d
```

Migrations run on start. Your compose file and `.env` stay as they are; the start-up log
lists any old setting name to rename. A release that needs a change to either is marked as a
breaking change, and the lines to change are added here:

- **First release after 2027-10-10**: it stops accepting the `entrypoint:` and `command:`
  lines that this guide's first compose file set for the app. If yours has them, delete
  them; you can do it today.

## PostgreSQL versions

Gulgrir works with PostgreSQL 16 and newer. The newest version it has been checked on is 19.
You choose the version, in the database's image tag: `postgres:16-trixie` in `compose.yml`.

- `16` is the major version. `docker compose pull` brings its fixes. Another major version
  can't read your data until you [move it](#move-to-another-major-version).
- `trixie` is the Debian release inside the image. Keep it in the tag: another one can sort
  text differently, which damages the database's indexes. Changing it takes the same steps as
  a new major version. If your file says only `postgres:16`, make it `postgres:16-trixie`.

### Move to another major version

Go straight to the newer version you want, however many you skip. You can't move back to an
older one this way.

1. If you run the backup service, remove it, because it can't dump PostgreSQL 17 or newer:
   run `docker compose rm -sf backup`, then delete it from your compose file.
2. Stop the app, so nothing changes during the move: `docker compose stop app`.
3. [Back up by hand](backups.md#back-up-by-hand).
4. In your compose file, give the database the new image and a new, empty volume. For
   PostgreSQL 19:

   ```yaml
     db:
       image: postgres:19-trixie
       volumes:
         - pgdata19:/var/lib/postgresql

   volumes:
     pgdata:
     pgdata19:
   ```

   Change only these lines and keep the others. From version 18 on, the volume goes at
   `/var/lib/postgresql`, as here. For 17 it goes at `/var/lib/postgresql/data`.
5. Start the new database: `docker compose up -d db`. Wait until
   `docker compose exec db pg_isready -h localhost` says `accepting connections`.
6. [Restore](backups.md#restore) the dump. Its last command starts the app again.

The old volume, `pgdata`, still holds your data as it was. To go back, undo step 4 and run
`docker compose up -d`; what you added since the move stays behind in the new volume.
