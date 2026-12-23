# Decisions

Decisions that shape the project, newest last. Neutral wording; the owner's own words are kept in the local log.

| # | Date | Question | Decision |
|---|---|---|---|
| 1 | 2026-12-22 | What should a HomeKit temperature change do in 4.0? | A `holdMode` option, `permanent` (default) or `timed` (the 3.x behaviour). [Detail](../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet) |
| 2 | 2026-12-22 | How is agent work organised here? | Adopt the universal roster: an overseer, with a CTO seat and a lead engineer to be started by the owner. [Roster](roster.md) |
| 3 | 2026-12-22 | What may be committed about agent work? | Professional documentation only; working logs stay out of the repository. [Rule](working-rules.md#public-repository) |
| 4 | 2026-12-22 | Do the two 3.x fixes (stale tile after a write; Off losing to a temperature sent with it) ship first as a patch? | No. They ship with 4.0. [Plan](handoffs/permanent-hold.md) |
| 5 | 2026-12-22 | 4.0: should a permanent hold survive Frost Protection being turned off? | Not in 4.0: rooms return to their schedule as today, and the README says so. Restoring holds is later work, after a hardware check. [Detail](handoffs/permanent-hold.md#leads-plan) |
| 6 | 2026-12-22 | 4.0: a temperature arrives on its own in a room that is Off | The room stays Off; the temperature is used at the next Heat |
| 7 | 2026-12-22 | 4.0: Auto and a temperature arrive together | Auto counts; the temperature is ignored |
| 8 | 2026-12-22 | 4.0: Heat arrives while a timed override is running | The override's temperature becomes a permanent hold |
| 9 | 2026-12-22 | Is there a beta release before 4.0 final? (asked in the CTO session, relayed by it) | Yes, a beta first. The workflow change, the channel name, the beta's length and every tag push still need their own go-ahead |
| 10 | 2026-12-22 | 4.0: what does Heat hold when no temperature has been chosen? (asked in the CTO session, relayed by it) | The room's Warmup comfort temperature. A temperature the owner chose comes first |
| 11 | 2026-12-22 | Does decision 6 also cover a room under Frost Protection or Vacation? (asked in the CTO session, relayed by it) | Yes, the same as Off: a temperature on its own leaves the room as it is, and is used at the next Heat. Heat or Auto still takes that room out, as an explicit choice |
| 12 | 2026-12-22 | Does Astra's first read here carry a planted fault, as the roster asks of a model's first reads? | No, not this one: Astra is a proven reviewer. The rule stands otherwise |
| 13 | 2026-12-22 | Who builds and reads from here on? | Claude models only, for now, to carry on through the roadmap. A fresh Claude session that did not build the work takes over Astra's reads; Fable is not included |
| 14 | 2026-12-22 | May the overseer commit each reviewed piece as it goes? | Yes, locally on `research`. Pushes, merges and releases still wait for the owner's word |
| 15 | 2026-12-22 | A change is waiting behind a slow one when Homebridge stops. Is it still sent? | As today: Off, Heat, Auto and child lock are sent if the earlier change finishes in time; a waiting temperature is dropped. No code change. [Detail](handoffs/permanent-hold.md#the-owners-choice) |
| 16 | 2026-12-22 | The beta channel's name, and the workflow change that goes with it | `beta`, and the change to `release.yml` is approved. Every tag push still needs its own go-ahead |
| 17 | 2026-12-22 | Is the beta channel accepted as built? | Yes (`930cc1d`). This covers neither a push nor a tag; the first beta tag proves the workflow. [Read](handoffs/permanent-hold.md#read-of-queue-row-13-2026-12-22) |
| 18 | 2026-12-22 | Which release does the child-lock fix ship in? | 3.13.3 now, from `main`, ahead of 4.0. Building and reading it is approved; the hardware check, the push and the tag still need the owner. [Brief](handoffs/permanent-hold.md#leads-brief-of-queue-row-18) |
| 19 | 2026-12-22 | 4.0: Heat arrives with the room's minimum temperature in a room that is Off | It counts as Heat alone. An Off tile shows that minimum only because the plugin raises Warmup's 0 to it. [Brief](handoffs/permanent-hold.md#leads-brief-of-row-c) |
| 20 | 2026-12-22 | 4.0: should Heat judged from an old reading be fixed in `timed` mode too? | Yes. Heat acts on the last change made, in both modes. [Brief](handoffs/permanent-hold.md#leads-brief-of-row-c) |
| 21 | 2026-12-22 | Should the plugin offer screen brightness in HomeKit? | Yes, as an option that is off by default, shown as a dimmable light, after 4.0. Which brightness values get a tile is still open |
| 22 | 2026-12-22 | Should the plugin show a second location on the same account? | No: skipped. It stays the first location only |
| 23 | 2026-12-22 | One release per feature step, or one large one? | One: 4.0, holding everything planned as 3.13.4, 4.0, 4.1 and 4.2. It replaces "after 4.0" in decision 21. Whether 3.13.3 still goes out on its own is not yet answered |
| 24 | 2026-12-22 | Does 3.13.3, the built child-lock fix, still go out on its own? | No: held for 4.0. It replaces decision 18 |
| 25 | 2026-12-22 | Which brightness does the HomeKit tile control? | Standby: one tile per thermostat. Warmup exposes no night brightness |
| 26 | 2026-12-22 | Does the plugin ask Warmup what a room is doing before it acts on a temperature alone, or on Heat without one? | Yes. If Warmup cannot be read, nothing is sent and HomeKit shows an error |
| 27 | 2026-12-22 | Heat sent with the room's minimum temperature, in a room that is not Off? | The minimum never counts as a choice for Heat. Set on its own in a heated room, it still holds |
| 28 | 2026-12-22 | A scene switches Frost Protection or Vacation and changes rooms too: what goes first? | The switch. A room's Off sent with a switch going on is not sent |
| 29 | 2026-12-22 | A switch tapped while a room's change is on its way? | It waits its turn |
| 30 | 2026-12-22 | Does 4.0 keep the Vacation temperature setting, and holds that survive Frost Protection and Vacation? | No, both are dropped. It narrows decision 23 |
| 31 | 2026-12-23 | Should the plugin set the brightness of a screen while in use? | Yes, in 4.0, from the plugin configuration only, with no HomeKit control. One level, 1 to 10, for all thermostats, sent once when it is set or changed, so a level set later on a thermostat stays. Left empty, the plugin does not touch it |
| 32 | 2026-12-23 | Should the standby brightness have a configuration setting too? | Yes, a default level like the one in use: one for all thermostats, sent once when it is set or changed, left alone when empty. It works with or without the Screen light. Standby takes 0 to 10 |
| 33 | 2026-12-23 | Should the publishing workflow be tightened before the first beta tag? | Yes. Tests and development tools run in a job without the right to publish, and the GitHub actions are pinned to exact versions |
| 34 | 2026-12-23 | What does the tile of a room that is Off show as its temperature, instead of the room's minimum? | The temperature that turning Heat on would hold, in 4.0. The room still shows Off and nothing heats; a scene saved from that tile records this temperature |
| 35 | 2026-12-23 | Do the tiles of rooms under Frost Protection or Vacation, which HomeKit also shows as Off, change with decision 34? | No: they show what Warmup reports, as before |
| 36 | 2026-12-23 | Does 4.0 go out as a beta first? | No: 4.0.0 is released directly, without a beta. It goes to `latest`, and is the first run of the new publishing jobs. The tag still needs the owner's word |
| 37 | 2026-12-23 | Do the remaining host checks come before the tag? | No: 4.0.0 ships as it is, taken to work until someone reports a fault. This covers a hold that heats, Vacation Mode off with no vacation running, and the rest of the host checklist. The CHANGELOG lists what has not been seen |
