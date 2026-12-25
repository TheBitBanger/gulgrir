# Install

Requires Docker with Compose.

## compose.yml

In an empty directory, copy or download [`compose.yml`](../../compose.yml), the required
stack of app and database:

```
curl -fsSLO https://github.com/TheBitBanger/gulgrir/releases/latest/download/compose.yml
```

The file is yours from then on, and an upgrade never replaces it. Edit it, add to it, such as
the optional [backup service](backups.md#back-up-on-a-schedule), or move its services into a
[stack of your own](#a-stack-of-your-own).

The command takes the file from the newest release, and the file names that release in the
app's image line. For another release from `v4` on, put its version in the address:
`https://github.com/TheBitBanger/gulgrir/releases/download/v4/compose.yml`.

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

1. Read the [notes](../../CHANGELOG.md) of every release after yours, up to the one you want.
   Each has a "What you must do" part.
2. [Back up](backups.md).
3. In your compose file, change the version in the app's image line. For `v4`:

   ```yaml
       image: ghcr.io/thebitbanger/gulgrir:v4
   ```

   If the line has `GULGRIR_VERSION` in it, your file is from before `v4`. Write the version
   there instead, so an update tool can [tell you about releases](#hear-about-releases). If
   you leave the line, it still works: change `GULGRIR_VERSION` in `.env` if you set it
   there, and otherwise it runs the newest release.
4. Pull and restart:

   ```
   docker compose down
   docker compose pull
   docker compose up -d
   ```

Migrations run on start. Everything else in your compose file and `.env` stays as it is,
unless the notes say otherwise. The start-up log lists any old setting name to rename.

If your compose file sets `entrypoint:` or `command:` for the app, as this guide's first one
did, delete those lines. The first release after 2027-10-10 stops accepting them.

### Hear about releases

- **With an update tool.** A tool that watches the images in your compose file, such as
  Dependabot, proposes each new release and shows its notes. The image line must name a
  version, like `v4`. A tag such as `dev`, or a variable, gives the tool nothing to compare.

  It also proposes new major versions of PostgreSQL. Don't accept one by itself: the database
  can't start on it until you [move your data](#move-to-another-major-version). To stop these
  proposals in Dependabot, add this to the entry in your `dependabot.yml`:

  ```yaml
      ignore:
        - dependency-name: postgres
          update-types: ["version-update:semver-major"]
  ```

- **Without one.** GitHub can notify you, with a free account. On
  [gulgrir's page](https://github.com/TheBitBanger/gulgrir), choose Watch, then Custom, then
  Releases.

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
