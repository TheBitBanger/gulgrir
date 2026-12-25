# Releasing

Releases are numbered `v4`, `v5`, … with no padding, continuing from `r3`
([0021](../system/decisions/0021-a-release-is-a-version-tools-can-follow.md)). Release `vN` is
an image tag, a git tag and a GitHub Release, all from one commit. Each ships through two
channels of `ghcr.io/thebitbanger/gulgrir`:

| Channel   | Gets a release                                   | Image tags            |
| --------- | ------------------------------------------------ | --------------------- |
| `dev`     | when the publish workflow releases `dev`         | `:dev`, `:vN`         |
| `latest`  | when `vN` is promoted after days of daily use    | `:latest`             |

Promotion re-points `:latest` at the image `vN` already published, without rebuilding, so
stable is exactly what ran on `dev`. It also fast-forwards `master` to `vN`, so
`git describe --tags origin/master` names the release `:latest` serves.

## Notes

A release's notes are its section in [`CHANGELOG.md`](../../CHANGELOG.md). A change that
someone running or using gulgrir would notice adds a line under `## Unreleased`, in the same
commit. Add that heading above the newest release if it isn't there.

Write for that person, not for whoever works on the code. If they must do something to
upgrade, give the steps under "What you must do", naming the lines to change, and mark the
change there as breaking. The notes are also shown on GitHub's release page and in update
tools, so give links their full address, and keep each paragraph or list item on one line,
because GitHub shows every line break there.

## Cutting a release

1. Exercise what changed in development. If the release changes data or routing, rehearse it
   on a copy of the production backup
   ([restoring it into dev](environment.md#restore-a-production-backup)).
2. Prepare the release commit:
   - in `CHANGELOG.md`, rename `## Unreleased` to `## vN`, and check that "What you must do"
     gives the steps or says there are none;
   - in `compose.yml`, change the app's image to `vN`.
3. Run `git fetch --tags`, then `scripts/release.sh`. It prints the notes as they will be
   published, or everything that is wrong with the version or the notes.
4. Run `make check`, even if it passed before, because an advisory may have appeared since.
   Run `make smoke-test-image`.
5. Commit, push to `dev`, and wait for the check run to pass.
6. Start the release: `gh workflow run publish-image.yml --ref dev`.
7. Change the server's image line to `vN` as [Upgrade](../operations/install.md#upgrade)
   says, and use it.
8. Once the [first promotion](#the-first-promotion) has happened, check where `:latest` is
   (`git describe --tags origin/master`). If an earlier release has had a few days of daily
   use without problems, promote it:
   `gh workflow run promote-image.yml -f tag=vN`.

The workflow releases the head of `dev`. It first refuses a commit the check workflow didn't
pass and anything `scripts/release.sh` refuses. It then builds the image once, smoke-tests
it, pushes it as `:vN` and `:dev`, and last creates the GitHub Release and its git tag. If a
step fails, no release exists: fix the cause and run it again with the same number.

Don't push a workflow change while a release runs, and keep `dev` as the repository's default
branch. GitHub lets the workflow create a release only when the commit's workflows match the
default branch's.

Problems are fixed forward in a new release, never by rolling a channel back.

## The first promotion

`:latest` tells strangers the app is ready for them. The first release is promoted only once
the app is TypeScript alone, with Django removed, and fetches metadata for the library. Until
then `:latest` doesn't exist.

Before it, settle how update tools and the front page's download follow only promoted
releases; the [system design](../system/design.md#not-yet-designed) says what that takes.

## Older tags

`r1` to `r3` came before this naming, and `v0.1.0` to `v0.3.0` used an earlier scheme. They
stay as published, without notes.
