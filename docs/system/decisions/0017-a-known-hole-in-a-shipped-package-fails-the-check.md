# 0017. A known hole in a package a release ships fails the check, in Django too

- Status: accepted
- Date: 2026-12-21

## Context

[0010](0010-every-push-is-checked-as-on-the-developers-machine.md) let the Django stack's
audits only warn, because that stack is being retired. The warning looked the same whether
it hid one finding or many, and 35 advisories against Django and sqlparse built up in the
published image, all with fixes available. Django serves every screen that hasn't moved, so it
stays exposed until it is gone.

The new app's packages wait seven days before they are locked and get monthly update pull
requests. Django's had neither.

## Alternatives

| Option | Rejected because |
| ------ | ---------------- |
| Keep warning, and print the number of findings | It still stops nothing. |
| Fail on every Python package, development tools included | A hole in a linter would block a fix to the app, though no install ever receives the linter. |
| Audit the packages installed in the dev container | The result depends on when that container was last built. The lockfile is what the next release installs. |
| Rely on GitHub's own alerts | They notify one person and stop nothing. They can still be added for the days when nobody pushes. |

## Decision

`make check` fails on any advisory against a package the Django side ships: the Python
packages in `poetry.lock`'s main group and the browser libraries in the root `package.json`'s
`dependencies`. Audits of its development tools keep warning, and so does bandit.

Python packages follow the new app's rules: seven days public before they are locked, a
security fix let in sooner by name, and one grouped update pull request a month. Those pull
requests change only the lockfile, so a retiring stack isn't offered a new major version of
Django.

This supersedes 0010's rule that the Django stack's audits only warn, for what a release ships.

## Consequences

- A new advisory can fail a push that touched no dependency. Updating the package comes
  first, then the push.
- An advisory with no fix yet has to be exempted by hand, and the exemption removed by hand.
- Poetry applies the minimum age from version 2.4, so the project refuses older ones.
- Once Django is gone, its audits, its update pull requests and Poetry go with it.
