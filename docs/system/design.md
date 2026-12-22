# System design

Contracts and Verification bind; Structure describes the system as built.

## Contracts

### Installing

| Serves          | Contract |
| --------------- | -------- |
| SYS-12, SYS-14  | The project ships one compose file, `compose.yml` at the repository root, holding the required stack: the app and the database ([0009](decisions/0009-installs-download-the-compose-file-the-project-tests.md)). It runs the image tag `GULGRIR_VERSION` names, `latest` by default. An install downloads it from `master`, or from the `rN` tag of the release it pins. Until the first promotion the default is `dev` and installs download it from `dev` ([releasing](../development/releasing.md)). The install guide links to it and holds no copy. |
| SYS-12          | Every release's smoke test runs `compose.yml` unchanged, in an empty directory with an install's `.env`, against the image being released. The dev stack runs it too, with `compose.dev.yml` on top. |
| SYS-13, SYS-14  | Everything an install chooses lives outside `compose.yml`. A default install sets only the required secrets in `.env`; every other setting, including `GULGRIR_VERSION` to pin a release and `GULGRIR_PORT`, has a default and is set there only to change it. Anything a setting cannot express, such as the optional backup service, goes in the administrator's own `compose.override.yml`, which Compose loads on its own. The guide never asks them to edit `compose.yml`; [backups](../operations/backups.md) gives the backup service as an override. |
| SYS-10, SYS-13  | `compose.yml` keeps the project name `gulgrir` and the database volume `pgdata`, so an install that switches to it from the guide's old copy keeps its database. |
| SYS-13          | An install that copied its compose file from the guide switches once, following [install](../operations/install.md): it moves its own changes, and the backup service if it runs one, into `compose.override.yml`, downloads `compose.yml`, gives `backups/` to `BACKUP_UID` if root owns it (the old copy ran the backup service as root; the override runs it as that user), and recreates the stack. |
| SYS-4           | A published image's labels say what Gulgrir is, where its repository is, as an `https://` address that opens in a browser, and which release and commit it was built from. Someone who has only the image can so find the documentation that matches it: the release is also the repository's tag. |
| SYS-16          | The published image holds its base system, Python, Node, the packages each app needs while it runs, the built screens and both apps' code. It holds no compiler, no download tool, no cache, and no package manager beyond those the base brings. |

### Upgrading

| Serves         | Contract |
| -------------- | -------- |
| SYS-4, SYS-11, SYS-13 | An install upgrades by replacing `compose.yml` with the new release's and pulling its image; `.env` and `compose.override.yml` stay unchanged. A release whose compose change needs more than that is marked as a breaking change and adds a step to the guide's Upgrade section. The image brings its own entrypoint, which starts both apps whatever command it is handed. |
| SYS-4, SYS-11  | A compose file that still sets the old `entrypoint` and `command` gets the image's defaults anyway, and the start-up log says those lines are deprecated and can be removed. This compatibility is removed in the first release after 2027-10-10. |
| SYS-4, SYS-11  | The app answers on the host port the compose file maps to the container, 8765 by default. |
| SYS-10         | Starting a release on a database last used by the previous release keeps every row of every existing table, and the old screens show it as before. |
| SYS-10         | Migrations apply on start, before the app serves requests. |
| SYS-4          | Everything both apps write to standard output and standard error appears in the container log, Django's as before. |
| SYS-4          | Django's own log reaches the container log whether `GULGRIR_DEBUG` is true or false, each event once: a page that fails with a 500, with its traceback; and a request Django refuses, with the reason, such as a host missing from `GULGRIR_ALLOWED_HOSTS` or an origin missing from `GULGRIR_CSRF_TRUSTED_ORIGINS`. |
| SYS-11         | With `GULGRIR_DEBUG` true, each app restarts itself when its source files change, and, in the dev image, an edited screen of the new app changes in the open page without a reload; otherwise nothing watches its files. |

### Routing

