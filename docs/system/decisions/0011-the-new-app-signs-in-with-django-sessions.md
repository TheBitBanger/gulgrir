# 0011. The new app signs in with Django's sessions

- Status: accepted
- Date: 2026-12-17

## Context

Sign-in moves to the new app first, while Django still serves every other screen
([0003](0003-strangler-migration-on-shared-database.md)). One sign-in must cover both apps,
and Django's sign-in screen must keep working as a fallback (ACC-5, ACC-6). 0003 expected two
separate sign-ins during the move.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Two sign-ins, one per app, as 0003 expected | Signing in twice on every device, and again whenever a screen moves. |
| The front door signs in and tells Django who the user is in a trusted header | Two session stores to keep in step: signing out, a password change or a deactivation must end both, and Django's fallback sign-in creates a session the new app doesn't know. |
| The new app owns a session table and Django reads it | Django needs a custom session backend, and its fallback sign-in still writes its own table. |

## Decision

The new app writes Django's own sessions: a row in `django_session`, encoded and signed as
Django encodes it, and Django's `sessionid` cookie. Django reads them as its own. Django
saves sessions on every request, so either app's use keeps a session alive.

## Consequences

- One session store: signing out, changing a password or deactivating an account works the
  same for sessions from either screen.
- The new app needs `GULGRIR_SECRET_KEY` and carries a copy of Django's signing format and
  password hasher, checked against values Django produced.
- `GULGRIR_SECRET_KEY` stays required until the new app owns sessions after the handover.
  At the handover the new app may keep this format or replace it; replacing it signs
  everyone out once.
- Supersedes 0003's consequence that there are two sign-ins during the transition.
