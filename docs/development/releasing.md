# Releasing

Releases are numbered `r1`, `r2`, … with no padding; version sort (`git tag
--sort=v:refname`) orders them. Each release ships through two channels of
`ghcr.io/thebitbanger/gulgrir`:

| Channel   | Gets a release                                   | Image tags            |
| --------- | ------------------------------------------------ | --------------------- |
| `dev`     | when the publish workflow releases `dev`         | `:dev`, `:rN`         |
| `latest`  | when `rN` is promoted after days of daily use    | `:latest`             |

Promotion re-points `:latest` at the image `rN` already published, without rebuilding, so
stable is exactly what ran on `dev`. It also fast-forwards `master` to `rN`, so
`git describe --tags origin/master` names the release `:latest` serves.

## Cutting a release

1. Run `make check`, even if this commit passed before, because an advisory may have
   appeared since. Run `make smoke-test-image`, exercise the change in development, and
   rehearse on a copy of the production backup
   ([restoring it into dev](environment.md#restore-a-production-backup)) if the release
   changes data or routing.
2. Push to `dev`, wait for its check run to pass, and start the release:
   `gh workflow run publish-image.yml --ref dev`. Without `--ref dev`, GitHub runs the
   workflow as `master` has it, which refuses. The workflow takes the head of `dev` and refuses it
   unless the check workflow passed on that commit. It picks the next number `rN`, builds
   the image once, labelled version `rN`, and smoke-tests it on the runner. Only if that
   passes does it push that same image as `:rN` and `:dev` and tag the commit `rN`. A
   failure pushes nothing and spends no number; one release runs at a time.
3. Pull `:dev` on the server and use it.
4. Once the [first promotion](#the-first-promotion) has happened, check where `:latest` is
   (`git describe --tags origin/master`). If an earlier release has had a few days of daily
   use without problems, promote it:
   `gh workflow run promote-image.yml -f tag=rN`.

Problems are fixed forward in a new release, never by rolling a channel back.

## The first promotion

`:latest` tells strangers the app is ready for them. The first release is promoted only once
the app is TypeScript alone, with Django removed, and fetches metadata for the library.

Until then `:latest` doesn't exist, so `GULGRIR_VERSION` defaults to `dev`,
in `compose.yml` and the configuration check, and the front page and the install guide
download `compose.yml` from `dev`. Right after the first promotion, switch the default to
`latest` and both downloads to `master`.

## Older tags

Tags before `r1` (`v0.1.0` to `v0.3.0`) used an earlier scheme and stay as published.
