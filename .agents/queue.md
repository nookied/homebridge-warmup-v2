# Queue

The one list of open work, in order. Release planning and history stay in [ROADMAP.md](../ROADMAP.md) and [CHANGELOG.md](../CHANGELOG.md). Finished rows are deleted; git keeps them.

Status: **ready**, **waiting** (on what is named), **doing**, **built** (awaiting its read), **blocked**.

| # | Work | Size | Builder | Read by | Accepted by | Status |
|---|---|---|---|---|---|---|
| 11 | Restore holds after Frost Protection and Vacation, after the [whole-house check](handoffs/permanent-hold.md#frost-and-vacation-check), which only the owner can run | hard to undo | — | — | — | dropped from 4.0, not planned (decision 30) |
| 14 | Capture what Apple Home and Siri send, from the debug log on 3.13.2: a scene with Off, one with Heat and a temperature, and a spoken "set to 21" on an Off room. Also a scene with Heat saved while an Off tile shows 5 °C, to see whether both arrive together | evidence, no code | Owner | — | Overseer | ready |
| 25 | The feature roadmap after 4.0: a read by the CTO seat, at the owner's word, then a plan for the owner | plan, no code | Overseer | — | Owner | [proposal](handoffs/roadmap.md) with the owner |
| 29 | Adversarial review, publishing and tools: session titles and links against the public-repository rule, some already pushed; the publish job runs development tooling with publish permission (widens row 17); `tools/probe-hold.js` accepts the 900 reading and masks less than it says | hard to undo (items 1, 2) | — | — | Owner for anything already pushed; Overseer for the rest | the publish job is done with row 17; the rest waits for the owner's choice; `research` has since been pushed |
| 30 | A setting for the Vacation Mode temperature, default 5 °C as now. The length stays 365 days, ended by the switch. In 4.0 (decision 23) | hard to undo (items 2, 3) | Sonnet, subagent | A fresh Claude session, then the lead's security read | Overseer | dropped (decision 30) |
| 32 | From the security read of row 31's correction: no test notices a screen level that is forgotten and then not sent (the code is right; the fault would only send a level once too often), and Homebridge 2.6.0 can put a save off by up to a second, so a power cut in that second keeps the old level on disk | small | — | — | Overseer | open: a test with a later change |
| 33 | The GitHub release text is the whole CHANGELOG, about 105,000 characters on 2026-12-23, against GitHub's limit of 125,000 (noted by the lead engineer with row 17). Beyond it the pinned release action cuts the end off | small | — | — | Overseer | open: shorten before it reaches the limit, some releases from now |
| 34 | From the read of row 17's correction: nothing fails if `ci.yml` and `release.yml` come to pin different commits of the same action, so a new pin could first run at a tag | small | — | — | Overseer | open: a short test at the next change to the workflows |
| 35 | The temperature range of a tile is set only when the tile is set up (start, or a change in the list of rooms). A maximum raised in Warmup while the plugin runs can leave a tile showing the old maximum until a restart (found by the read of row 15; older than it) | small | — | — | Overseer | open: not needed for 4.0 |
