# Queue

The one list of open work, in order. Release planning and history stay in [ROADMAP.md](../ROADMAP.md) and [CHANGELOG.md](../CHANGELOG.md). Finished rows are deleted; git keeps them.

Status: **ready**, **waiting** (on what is named), **doing**, **built** (awaiting its read), **blocked**.

| # | Work | Size | Builder | Read by | Accepted by | Status |
|---|---|---|---|---|---|---|
| 4 | Development-dependency alerts: lockfile bumps, and `overrides` raising `glob` and `minimatch` above the major versions the test tools ask for. Drop the overrides once those tools move | dependency | Sonnet (overrides: overseer) | Astra | Owner (commit and merge) | built: awaiting its read; alerts close when it reaches `main` |
| 3 | Bring the `research` branch (probe script, research notes, this folder) into `main` | — | Overseer | — | Owner | waiting: owner's word |
| 1 | Run `tools/probe-hold.js` on real hardware ([why](../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet)): read-only now; the `--write` test after row 6 | gate for 4.0 | Owner | — | Overseer | ready (read-only) |
| 2 | Plan of the 4.0 permanent hold: fold in the answers and the read, then brief row C | hard to undo | Lead engineer | Overseer (briefs) | Overseer | doing |
| 6 | Probe: require the room id in the hold mutation and print how long the read-back took ([F4, F10](handoffs/permanent-hold.md#the-ctos-read)) | writes to the account | Sonnet | Astra | Overseer | ready |
| 7 | Row A: refresh the tile after a write ([brief](handoffs/permanent-hold.md#leads-brief-of-row-a)) | not small | Sonnet | Astra | Overseer | ready |
| 8 | Row B: Off wins over a temperature sent with it ([brief](handoffs/permanent-hold.md#leads-brief-of-row-b)) | hard to undo | Sonnet | Astra, then the lead's security read | Overseer | waiting: row 7 |
| 9 | Row C: `holdMode` and the new meaning of temperature, Heat and Auto | hard to undo, hard | named with its brief | Astra, then the lead's security read | Overseer | waiting: rows 1, 2 and 8; question 3, and whether decision 6 covers Frost and Vacation |
| 10 | Rows D to G: Frost and Vacation documentation and switch refresh, child-lock query, release text, host checklist and release | mixed | named with their briefs | Astra | Overseer; the release is the owner's | waiting: row 9 |
| 12 | `npm audit` also reports `semver` (moderate, development only), not among the alerts | dependency | Sonnet | Astra | Overseer | ready |
| 11 | Later: restore holds after Frost Protection, after the [whole-house check](handoffs/permanent-hold.md#frost-and-vacation-check) | hard to undo | — | — | — | waiting: 4.0 released |
