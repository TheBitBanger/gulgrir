# 0021. A release is a version update tools can follow, with notes written for whoever runs it

- Status: accepted
- Date: 2026-12-24

## Context

An install owns its compose file ([0020](0020-an-install-owns-its-compose-file.md)), so
administrators expect the tool that watches their other services to report gulgrir's releases
too. Dependabot couldn't:

- Its pattern for versions doesn't match `r3`. It matches `v3`.
- It skips an image whose tag comes from a variable, like `${GULGRIR_VERSION:-dev}`.
- It shows the notes of the GitHub Releases in the repository the image's label names, and
  gulgrir published none. Nothing else said what a release changed either.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Keep `rN` and document a setting for each update tool | Every administrator would have to configure around our naming. |
| Three-part versions, `v1.4.0` | Each release would need a judgment about its size. A release keeps what the previous one did working, and the rare exception is told in its notes. |
| Plain numbers, `4` | `v4` is easier to recognize as a version, and it is what most update tools and people expect from a project's releases. |
| The publish workflow writes the new version into `compose.yml` itself | It would put a commit on `dev` that nobody reviewed and no check ran on. |
| Notes generated from the commits | Commits are written for whoever works on the code. |
| Notes only on GitHub | They would not travel with the repository, and nobody could review them with the change they describe. |
| Download `compose.yml` from the `dev` branch | While a release is being published, the file there already names an image that doesn't exist yet. |

## Decision

Releases continue as `v4`, `v5` and so on. `compose.yml` names the exact release. A release
commit sets that version and the release's notes in `CHANGELOG.md`, and the publish workflow
releases what the commit names. It creates a GitHub Release holding the notes and that
`compose.yml`, and the front page downloads the file from the newest one.

`GULGRIR_VERSION` goes away for new installs. Files copied earlier keep it, and the `dev` tag
keeps moving with each release, so they work as before.

## Consequences

- Without an update tool, an upgrade starts by changing the version in the compose file.
  `docker compose pull` alone no longer brings a new release.
- Every change that someone running or using gulgrir notices adds a line to `CHANGELOG.md`.
- The steps a release asks for live in its notes, not in the install guide.
- Until the first release named this way, the front page's download answers 404.
- After the first promotion, update tools would still propose releases that aren't promoted
  yet. The [design](../design.md#not-yet-designed) says what that takes.