| Serves  | Contract |
| ------- | -------- |
| SYS-11  | A request for a path the new app does not serve reaches Django with its method, path, query, headers and body, and the client gets Django's response unchanged: status, headers (every `Set-Cookie` included), redirects not followed, and body. |
| SYS-11  | Django sees the client's original `Host`, and the `X-Forwarded-Proto` the front door received, or `http` when there was none. Allowed hosts, CSRF checks and the secure-proxy setting behave as without the front door. |
| SYS-4   | Django accepts the host `127.0.0.1` whatever `GULGRIR_ALLOWED_HOSTS` lists, because the health check asks for it by that name. Every other host the setting leaves out is still refused. |
| SYS-11  | If Django refuses the connection, the client gets a 502 at once. |
| SYS-11, ACC-4 | The new app serves `GET /sign-in`, `GET /timers`, `GET /assets/*` and every path under `/api/`; every other path reaches Django as above. |
| ACC-3   | A request under `/api/` with a body over 64 KB (65,536 bytes) answers 413 with `{ "error": "The request is larger than the server accepts." }`, whatever its path and whether or not it declares its length. The app never holds more than the limit in memory, and no route sees the request. A body of exactly 64 KB is accepted. A body on a GET or HEAD request is ignored, whatever its size ([0012](decisions/0012-the-app-limits-sizes-and-a-proxy-limits-rates.md)). |
| SYS-4   | `GET /healthz` is answered by the new app: 200 when Django's sign-in page, `/login/`, answers 200; 503 when it answers anything else or Django refuses the connection, with a body naming Django and the status or the error. On a working install the check adds no error or warning to the log. The image's health check calls it, so `docker ps` shows the container as unhealthy; the image never restarts or stops itself because of it. |
| SYS-11  | A path moves to the new app only when its screen covers everything the Django screen did. A release with no moved paths is valid. |

### Exposure

