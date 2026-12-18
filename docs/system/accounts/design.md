# Accounts design

Contracts and Verification bind; Structure describes the code as built.

## Contracts

### First administrator

| Serves | Contract |
| ------ | -------- |
| ACC-2  | When no superuser exists at start-up, one is created from `GULGRIR_ADMIN_USER` and `GULGRIR_ADMIN_PASSWORD`. If either is missing, start-up stops with a message that no superuser exists and naming the missing variables. When a superuser exists, both are ignored. |

### Signing in

| Serves                | Contract |
| --------------------- | -------- |
| ACC-4, ACC-8          | `GET /sign-in` serves the sign-in screen: username, password and a Sign in button. It sends the query string's `next` with the credentials and, on success, goes to the `next` the answer returns. On any other answer it shows the answer's `error` and keeps the username; when no answer comes, it says the server could not be reached. Password managers can fill the fields, and a phone keyboard doesn't capitalize the username. |
| ACC-4, ACC-11, ACC-12 | `POST /api/session` takes a JSON body `{ "username": string, "password": string, "next"?: string }`. The username is cleaned as Django's sign-in form cleans it: surrounding whitespace removed, then Unicode NFKC. It succeeds only when a user has exactly that username, is active, and its stored hash verifies the password. Success answers 200 with `{ "next": <path> }` and the session cookie. Every other outcome (unknown username, wrong password, inactive account, a hash it cannot check) answers 401 with `{ "error": "Please enter a correct username and password. Note that both fields may be case-sensitive." }`. An unknown username still costs one password hash of Django 5.2's 1,000,000 iterations, so it takes as long to refuse as a wrong password. An account whose stored hash has another number of iterations or another algorithm can differ in time; that is accepted on an instance behind an access layer (ACC-3). |
| ACC-4                 | When the server itself fails, for example because the database doesn't answer, the answer is 500 with `{ "error": "Something went wrong on the server. The container log says what." }`, the log gets one line with the cause and no password, and no session is created. The failure ends with that request: the new app keeps running, and sign-in works again once the cause is gone, without a restart. |
| ACC-3                 | A request whose media type is not `application/json` is refused with 415; parameters after it, such as `; charset=utf-8`, are ignored; a body not of the shape above with 400. Neither creates a session. The API's [size limit](../design.md#routing) applies before either. A cross-site page cannot send JSON without the browser's preflight, which the new app never answers, so this also refuses sign-ins forged from another site. |
| ACC-4                 | Passwords are verified against Django's stored form `pbkdf2_sha256$<iterations>$<salt>$<base64 hash>`, with the iterations the hash names, compared in constant time. A hash of any other algorithm fails the sign-in as above, and the log gets one line naming the user's id and the algorithm; that user signs in once through `/login/`, which rewrites the hash. The new app never writes a password hash. |
| ACC-8                 | `next` is kept, unchanged, only when it starts with `/` and the URL parser resolves it to this instance. A list of bad prefixes is not enough: browsers drop tabs and newlines, so `/<tab>/host` leads to another site. Otherwise, and when absent, it is `/my/items/`. |

### Sessions shared with Django

One session serves both apps ([0011](../decisions/0011-the-new-app-signs-in-with-django-sessions.md)).

