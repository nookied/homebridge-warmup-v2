# Astra's read: rows 4, 7 and 8

The reader is given the row, the brief and the diff. Read each row in a session that did not build it.

| Row | What it says | Brief | Diff |
|---|---|---|---|
| 4 | Development-dependency alerts: lockfile bumps, and `overrides` raising `glob` and `minimatch` above the major versions the test tools ask for | the row | `git show 658cf7b` |
| 7 | Row A: refresh the tile after a write | [brief of row A](permanent-hold.md#leads-brief-of-row-a) | `git show 49fa6e9` |
| 8 | Row B: Off wins over a temperature sent with it | [brief of row B](permanent-hold.md#leads-brief-of-row-b) | `git show bd5607a` |

## How

- Read [CLAUDE.md](../../CLAUDE.md) and [the working rules](../working-rules.md) first.
- Answer "is the code right". Run the built thing: `npm ci && npm run lint && npm test && npm run smoke`, and name anything skipped.
- Never run anything that uses a Warmup account (`tools/probe-*.js`, the live tests).
- Write your report at the end of this file, one section per row: accepted, findings that block it, or evidence still needed. Each finding says where it is and what it breaks.
- Write nothing else. Do not change code, commit or push.

# Reports
