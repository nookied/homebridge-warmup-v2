# Queue

The one list of open work, in order. Release planning and history stay in [ROADMAP.md](../ROADMAP.md) and [CHANGELOG.md](../CHANGELOG.md). Finished rows are deleted; git keeps them.

Status: **ready**, **waiting** (on what is named), **doing**, **built** (awaiting its read), **blocked**.

| # | Work | Size | Builder | Read by | Accepted by | Status |
|---|---|---|---|---|---|---|
| 1 | Run `tools/probe-hold.js` on real hardware ([why](../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet)) | gate for 4.0 | Owner | — | Overseer | ready |
| 2 | Plan the 4.0 permanent hold into rows, with briefs | hard to undo | Lead engineer (plan and briefs) | Overseer (briefs) | Overseer | waiting: lead session; the parts that depend on row 1 wait for its result |
| 3 | Bring the `research` branch (probe script, research notes, this folder) into `main` | — | Overseer | — | Owner | waiting: owner's word |
| 4 | Dependabot pull request: `brace-expansion` bump (development dependency) | dependency | Overseer | — | Owner (merge) | ready |
