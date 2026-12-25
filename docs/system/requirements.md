# System requirements

Gulgrir keeps every backlog in one place: books, films, shows, games, music, anime, manga,
light novels and personal projects. It helps the user rotate through them, so binging one
thing doesn't bury everything else.

## Who it is for

The primary user is the author: someone with a large backlog spread over many services and
notepads, who also works on side projects. They tend to get absorbed in one thing and forget
the rest, and they want time spread evenly across areas, for example about as much on books as
on films, and on work projects as on leisure. No existing tool does all of this.

The product is packaged for others like them: self-hosting hobbyists with basic hosting
skills, who value privacy.

## Cross-cutting requirements

| ID    | Need                                                                                                                                  | Why                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| SYS-1 | A user needs every consumption list and project in one place instead of spread over many sites.                                       | So nothing in the backlog is forgotten and no lists need juggling.          |
| SYS-2 | The same lists need to serve personal projects and hobbies, not only media.                                                           | So work and play rotate by the same rules.                                  |
| SYS-3 | A user's data needs to stay on hardware they control and never be sold, profiled, or used for ads.                                    | Privacy is why they self-host.                                              |
| SYS-4 | Someone with basic self-hosting skills needs to install, upgrade, and run the system without expert help.                             | That is the audience.                                                       |
| SYS-5 | The system needs to run on a Linux host, Debian first. Other platforms are a bonus.                                                   | That is what the audience runs.                                             |
| SYS-6 | One instance needs to serve up to about 100 accounts.                                                                                 | It is a hobbyist product, not a service.                                    |
| SYS-7 | A user needs to use the product from both desktop and phone.                                                                          | Timers, quick look-ups ("have I seen this?") and recommendations happen away from a desk. |
| SYS-8 | A user needs numbers and charts about their library and their time.                                                                   | So they can see their patterns and adjust how they work.                    |
| SYS-9 | An administrator needs instance backups that can be restored.                                                                         | Losing a library curated over years is the worst failure.                   |
| SYS-10 | Data already in the running instance (items, history, tags, filters, time entries) needs to survive any change of technology.        | The system is in daily use.                                                 |
| SYS-11 | Every released version needs to keep everything the previous release did working.                                                   | The instance is in daily use, and a broken release means lost days or lost data. |
| SYS-12 | An administrator needs the stack they install from to be the one every release is checked against.                                  | A copy kept by hand drifts, and a release can then break real installs with nobody noticing until a user does. |
| SYS-13 | An administrator needs the stack on their server to be their own: they choose and update what surrounds the app, and an upgrade never asks them to replace it. | They already look after other services in their own way, and a hand merge on every upgrade is where self-hosters get stuck or lose settings. |
| SYS-14 | An administrator needs to see which parts of the stack are required and which are optional, and to turn an optional part on without changing the required ones. | Only the app and its database are required; anything else is a choice, and should cost nothing to skip. |
| SYS-15 | An administrator needs backups to be part of the product: taken whenever they ask from within the app, and on their own before every update, with nothing else to install or run. | A backup that takes extra setup gets skipped, and an update is when data is most at risk. |
| SYS-16 | What an administrator installs needs to hold only what the app uses while it runs.                                                 | The rest wastes time and disk on their server, and every unused tool is one more thing that can have a security hole. |
| SYS-17 | An administrator needs an upgrade to download only what changed since the version they run.                                         | A small fix shouldn't cost as much time as installing from nothing. |
| SYS-18 | An administrator needs every release to ship without any known security hole that already has a fix.                               | The app holds their data and passwords, and they can't repair what is inside a release themselves. |
| SYS-19 | The maintainer needs to be stopped by such a hole soon after it becomes known, in the parts being retired as much as in the new ones. | Old screens stay exposed until they are gone, and a warning that stops nothing gets ignored. |
| SYS-20 | An administrator needs the parts a release takes from others to have been public long enough for a tampered one to be caught. A fix for a known security hole may come sooner, when the maintainer chooses it. | A hijacked version is usually caught within days, and taking it at once would put it on every install. |
| SYS-21 | A user needs every screen to load all it needs from their own instance.                                                            | An outside site would learn when they use the app and could change what runs in their session, and a screen would break whenever that site is out of reach. |
| SYS-22 | An administrator needs to know which database versions a release works with, and to hear before that changes. | They choose the database's version, and moving to a new one can mean converting their data. |
| SYS-23 | An administrator needs to hear about a new release through the update tool they already use, with what changed and what they must do. | Nobody checks a project's page for news, and an upgrade without notes is a gamble with their data. |
| SYS-24 | The maintainer needs to hear within about a month of a newer version of anything a release contains, already checked with the app. | Administrators can't update what is inside a release, so a security fix nobody noticed would stay missing on every install. |
| SYS-25 | An administrator needs their data carried over when they move to a new major version of the database, without converting it by hand, and with the old data kept until they are sure. | The steps by hand are easy to get wrong, and people put the move off until their version gets no more fixes. |

## Out of scope

| Not doing                                       | Why                                                        |
| ----------------------------------------------- | ---------------------------------------------------------- |
| Acquiring or downloading media                  | Other tools, like the \*arr stack, do this well.           |
| Managing media files                            | Same.                                                      |
| Working offline                                 | Too much effort for the value; revisit if it becomes important. |
| Sharing lists or boards between users           | Nobody needs it yet.                                       |
| Writing back to external services               | Gulgrir is authoritative; data only flows in.              |
| User-defined lifecycle stages                   | Standard stages plus tags cover real workflows.            |
