# 0010. Every push is checked as on the developer's machine, and releases publish the tested image

- Status: accepted; its warning-only audits superseded by [0017](0017-a-known-hole-in-a-shipped-package-fails-the-check.md) for what a release ships; the workflow picking the number, and the name `rN`, superseded by [0021](0021-a-release-is-a-version-tools-can-follow.md)
- Date: 2026-12-17

## Context

[0006](0006-one-check-target-with-biome.md) made `make check` the one quality target, run by
hand before each commit, with every audit only warning. Nothing checked a push: a commit
made without running it reached `dev` unchecked. A release started by pushing an `rN`
tag, so its number was spent before anything was tested, and the publish workflow
smoke-tested one build of the image and then built it again to push, so the published image
was not the one tested. The new app's dependencies were never audited.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| CI runs its own list of steps on the runner | Two lists drift, and a check that passes locally can fail in CI for reasons of environment, or the reverse. |
| A target per action (test, lint, format, ...) beside `make check` | The question before a commit is always the whole one; the suites run in seconds. |
| Build and smoke-test an image on every push | Minutes per push for a check that matters only when a release is cut. |
| Publish by building again after the smoke test, from cache | The cache doesn't guarantee the same image; the tested one should be the published one. |
| Push the image under a candidate tag, then smoke-test it | The untested image is public, if only under another tag. |
| Keep starting a release by pushing its tag | The number is spent before the smoke test, and the tag is a manual step the workflow can take. |
| Lefthook for the hook | A tool to install on every host for one hook that runs one target. |

## Decision

- `make check` stays the one target a commit must pass. CI runs it on every push to any
  branch, in the same dev image, and a pre-push hook shipped in `.githooks/` runs it
  locally.
- Every check fails the run, except the Django stack's audits, which keep warning until
  that stack is retired. `pnpm audit` joins the run and fails on high and critical
  findings.
- `make smoke-test-image` builds and tests the release image; it runs locally before a
  release and in the publish workflow. A release is started by hand. The workflow takes
  the head of `dev`, refuses it unless the check workflow passed there, picks the next
  `rN`, builds the image once and smoke-tests it on the runner. Only then does it push
  that same image as `rN` and `dev` and tag the commit. Local builds are labelled version
  `local`, published ones `rN`.

This supersedes 0006's single target and its rule that audits never fail; 0006's choice of
Biome stands.

## Consequences

- A push that fails a check is visible on the branch within minutes, whatever was run
  locally.
- A new advisory against the new app's packages fails the next run, even for a change that
  touched no dependency.
- Each CI run builds the dev image from scratch, adding minutes; layer caching can come
  later if that hurts.
- Nothing untested reaches the registry, and every `rN` tag has a tested image behind it.
- The image is pushed from the runner's local Docker. Its provenance and SBOM survive only
  if that Docker keeps attestations (the containerd image store); if not, they are dropped
  or added by an attestation step after the push.
- Each clone opts into the hook once; a clone that doesn't is still caught by CI.
