# 0012. The app limits request sizes; rate limits are left to a proxy

- Status: accepted
- Date: 2026-12-17

## Context

The new app read a sign-in of any size into memory before checking it. Anyone who can reach
the instance can send one without an account, and the same process carries all of Django's
traffic, so running it out of memory takes every screen down until the container restarts.

The instance is meant to sit behind a VPN or similar (ACC-3), but someone may still expose
one to the internet.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| A reverse proxy limits sizes | Installs bring their own proxy or none. A proxy also doesn't know which route takes large bodies or who is signed in, so every exception it makes is open to strangers. |
| The front door limits every request, Django's included | It streams Django's requests without holding them, and Django limits its own form data. One limit for both would have to fit the largest request any Django screen takes. |
| A limit on the sign-in route only | Each new route would have to remember its own. |
| A rate limit in the app now | Behind a VPN it guards against people the administrator let in. Behind a proxy every user arrives from the proxy's address, so a simple limit locks everyone out together. |

## Decision

The new app refuses any request to its API over one small, fixed size. Rate limiting stays
out of the app: an administrator who exposes an instance gets it from their proxy. Floods
from many machines are out of scope, because an app cannot stop them; only a service in
front of it, or not being reachable, can.

## Consequences

- New API routes are limited without doing anything.
- A route that takes large bodies needs its own, larger limit. It checks the session before
  reading the body, which the headers make possible, and writes the body to disk as it
  arrives.
- An instance exposed without a rate limit lets anyone guess passwords as fast as the server
  can check them.
