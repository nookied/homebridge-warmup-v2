# Queue

The one list of open work, in order. Release planning and history stay in [ROADMAP.md](../ROADMAP.md) and [CHANGELOG.md](../CHANGELOG.md). Finished rows are deleted; git keeps them.

Status: **ready**, **waiting** (on what is named), **doing**, **built** (awaiting its read), **blocked**.

| # | Work | Size | Builder | Read by | Accepted by | Status |
|---|---|---|---|---|---|---|
| 4 | Development-dependency alerts: lockfile bumps, and `overrides` raising `glob` and `minimatch` above the major versions the test tools ask for. Drop the overrides once those tools move | dependency | Sonnet (overrides: overseer) | Astra | Owner (commit and merge) | accepted by [Astra](handoffs/astra-read.md#reports); alerts close when it reaches `main` |
| 3 | Bring the `research` branch (probe script, research notes, this folder) into `main` | — | Overseer | — | Owner | waiting: owner's word |
| 2 | Plan of the 4.0 permanent hold: fold in the answers and the read, then brief row C | hard to undo | Lead engineer | Overseer (briefs) | Overseer | doing: folding in the [write test](handoffs/permanent-hold.md#write-test-2026-12-22) |
| 9 | Row C: `holdMode` and the new meaning of temperature, Heat and Auto | hard to undo, hard | named with its brief | Astra, then the lead's security read | Overseer | waiting: row 2. Its brief says whether Heat soon after Off doing nothing is fixed in `timed` mode too ([read](handoffs/permanent-hold.md#read-of-row-b-and-its-correction-2026-12-22)) |
| 10 | Rows D to G: Frost and Vacation documentation and switch refresh, child-lock query, release text, host checklist (with the two-second read-back and the Off scene check) and release | mixed | named with their briefs | Astra | Overseer; the release is the owner's | waiting: row 9. The release text also says whether the `beta` channel is moved after 4.0.0, which does not move it. After the first beta tag: `beta` holds it, `latest` is unchanged, and the GitHub release says "Pre-release" |
| 11 | Later: restore holds after Frost Protection, after the [whole-house check](handoffs/permanent-hold.md#frost-and-vacation-check) | hard to undo | — | — | — | waiting: 4.0 released |
| 14 | Capture what Apple Home and Siri send, from the debug log on 3.13.2: a scene with Off, one with Heat and a temperature, and a spoken "set to 21" on an Off room | evidence, no code | Owner | — | Overseer | ready |
| 15 | An Off room's tile shows 5 °C, the plugin's clamp of a 0 target. Changing what it shows is a behaviour change | not small | — | — | Owner (what it should show) | waiting: owner's choice |
| 17 | The workflows name `checkout`, `setup-node` and the release action by movable version tags, in the job that can publish to npm too, and no GitHub rule protects `v*` tags (found by the security read of row 13; older than it) | hard to undo (item 6) | — | — | Owner (whether to do it) | waiting: owner's choice |
| 18 | Child lock is rejected by Warmup in the released version (`deviceAdvanced` lacks its sub-selection; [write test](handoffs/permanent-hold.md#write-test-2026-12-22)). This is row E of the plan | hard to undo (item 4) | — | — | Owner (which release) | waiting: owner's choice of 3.13.3 now or 4.0 |
| 19 | The countdown HomeKit shows is `overrideDur`, which did not count down in the [write test](handoffs/permanent-hold.md#write-test-2026-12-22): it may show the whole length, not the time left. One run | not small | — | — | Lead (with row C) | waiting: row 2 |
