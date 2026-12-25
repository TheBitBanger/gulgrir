# Changelog

What each release changes for people who run or use gulgrir, and what they must do to upgrade.
Releases before `v4` have no notes.

## Unreleased

- Releases now have a version that update tools understand, and notes like these. A tool such as Dependabot can [tell you when a new one is out](https://github.com/TheBitBanger/gulgrir/blob/dev/docs/operations/install.md#hear-about-releases).
- New compose files name the exact release they run, so an [upgrade](https://github.com/TheBitBanger/gulgrir/blob/dev/docs/operations/install.md#upgrade) starts by changing the version there.
- Your compose file is yours to edit. An upgrade no longer asks you to download it again.
- You choose your PostgreSQL version: any from 16 on works, checked up to 19. The guide shows [how to move to a newer one](https://github.com/TheBitBanger/gulgrir/blob/dev/docs/operations/install.md#postgresql-versions). The optional backup service still works only up to 16.
- You can [back up by hand](https://github.com/TheBitBanger/gulgrir/blob/dev/docs/operations/backups.md#back-up-by-hand), without the backup service, on every supported PostgreSQL version.
- The start-up log shows `GULGRIR_VERSION` empty unless you set it. Only compose files copied before `v4` use it.

### What you must do

Nothing. A compose file that uses `GULGRIR_VERSION` or the `dev` tag works as before.

If you want an update tool to tell you about releases, name the version in your compose file's image line, like `ghcr.io/thebitbanger/gulgrir:v4`.
