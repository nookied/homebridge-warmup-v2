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
