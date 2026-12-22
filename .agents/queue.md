# Queue

The one list of open work, in order. Release planning and history stay in [ROADMAP.md](../ROADMAP.md) and [CHANGELOG.md](../CHANGELOG.md). Finished rows are deleted; git keeps them.

Status: **ready**, **waiting** (on what is named), **doing**, **built** (awaiting its read), **blocked**.

| # | Work | Size | Builder | Read by | Accepted by | Status |
|---|---|---|---|---|---|---|
| 4 | Development-dependency alerts: lockfile bumps, and `overrides` raising `glob` and `minimatch` above the major versions the test tools ask for. Drop the overrides once those tools move | dependency | Sonnet (overrides: overseer) | Astra | Owner (commit and merge) | accepted by [Astra](handoffs/astra-read.md#reports); alerts close when it reaches `main` |
| 3 | Bring the `research` branch (probe script, research notes, this folder) into `main` | — | Overseer | — | Owner | waiting: owner's word |
| 1 | Run `tools/probe-hold.js` on real hardware ([why](../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet)): read-only now; the `--write` test after row 6 | gate for 4.0 | Owner | — | Overseer | doing: [read-only run done](handoffs/permanent-hold.md#read-only-probe-2026-12-22); the write test is owed |
| 2 | Plan of the 4.0 permanent hold: fold in the answers and the read, then brief row C | hard to undo | Lead engineer | Overseer (briefs) | Overseer | doing |
| 6 | Probe: require the room id in the hold mutation and print how long the read-back took, stop printing raw responses (ids), and test an override running out ([F4, F10](handoffs/permanent-hold.md#the-ctos-read)) | writes to the account | Sonnet | Astra | Overseer | ready |
| 7 | Row A: refresh the tile after a write ([brief](handoffs/permanent-hold.md#leads-brief-of-row-a)) | not small | Sonnet | Astra | Overseer | built: [Astra's findings](handoffs/astra-read.md#reports) mended (`dc8bc42`), checked by the overseer, awaiting her [re-read](handoffs/astra-read.md#re-read) |
| 8 | Row B: Off wins over a temperature sent with it ([brief](handoffs/permanent-hold.md#leads-brief-of-row-b)) | hard to undo | Sonnet | Astra, then the lead's security read | Overseer | built: [Astra's finding](handoffs/astra-read.md#reports) mended (`dc8bc42`), checked by the overseer, awaiting her [re-read](handoffs/astra-read.md#re-read); then the lead's security read |
| 9 | Row C: `holdMode` and the new meaning of temperature, Heat and Auto | hard to undo, hard | named with its brief | Astra, then the lead's security read | Overseer | waiting: rows 1, 2 and 8 |
| 10 | Rows D to G: Frost and Vacation documentation and switch refresh, child-lock query, release text, host checklist and release | mixed | named with their briefs | Astra | Overseer; the release is the owner's | waiting: row 9 |
| 12 | `npm audit` also reports `semver` (moderate, development only), not among the alerts | dependency | Sonnet | Astra | Overseer | ready |
| 11 | Later: restore holds after Frost Protection, after the [whole-house check](handoffs/permanent-hold.md#frost-and-vacation-check) | hard to undo | — | — | — | waiting: 4.0 released |
| 13 | Release workflow: a version with a hyphen publishes on a `beta` channel as a prerelease and can never go out as `latest`; release steps in CLAUDE.md follow. Needed before any beta tag | hard to undo (items 1, 6) | named with its brief (lead) | Astra, then the lead's security read | Owner | ready for its brief |
| 14 | Capture what Apple Home and Siri send, from the debug log on 3.13.2: a scene with Off, one with Heat and a temperature, and a spoken "set to 21" on an Off room | evidence, no code | Owner | — | Overseer | ready |
| 15 | An Off room's tile shows 5 °C, the plugin's clamp of a 0 target. Changing what it shows is a behaviour change | not small | — | — | Owner (what it should show) | waiting: owner's choice |
| 16 | A mode or child-lock write queued behind a slow one, or arriving after shutdown, is still sent (seen while mending rows 7 and 8, from reading the code, not run) | not small | — | — | Lead (brief) | ready |
