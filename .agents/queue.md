# Queue

The one list of open work, in order. Release planning and history stay in [ROADMAP.md](../ROADMAP.md) and [CHANGELOG.md](../CHANGELOG.md). Finished rows are deleted; git keeps them.

Status: **ready**, **waiting** (on what is named), **doing**, **built** (awaiting its read), **blocked**.

| # | Work | Size | Builder | Read by | Accepted by | Status |
|---|---|---|---|---|---|---|
| 1 | Run `tools/probe-hold.js` on real hardware ([why](../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet)) | gate for 4.0 | Owner | — | Overseer | ready |
| 5 | CTO read of the 4.0 permanent-hold design, with the open behaviour questions; no build rows are cut before it is in | design | CTO (reads) | Overseer (checks each claim) | Owner | doing: asked for by the owner, 2026-12-22 |
| 2 | Plan the 4.0 permanent hold into rows, with briefs | hard to undo | Lead engineer (plan and briefs) | Overseer (briefs) | Overseer | built: [plan and briefs of rows A and B](handoffs/permanent-hold.md) filed and accepted; build rows are cut after row 5, and C to E also wait on row 1. Rows A and B ship with 4.0, not as a 3.x patch |
| 3 | Bring the `research` branch (probe script, research notes, this folder) into `main` | — | Overseer | — | Owner | waiting: owner's word |
| 4 | Dependabot pull request: `brace-expansion` bump (development dependency) | dependency | Overseer | — | Owner (merge) | ready |