| Serves              | Contract |
| ------------------- | -------- |
| ACC-5               | A successful sign-in inserts a row into `django_session`: a new 32-character key from `a-z0-9`; `session_data` encoded as Django 5.2's database session store encodes it (`signing.dumps`, salt `django.contrib.sessions.SessionStore`, JSON, uncompressed, which Django reads as well), signed with `GULGRIR_SECRET_KEY` and holding `_auth_user_id` (the user's id as a string), `_auth_user_backend` (`django.contrib.auth.backends.ModelBackend`) and `_auth_user_hash` (Django's session auth hash of the stored password hash); and `expire_date` seven days ahead. It sets the user's `last_login` to now, as Django's sign-in does. |
| ACC-3, ACC-5, ACC-7 | The session cookie is the one Django sets: `sessionid=<key>; Path=/; Max-Age=604800; Expires=<the same moment>; HttpOnly; SameSite=Lax`. |
| ACC-7               | Django keeps a session for seven days and saves it on every request (`SESSION_COOKIE_AGE = 604800`, `SESSION_SAVE_EVERY_REQUEST = True`), so each use moves both `expire_date` and the cookie's expiry seven days ahead. This holds for sessions from either sign-in screen. |
| ACC-5, ACC-9, ACC-10, ACC-11 | Django checks the session on every request to its own screens: a deleted session, a changed password or a deactivated account sends the user to sign in. Signing out stays Django's `POST /logout/`, which deletes the shared session and goes to `/sign-in`. |
| ACC-5, ACC-10, ACC-11 | Every route under `/api/` except signing in needs a session. The new app takes it from the `sessionid` cookie and accepts it only when its row hasn't expired, its data is signed with `GULGRIR_SECRET_KEY`, whether or not Django compressed it, its user is active, and its `_auth_user_hash` matches the user's current password hash, compared in constant time. Otherwise the answer is 401 with `{ "error": "Sign in to continue." }`. |
| ACC-7               | Each accepted request moves `expire_date` seven days ahead and sets the cookie again, as Django does. It never brings back a session deleted in the meantime. |
| ACC-1               | Every query a signed-in route makes is limited to that user's own rows. Someone else's row gets the same answer as one that doesn't exist. |
| ACC-5               | A screen's page holds no data and is served to anyone; its data comes from the routes above, and a 401 sends the user to `/sign-in` and back. |
| ACC-5               | Django's `LOGIN_URL` is `/sign-in`, so a page that needs a signed-in user sends the user to the new screen with `next` set to that page. |
| ACC-6               | Django's `/login/` stays as it is. It creates the same kind of session, so either screen signs the user in everywhere. |
| ACC-13              | When it starts and then once a day, the new app deletes every `django_session` row whose `expire_date` has passed, as Django's `clearsessions` command would. A failed run logs one line and the next run tries again. |

## Structure

### Pieces

| Piece                 | Does |
| --------------------- | ---- |
| `app/src/sign-in.ts`  | The `POST /api/session` route, the session check, and their pure parts: password verification, `next` checking, and encoding and decoding sessions. Both receive their queries as functions, so the sign-in's tests run without a database. The secret key and database settings come from the environment the [configuration](../configuration/design.md) check exports. |
| `app/src/db/`         | Drizzle and the schema `drizzle-kit pull` generates from the dev database after Django's migrations; regenerated, never edited, when a migration changes a table the new app uses ([0003](../decisions/0003-strangler-migration-on-shared-database.md)). |
| `app/web/`            | The sign-in screen, built to the rules in [UI](../../development/ui.md). |
| Django settings       | Session age, saving on every request, and the sign-in and sign-out redirects. |

### Why the new app writes Django's session format

Django still serves most signed-in screens, so it must accept the new app's sign-in without
change; writing its own format is the one way that needs nothing new in Django. The encoding
is Django's signer: base64 of the JSON, a timestamp and an HMAC-SHA256 whose key is derived
from the salt and the secret key. Django compresses its own sessions, but Node and Python
compress the same text to different bytes; leaving compression out is simpler and lets a
test compare the whole value. Its correctness rests on that comparison with a value Django
produced (ACC-V3) and the smoke test's real round trip (ACC-V4).

### Growth

New screens and API routes join the same Hono app. The session check is registered once for
`/api/*`, after the sign-in route, so a new route is signed-in without doing anything.

## Not yet designed

| Requirement             | Signal that brings it back |
| ----------------------- | -------------------------- |
| ACC-9 from the new app's own screens | Django's pages, which have the sign-out, stop being one press away |
| ACC-2 beyond the first administrator: managing users and settings inside the product | Shortly before Django, whose admin does this today, is removed |
| Rewriting a password hash whose iterations are behind Django's current count (ACC-4, stronger) | Sign-in through `/login/` stops, or the handover removes Django |

## Verification

Tests named `smoke` are checks in `scripts/smoke-test-image.sh`; the others are in
`app/test/sign-in.test.ts`, except where the row names another file.

| ID     | Serves                | Method        | Check |
| ------ | --------------------- | ------------- | ----- |
| ACC-V1 | ACC-2                 | test          | `src/tracker/tests/test_superuser_bootstrap.py` (ACC-V1) |
| ACC-V2 | ACC-4                 | test          | "verifies Django's password hashes (ACC-V2)": a hash Django made for a known password verifies it and refuses another; a hash of another algorithm is refused. |
| ACC-V3 | ACC-5                 | test          | "encodes sessions as Django does (ACC-V3)": with the clock fixed, the encoding equals the one Django 5.2 produced, uncompressed, for the same secret, data and time. |
| ACC-V4 | ACC-4, ACC-5          | test          | smoke: "the sign-in screen is served (ACC-V4)": `GET /sign-in` and the assets it names answer 200. smoke: "signing in on the new app opens Django's pages (ACC-V4)": `POST /api/session` as the smoke administrator, then `GET /my/items/` with the cookie answers 200. `make check`: "web build" builds the screen on every push. |
| ACC-V5 | ACC-11, ACC-12        | test          | "every failed sign-in gets the same answer (ACC-V5)": unknown username, wrong password, inactive account and an unsupported hash give the same status and body, and an unknown username still hashes once. |
| ACC-V6 | ACC-8                 | test          | "keeps only a next on this instance (ACC-V6)": a path with a query is kept; `//host`, `/\host`, `/<tab>/host`, `https://host/` and a missing `next` give `/my/items/`. |
| ACC-V7 | ACC-3                 | test          | "refuses what is not a JSON sign-in (ACC-V7)", "accepts JSON that names its charset (ACC-V7)" and "sets Django's session cookie (ACC-V7)": the cookie's attributes are as in the contract, and the key is new on each sign-in. |
| ACC-V8 | ACC-7                 | inspection    | Django's settings keep sessions seven days and save them on every request; the new app's session age is that same seven days. |
| ACC-V9 | ACC-5 to ACC-11, SYS-7 | demonstration | Once, on the dev stack: open a signed-in page and land on `/sign-in`; at phone width the screen is usable; sign in and land back on that page; the user's `last_login` is now; the cookie's `Max-Age` is 604800; opening another page moves the session's `expire_date` ahead; changing the password in Django admin from a second browser sends the first one to `/sign-in`, and so does deactivating the account; signing out on a Django page makes the old cookie land on `/sign-in`; `/login/` still signs in. |
| ACC-V10 | ACC-13               | demonstration | Once, on the dev stack: set one session's `expire_date` in the past and another's in the future, restart the app; only the expired row is gone. |
| ACC-V11 | ACC-4                | test          | "cleans the username as Django does (ACC-V11)": surrounding spaces and a compatibility character still find the user; spaces in the password are kept. |
| ACC-V12 | ACC-4                | test          | "a server fault is not a wrong password (ACC-V12)": a failing user lookup answers 500 with the contract's message and sets no cookie. |
| ACC-V13 | ACC-4                | inspection    | The line logged for a hash of another algorithm names the user's id and the algorithm, and the one for a server failure names the cause; neither can contain the password or the stored hash. |
| ACC-V14 | ACC-4                | demonstration | Once, on the dev stack: stop the database and sign in; the screen shows the server's message and keeps the username. Start the database and sign in again, without restarting the app; it works. |
| ACC-V15 | ACC-5, ACC-10, ACC-11 | test       | `app/test/session.test.ts`: "accepts only a live session (ACC-V15)": sessions Django made, compressed and not, are accepted; a missing, expired, altered or deleted one, an inactive user, and a password changed since are each refused with the same 401. |
| ACC-V16 | ACC-5, ACC-7         | test        | `app/test/session.test.ts`: "each use keeps the session alive (ACC-V16)": the row's expiry and the cookie move seven days ahead, and a deleted row stays deleted. smoke: "a session from Django's sign-in opens the new app's API (ACC-V16)". |
