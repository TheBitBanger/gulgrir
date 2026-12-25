# 0020. An install owns its compose file, and chooses its database version

- Status: accepted
- Date: 2026-12-24

## Context

Under [0009](0009-installs-download-the-compose-file-the-project-tests.md) an install never
edits `compose.yml` and downloads it again on every upgrade. That makes the project choose
each install's database version. Administrators who keep all their services in a repository
of their own, with a tool that proposes updates, can't manage gulgrir the same way, and one
who forgets the download silently stays on old versions.

Both apps' tests pass on PostgreSQL 16 to 19, and a copy of real data moved from 16 to each
of the others with a dump and a restore. Two things differ on newer versions:

- From 18 on, the PostgreSQL image refuses to start with a volume at the path 16 uses.
- The separate [backup service](../../operations/backups.md) carries `pg_dump` 16, which
  refuses to dump a newer server. The `pg_dump` in the database's own container always works.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Keep 0009 and name an exact PostgreSQL version in `compose.yml` | Every fix to the database would need a gulgrir release and a new download on every install. |
| Ship no compose file, only a list of what the app needs | Someone with basic skills needs a stack that works as it is, and dev and the smoke test need one anyway. |
| Support only PostgreSQL 16 until the backup service can dump newer ones | The limit is that one optional service's. An install that backs up another way would be held back for nothing. |
| Show the whole file on the front page | It would be a second copy to keep the same. A link opens the file itself, ready to copy. |
| `postgres:16` without the Debian release | A new Debian release can sort text differently, which can corrupt existing indexes. The tag would move to it unannounced. |

## Decision

`compose.yml` is a starting point, linked from the front page. An administrator copies or
downloads it once and owns it from then on: they edit it, extend it or merge it into a stack
of their own, and an upgrade never replaces it. Changes no longer go in a
`compose.override.yml`.

Gulgrir supports PostgreSQL 16 and newer, says which versions it has been checked on, and
leaves the choice and the updates to the administrator. The file names `postgres:16-trixie`,
so `docker compose pull` brings fixes to an install that uses no update tool.

The project still runs and tests this one file, as 0009 decided.

## Consequences

- An install that followed 0009 changes nothing: Compose still loads its
  `compose.override.yml`.
- A release can't count on a change to `compose.yml` reaching installs. One that needs a
  change is a breaking change, and the guide says which lines to edit.
- An install on PostgreSQL 17 or newer can't use the backup service until backups are part of
  the app or that service carries a newer `pg_dump`.
- Every new major version of PostgreSQL is checked once before the guide names it.