| Serves  | Contract |
| ------- | -------- |
| ACC-3   | The [reverse proxy instructions](../operations/configuration.md#behind-a-reverse-proxy) tell an administrator that the instance belongs behind a VPN or similar access layer, that the app doesn't limit how often someone tries to sign in, and that whoever exposes it anyway makes their proxy rate-limit every path that signs a user in: `/api/session`, and Django's `/login/` and `/admin/login/` until Django is removed. |

### Packages from others

| Serves         | Contract |
| -------------- | -------- |
| SYS-18, SYS-19 | `make check` fails when a published advisory names a package version the next release would ship: a Python package in `poetry.lock`'s main group or a browser library in the root `package.json`'s `dependencies`, whatever the severity, or a package of the new app, when it is high or critical. It judges the lockfiles, not what the dev container has installed. Findings against the Django side's development tools only warn. |
| SYS-18         | Whoever cuts a release runs `make check` right before it, as [releasing](../development/releasing.md#cutting-a-release) says, because an advisory can appear after the commit was last checked. |
| SYS-18, SYS-19 | An advisory with no fix yet is exempted alone, by its id, under a comment naming the package, so every other finding still fails the check. [Dependencies](../development/dependencies.md#known-security-holes) says where, for each audit. The exemption is removed when the fix is out. |
| SYS-20         | A version of a Python package or of one of the new app's packages is locked only once it has been public for seven days. A security fix younger than that is let in by package name, and the name is removed once the fix is seven days old. A Poetry too old to apply the wait refuses to run in the project. |
| SYS-18, SYS-20 | Each month Dependabot opens one pull request against `dev` that updates the Python packages in `poetry.lock`, within the ranges `pyproject.toml` allows and with the same seven-day wait. |

### What screens load

| Serves         | Contract |
| -------------- | -------- |
| SYS-3, SYS-21  | Every script, style, font and image a screen loads comes from the instance itself: Django's from its static files, the new app's from `/assets/`. A link the user chooses to follow may lead anywhere. |
| SYS-18, SYS-21 | A browser library a Django screen loads is an npm package in the root `package.json`'s `dependencies`, so the audit covers it. The repository holds a copy of its file, the same as in the version `package-lock.json` names; `npm run sync:vendor` makes the copy. |

### Data ownership

| Serves  | Contract |
| ------- | -------- |
| SYS-10  | The new app never creates, alters or drops a table Django's migrations own. Its own migrations touch only its own tables. |
| SYS-10, ACC-5 | Of Django's tables, the new app reads `auth_user`, updates its `last_login`, inserts into `django_session`, moves the expiry of its rows and deletes the expired ones ([accounts](accounts/design.md#sessions-shared-with-django)). |
| SYS-10, TIM-1 | It reads the items, their history, the time layouts and the profile in the `tracker_` tables. It sets and clears `timer_started_at` on `tracker_useritem`, inserts into `tracker_useritemhistory`, and sets `open_in_today` on `tracker_timebucket` and `tracker_timelayout` ([time tracking](time-tracking/design.md#timers)). It writes no other Django table. |

## Structure

Gulgrir is a Django 5.2 project on PostgreSQL 16, being replaced screen by screen with a
TypeScript app on Node 26 ([0003](decisions/0003-strangler-migration-on-shared-database.md)).
Both run in one container image. Stack choices are in [decisions/](decisions/README.md).

| Path                | Holds                                                    |
| ------------------- | -------------------------------------------------------- |
| `src/gulgrir/`      | project settings and URL root                            |
| `src/tracker/`      | the single app: models, views, services, templates, static |
| `src/tracker/static/tracker/vendor/` | copies of the browser libraries Django's screens load: Alpine for menus, flatpickr for dates, htmx for partial updates |
| `src/manage.py`     | Django entry point                                       |
| `app/src/`          | the new app's server: the [configuration](configuration/design.md) check, the front door, and its routes |
| `app/web/`          | the new app's screens, built by Vite ([UI](../development/ui.md)) |
| `docker/app/`       | Dockerfile and the entrypoint that starts both apps      |

### Two processes, one front door

The new app's front door (`app/src/front-door.ts`) listens on 8765 and passes every
request through to gunicorn, which serves Django on `127.0.0.1:8000` inside the container
([0005](decisions/0005-one-image-with-the-new-app-as-front-door.md)). It is Node's `http`
module streaming raw headers and bodies both ways, so nothing is merged, decompressed or
followed. It answers `/healthz` itself by requesting Django's `/login/`, and the image's
`HEALTHCHECK` calls it.

That request reaches gunicorn directly, so its host is `127.0.0.1`, which an install's
allowed hosts normally leave out. Django's settings therefore always add it. Sending one of
the install's own hosts instead would make the front door interpret Django's patterns, such
as `*` and `.example.com`. Accepting `127.0.0.1` gives an attacker nothing: it names no site
they could control. The exception goes when Django does, so it needs no seam.

The paths the new app serves go to a Hono app instead, through `@hono/node-server`'s
request listener: the built screens and their assets from `app/dist/web`, and the API
routes. Each screen is a static page that renders in the browser; the server renders no
HTML. A new screen or route is one more entry in the Hono app and in the front door's list
of the new app's paths.

The size limit is Hono's own body-limit middleware, registered once for `/api/*` ahead of the
routes. The limit is fixed, with no setting, because no install has a reason to change it. A
sign-in is normally under 1 KB. Its longest part is `next`, which comes from the page's URL;
Node caps a request's headers, URL included, at 16 KB, so `next` fits even when JSON escaping
doubles it.

The API is likely to grow a route that takes large bodies, such as an upload. It fits as an
exception where the limit is registered, with its own limit as 0012 describes. No seam is
built for it now.

### Start-up

The entrypoint ignores any command it is handed, logging that the old one can be removed,
and then, in order:

| Step | Does                                                                                   | On failure           |
| ---- | -------------------------------------------------------------------------------------- | -------------------- |
| 1    | Runs the configuration check, which prints its report and exports Django's environment | stops                |
| 2    | Waits up to 60 seconds for the database to accept connections                         | goes on to step 3    |
| 3    | Applies migrations                                                                     | stops                |
| 4    | Creates the first superuser if none exists                                             | stops                |
| 5    | Starts gunicorn in the background                                                      | the front door answers 502 |
| 6    | Replaces itself with the front door, which becomes the container's main process        | the container exits  |

With `GULGRIR_DEBUG` true, gunicorn gets `--reload` and Node `--watch`. When the image also
carries Vite, as only the `qa` image does, the front door's process runs Vite's dev server
inside itself and serves the screens from it instead of from `app/dist/web`: same paths,
same port, with the hot-reload connection on that port too. Development therefore doesn't
run the built screens; `make check` builds them and the smoke test serves them. Everything
writes to the container log. By default Django logs to the console only when debug is on, and
otherwise emails errors to administrators, which no install sets up; `LOGGING` in its settings
sends Django's log to the console in both cases. It goes when Django does, so it needs no seam.
Nothing restarts gunicorn if it dies: the front door keeps
answering 502 and the health check turns unhealthy, so the failure stays visible.

### Compose files

| File              | Holds                                                                         | Used by              |
| ----------------- | ----------------------------------------------------------------------------- | -------------------- |
| `compose.yml`     | app and database                                                              | installs, dev, smoke |
| `compose.dev.yml` | builds the `qa` image, mounts the repository, sets `GULGRIR_DEBUG`           | dev                  |

Both sit at the root so Compose finds `compose.yml` and `.env` with no flags, and so the dev
overlay's paths, which Compose resolves from the first file's directory, read from the root.
Neither names its containers, so the smoke test can run `compose.yml` beside the dev stack;
`docker ps` tells them apart by image, `gulgrir:dev` for a local build. The
smoke test copies it into a temporary directory, as an install downloads it. It builds the
image under `compose.yml`'s image name with a local-only tag and pins that tag with
`GULGRIR_VERSION`, as an install pins a release, so `compose.yml`'s image line is exercised
too. In the publish workflow it pins the image the workflow just built, under its release
tag, before anything is pushed. Its only override shortens the image's health-check interval, which `compose.yml`
doesn't set. It runs under its own project name, so it never touches the dev stack's volume.

Optional parts are the administrator's override, documented in the guide; `compose.yml`
stays the required stack. None ships yet, so no seam is needed.

### Image

Build stages do the installing and building, and the published image copies in only their
results ([0016](decisions/0016-the-image-is-assembled-from-build-stages.md)):

| Stage         | Starts from   | Adds | Ships |
| ------------- | ------------- | ---- | ----- |
| `base`        | Python slim   | the labels, entrypoint and health check both images share | |
| `tools`       | `base`        | Node, pnpm and Poetry, with what it takes to download them | |
| `python-deps` | `tools`       | Django's production packages, in a virtual environment | |
| `node-deps`   | `tools`       | the new app's production packages | |
| `web`         | `tools`       | all of the new app's packages, and the screens Vite builds with them | |
| `runtime`     | `base`        | the system library Node needs, Node itself, the results of the three stages above, and both apps' code | published |
| `qa`          | `tools`       | every package of both apps, the linters and gitleaks | dev only |

The virtual environment keeps Django's packages apart from Poetry's own, so copying one
folder takes exactly the right ones. It comes first on the image's `PATH`, so `python` and
`gunicorn` mean the same to the entrypoint and to `docker exec`. The screens' libraries are
bundled, so `runtime` needs only the server's packages; `qa` has them all, so it can serve the
screens live. The server's `.ts` files run directly with Node's type stripping, with no build
step. Django's static files are collected at build time and served by WhiteNoise.

No stage has a compiler: every locked Python package comes ready-built. One that didn't would
fail the build, and its compiler would go in `python-deps`.

The image is likely to lose Django and to gain tools the app runs itself, such as a database
dump. The first deletes `python-deps` and changes the base; the second is one more package in
`runtime`. Neither needs a seam.

The Dockerfile sets the labels that are the same in every build, the description and the
repository, so a local build shows them too. The publish workflow sets the two that change
with each release, the version and the commit.

## Not yet designed

| Requirement | Signal that brings it back |
| ----------- | -------------------------- |
| SYS-10 for tables the new app owns. To settle: its migrations run after Django's and are generated from its own tables only, never from the pulled schema; and deleting a row in Django must not fail on a new table that points to it, since Django cascades deletes in its own code and not in the database. | The first table the new app owns |
| ACC-3, stronger: the app itself limits how often someone tries to sign in. To settle: it covers Django's `/login/` and `/admin/login/` as well as `/api/session` until Django is removed, and it tells clients apart behind a proxy without trusting an address a client can forge. | Internet-facing installs become supported |
| SYS-15. To settle: where the backups live, how long they are kept, and whether an update stops when its backup fails. Until then the [backup service](../operations/backups.md) is a separate, optional part. | Backups move into the app |
| SYS-16, stronger: the image also drops the unused parts of its base, such as pip. | A security report names one of them, or Django is removed |
| SYS-17. To settle: how a release reuses the parts that didn't change without also keeping old security holes, since rebuilding everything is what picks up fixes today. | The smaller download still feels slow, or releases become frequent |
| SYS-18, stronger: no known hole in the base image either, meaning Debian, Python, Node and pip. | Updates of the base images are tracked |
| SYS-18, stronger: the new app's shipped packages fail on lower severities too. To settle: the libraries bundled into the screens are listed as development packages, beside tools that never ship. | A lower finding turns out to matter in a shipped package |
| SYS-19, stronger: the maintainer hears about a hole on days when nobody pushes. | A hole sits unnoticed through a quiet spell |
| SYS-20 for the Django screens' browser libraries. | One of them is updated |
| SYS-21, stronger: the browser itself refuses anything from outside, on both apps' screens. | Covers or other content from an outside provider are about to be added |

## Verification

Tests named `smoke` are checks in `scripts/smoke-test-image.sh`, run by
`make smoke-test-image` and by the publish workflow before it pushes anything; the others are in
`app/test/front-door.test.ts` unless their row says otherwise.

| ID      | Serves         | Method        | Check |
| ------- | -------------- | ------------- | ----- |
| SYS-V1  | SYS-4, SYS-11  | test          | smoke: "the new app answers /healthz on the mapped port (SYS-V1)" — the image runs with no entrypoint or command given |
| SYS-V2  | SYS-4, SYS-11  | test          | smoke: "Django answers through the front door (SYS-V2)". The smoke test's `.env` sets `GULGRIR_ALLOWED_HOSTS` to a host it never uses, so this and SYS-V12 pass only while Django accepts `127.0.0.1`. |
| SYS-V3  | SYS-4, SYS-11  | demonstration | Once: start the image with the old compose file's `entrypoint` and `command`; the app answers on 8765 and the log names both lines as deprecated. |
| SYS-V4  | SYS-10         | demonstration | Rehearsal: restore a copy of the production backup into dev, start the release on it, and compare row counts of every table and the old screens with the previous release. |
| SYS-V5  | SYS-10         | inspection    | The entrypoint runs `migrate` in the foreground under `set -e` before starting either server. |
| SYS-V6  | SYS-4          | test          | smoke: "the configuration report is in the container log (SYS-V6)" and "gunicorn's output is in the container log (SYS-V6)" |
| SYS-V7  | SYS-11         | demonstration | Once: in the dev stack with `GULGRIR_DEBUG` true, edit a Python file under `src/` and a file under `app/src/`; the log shows gunicorn and Node restarting. With a username typed on `/sign-in`, edit the screen's component and then its styles; the open page shows both changes and keeps the username. With it false, none of this happens. |
| SYS-V8  | SYS-11         | test          | "a path the new app does not serve reaches Django (SYS-V8)" |
| SYS-V9  | SYS-11         | test          | "Django sees the request as the client sent it (SYS-V9)" |
| SYS-V10 | SYS-11         | test          | "Django not answering (SYS-V10)" |
| SYS-V11 | SYS-4          | test          | "GET /healthz (SYS-V11)": 200 when `/login/` answers 200, without passing `/healthz` to Django; 503 naming Django when it answers 400, when it answers 500, and when it is down. |
| SYS-V12 | SYS-4          | test          | smoke: "the image's health check reports healthy (SYS-V12)", "with Django dead the health check reports unhealthy (SYS-V12)" and "with Django dead the container keeps running (SYS-V12)" |
| SYS-V13 | SYS-11         | inspection    | Every path the new app serves has a screen covering everything its Django screen did. |
| SYS-V14 | SYS-10         | inspection    | The new app ships no migrations, its schema file is the unedited output of `drizzle-kit pull`, and its queries write only what the data-ownership contract names. Once it gets a table, this becomes a test. |
| SYS-V15 | SYS-12         | test          | smoke: every smoke check starts the release image through `compose.yml`, copied unchanged into an empty directory beside an install's `.env`; a release that `compose.yml` no longer starts fails before publishing. |
| SYS-V16 | SYS-10, SYS-12, SYS-13, SYS-14 | inspection | `compose.yml` holds only the app and database and no container names; its project name and volume key give `gulgrir_pgdata`, the volume the guide's old copy created; every `GULGRIR_*` variable it reads is in the configuration check's list; [install](../operations/install.md) links to it, holds no copy, and never asks to edit it; [backups](../operations/backups.md) gives the backup service as an override. |
| SYS-V17 | SYS-10, SYS-13 | demonstration | Once, on a dev stack started from the guide's old copy, with data in it and a root-owned `backups/`: follow the guide's switch steps; the old screens show the same data, and `docker compose run --rm backup backup` writes a dump. |
| SYS-V18 | ACC-3          | test          | `app/test/new-app.test.ts`: "refuses an API request over 64 KB (SYS-V18)": one byte over answers 413 with the contract's body, with and without a declared length, on `/api/session` and on a path with no route; exactly 64 KB is not refused for its size. |
| SYS-V19 | ACC-3          | inspection    | The reverse proxy instructions in [configuration](../operations/configuration.md#behind-a-reverse-proxy) say the three things the exposure contract names, and the paths they list are all the ones that sign a user in. |
| SYS-V20 | SYS-4          | test          | smoke: "Django's refusals are in the container log (SYS-V20)": with debug off, a `POST /login/` without a CSRF token answers 403 and the container log gives the reason. The handler that carries it carries errors too. |
| SYS-V21 | SYS-4          | demonstration | Once, in the dev app container, with Django's test client and the project's settings, first with `GULGRIR_DEBUG` false and then true: a view that raises, a host outside `GULGRIR_ALLOWED_HOSTS`, and a POST from an origin outside `GULGRIR_CSRF_TRUSTED_ORIGINS`. Each writes its traceback or reason to standard error once, the same in both runs. |
| SYS-V22 | SYS-4, SYS-11  | demonstration | Once, on the release image with debug off and `GULGRIR_ALLOWED_HOSTS=a.example`: after two health checks the container is healthy and its log has no "Invalid HTTP_HOST header". `GET /login/` with `Host: a.example` answers 200; with `Host: b.example` it answers 400 and the log gives the reason. |
| SYS-V23 | SYS-4          | demonstration | Once: build the `runtime` image and read its labels with `docker image inspect`. The description says what Gulgrir is, and the source is an `https://` address that answers 200 and is the repository. The publish workflow sets only the version and the revision, so a release keeps the other two. |
| SYS-V24 | SYS-16         | demonstration | Once: build the `runtime` image. In it, `command -v` finds none of `gcc`, `make`, `gpg`, `curl`, `git`, `npm`, `pnpm` and `poetry`; `/root` holds no cache or package store; the packages in its virtual environment are exactly the ones `poetry.lock` gives the main group on Linux; and `app/node_modules` holds only production packages. Record its size on disk and compressed beside the previous release's. |
| SYS-V25 | SYS-11, SYS-16 | test          | smoke: every check runs on the `runtime` image, so a part either app needs to start, answer, sign in or run a timer that the image lacks fails before publishing. SYS-V12 covers the health check's own command. |
| SYS-V26 | SYS-18, SYS-19 | test          | `make check`: "pip-audit (shipped)", "npm audit (shipped)" and "pnpm audit". |
| SYS-V27 | SYS-20         | demonstration | Once, on a copy of the project, on a day when a package has a version less than seven days old that our ranges allow: `poetry update --lock` locks the older version; with that package named in `solver.min-release-age-exclude` it locks the new one; and Poetry 2.3.4 refuses to run, naming the version it needs. |
| SYS-V28 | SYS-18, SYS-20 | demonstration | Once, after the push that adds it: GitHub's Dependabot log shows a run for the Python packages that read the configuration and finished without an error. Any pull request it opens targets `dev` and changes only `poetry.lock`. |
| SYS-V29 | SYS-18, SYS-19 | inspection    | [Releasing](../development/releasing.md#cutting-a-release) tells whoever cuts a release to run `make check` first, and every exemption from an audit names a package that has no fix. |
| SYS-V30 | SYS-3, SYS-21  | test          | `src/tracker/tests/test_templates.py`: "no template loads anything from another site (SYS-V30)". It reads every Django template and names the file and address of any script, style, image, frame or media loaded from another site. Links to follow don't count. |
| SYS-V31 | SYS-21         | demonstration | Once, on the release image, signed in, with the browser's network log open: load the library, an item, the filters, the time dashboard, each settings page, and the new app's sign-in and timers. Every request goes to the instance. On Django's screens the settings menu opens and closes; a multiple-choice filter opens, and closes on a click outside it; and the time dashboard shows the fields of the period type chosen. |
| SYS-V32 | SYS-18, SYS-21 | inspection    | Every file in `src/tracker/static/tracker/vendor/` except its README is identical to the one in the package version `package-lock.json` names, and that package is in the root `package.json`'s `dependencies`. |
