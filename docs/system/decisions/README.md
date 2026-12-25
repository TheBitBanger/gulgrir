# Decisions

Numbered records of significant choices. Numbers are unique across the repository.

| #                                                       | Decision                                   | Status                |
| ------------------------------------------------------- | ------------------------------------------ | --------------------- |
| [0001](0001-initial-django-stack.md)                    | Initial stack: Django, templates, Postgres | superseded by 0002    |
| [0002](0002-typescript-full-stack.md)                   | TypeScript full stack on PostgreSQL        | accepted              |
| [0003](0003-strangler-migration-on-shared-database.md)  | Strangler migration on a shared database   | accepted; its two sign-ins superseded by 0011 |
| [0004](0004-pwa-first-for-phones.md)                    | Phones get an installable web app first    | accepted              |
| [0005](0005-one-image-with-the-new-app-as-front-door.md) | One image, with the new app as the front door | accepted |
| [0006](0006-one-check-target-with-biome.md)             | One check target, with Biome for the TypeScript app | accepted; single target and warning audits superseded by 0010 |
| [0007](0007-compose-maps-database-settings.md)          | The compose file maps database settings to the database and backup services | accepted |
| [0008](0008-django-reads-the-new-setting-names.md)     | Django reads the new setting names, falling back to the old ones | accepted |
| [0009](0009-installs-download-the-compose-file-the-project-tests.md) | Installs download the compose file the project runs and tests | accepted; never editing it, and replacing it on upgrade, superseded by 0020; `GULGRIR_VERSION` and downloading from a branch superseded by 0021 |
| [0010](0010-every-push-is-checked-as-on-the-developers-machine.md) | Every push is checked as on the developer's machine, and releases publish the tested image | accepted; warning-only audits superseded by 0017 for what a release ships; release numbering superseded by 0021 |
| [0011](0011-the-new-app-signs-in-with-django-sessions.md) | The new app signs in with Django's sessions | accepted |
| [0012](0012-the-app-limits-sizes-and-a-proxy-limits-rates.md) | The app limits request sizes; rate limits are left to a proxy | accepted |
| [0013](0013-the-new-app-runs-timers-in-djangos-tables.md) | The new app runs timers in Django's tables | accepted |
| [0014](0014-today-is-rows-of-names-and-times.md) | Today is rows of names and times, with a bar only for what is open | accepted; bars of open groups superseded by 0018 |
| [0015](0015-an-open-group-is-remembered-on-the-group.md) | An open group is remembered on the group, in Django's tables | accepted |
| [0016](0016-the-image-is-assembled-from-build-stages.md) | The image is assembled from build stages on Debian slim | accepted |
| [0017](0017-a-known-hole-in-a-shipped-package-fails-the-check.md) | A known hole in a package a release ships fails the check, in Django too | accepted |
| [0018](0018-colour-means-group.md) | Colour means group, and only the day has a bar | accepted |
| [0019](0019-the-day-runs-from-a-chosen-hour-until-now.md) | The day runs from a chosen hour until now, and shows only what was tracked | accepted |
| [0020](0020-an-install-owns-its-compose-file.md) | An install owns its compose file, and chooses its database version | accepted |
| [0021](0021-a-release-is-a-version-tools-can-follow.md) | A release is a version update tools can follow, with notes written for whoever runs it | accepted |
