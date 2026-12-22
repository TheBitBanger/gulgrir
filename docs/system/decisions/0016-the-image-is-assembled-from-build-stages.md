# 0016. The image is assembled from build stages on Debian slim

- Status: accepted
- Date: 2026-12-21

## Context

The image was built in place: the compiler, package managers and their caches stayed in it
after installing the apps. It took 1.11 GB on disk and 381 MB to download. What an
administrator installs should hold only what the app uses while it runs (SYS-16).

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Uninstall the tools in the step that installs them | Every later step that installs something has to remember to do the same, and one that forgets fails silently. |
| Alpine as the base | Smaller by tens of megabytes, but Node publishes only experimental builds for its C library, and every dependency would move to that library at once (SYS-11). |
| A base with no shell or package manager | The entrypoint is a shell script, and no such base carries both Python and Node. |

## Decision

Build stages install and build; the published stage starts again from the same Debian slim
Python base and copies in only their results. Node is copied from a build stage, which
installs the newest 26.x, so a rebuild picks up its security fixes. pnpm builds the screens
with the version in its lockfile instead; the two may differ, because built screens are
static files.

The health check asks with Node instead of curl, which nothing else in the image needs.

## Consequences

- The image takes 340 MB on disk, and about 112 MB to download when compressed locally.
- A tool added to a build stage never reaches an install.
- A system library the apps need must be installed in the published stage by name. Node needs
  `libatomic1`, for example. A missing one shows only when the app runs, so the smoke test
  is what catches it.
- Someone working inside the container no longer finds curl, pnpm or Poetry there.
- Unused parts of the base stay, such as Python's pip.
