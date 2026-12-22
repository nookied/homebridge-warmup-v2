# Astra's read: rows 4, 7 and 8

The reader is given the row, the brief and the diff. Read each row in a session that did not build it.

| Row | What it says | Brief | Diff |
|---|---|---|---|
| 4 | Development-dependency alerts: lockfile bumps, and `overrides` raising `glob` and `minimatch` above the major versions the test tools ask for | the row | `git show 658cf7b` |
| 7 | Row A: refresh the tile after a write | [brief of row A](permanent-hold.md#leads-brief-of-row-a) | `git show 49fa6e9` |
| 8 | Row B: Off wins over a temperature sent with it | [brief of row B](permanent-hold.md#leads-brief-of-row-b) | `git show bd5607a` |

## Re-read

Rows 7 and 8 were blocked at the first read and mended in one commit: `git show dc8bc42`. Check each finding under [Reports](#reports) against it, and whether the mend breaks anything either brief holds to. Add your verdicts under a new heading at the end; leave the first report as it is.

## How

- Read [CLAUDE.md](../../CLAUDE.md) and [the working rules](../working-rules.md) first.
- Answer "is the code right". Run the built thing: `npm ci && npm run lint && npm test && npm run smoke`, and name anything skipped.
- Never run anything that uses a Warmup account (`tools/probe-*.js`, the live tests).
- Write your report at the end of this file, one section per row: accepted, findings that block it, or evidence still needed. Each finding says where it is and what it breaks.
- Write nothing else. Do not change code, commit or push.

# Reports

Shared checks on Node 26.15.0: `npm ci`, `npm run lint`, `npm test` (206 passed) and `npm run smoke` passed. Skipped the three live tests, account probes and real-host checks. I replayed the regression tests against each parent revision's `src/index.js` in memory and used the platform test doubles for the additional cases below.

## Row 4 — Accepted (`658cf7b`)

The overrides resolve to `glob` 14.0.9 and `minimatch` 11.0.21. `npm ls` reported no invalid dependencies, and `test-exclude` found the same source files through its synchronous and asynchronous glob APIs. Runtime dependencies are unchanged. `npm audit --omit=dev` was clean; the full audit still reports the moderate development-only `semver` advisory tracked in row 12.

## Row 7 — Blocked (`49fa6e9`)

- **A stale response can remove the tile and leave a write running after shutdown.** `src/index.js:282–320` checks `isStale` only for rooms present in the response. With two rooms, I started a read returning only B, requested 21 °C in A, then released the read. Reconciliation unregistered A and deleted its debounce entry without cancelling the timer. I called `shutdown()` before 300 ms; the timer still called `setTargetTemperature` for A. Defer removal of a room covered by the stale-reading guard until a fresh read confirms its absence. Test that shutdown still rejects the pending temperature and sends nothing.
- **Initial discovery can restart polling after shutdown.** `src/index.js:247–260,342–345` accepts a late bootstrap result and clears `_stopped` in `startPolling()`. I emitted launch, called `shutdown()` and let the successful callback run. It registered three accessories and started an interval. This pre-existing path bypasses the new shutdown guarantee. Ignore late discovery results before reconciliation.

All five required regressions failed before and pass now. The unaffected room and cancelled refresh checks passed before; the handler already answered promptly, but the assertion that a later read occurs required row A. Row G still needs to verify the two-second delay on hardware.

## Row 8 — Blocked (`bd5607a`)

**Off misses an unsent temperature queued behind another write.** `src/index.js:770–775,802–807,885–893` removes the debounce entry as soon as the temperature joins the write queue. Off only checks the debounce entry. I held Auto open, requested 21 °C, advanced 350 ms, requested Off and released Auto. The client sent 21 °C before Off. With Off set to time out, the temperature caller succeeded and Off rejected. This can leave an override heating the room if Off fails. Keep queued temperatures cancellable until their cloud call starts; verify that an intervening Off suppresses the call and supplies its result to every waiting caller on both success and failure.

Both same-request orders and the rejected-Off cases failed before and pass now. Read-back already passed with row A, as did Heat/Auto and cross-room isolation. The lead's security review and row G's real Home scene check remain outstanding.

# Re-read of `dc8bc42`

On Node 26.15.0, `npm ci`, `npm run lint`, `npm test` (216 passed) and `npm run smoke` passed. Skipped the three live tests, account probes and real-host checks. I replayed the ten added tests with the parent revision's `src/index.js` in memory: nine failed before the fix; cross-room isolation already passed.

## Row 7 — Accepted

Both findings are resolved. A stale omission now preserves the accessory until a fresh read confirms removal. Shutdown can still reject the waiting temperature with `-70402` and prevent the call. A late discovery callback leaves the accessory cache untouched and polling stopped. Row G still needs to verify the two-second delay on hardware.

## Row 8 — Blocked

The original queue finding is resolved. Off withdraws temperatures queued behind Auto, and callers share Off's success or failure. Shutdown also rejects queued temperatures before dispatch.

**A deferred temperature can still be sent after a later Off or shutdown.** At `src/index.js:854–860`, `setTemperatureAfterOff` yields before recording the temperature. If Auto cancels the first Off window, the continuation starts a debounce without checking what happened since Auto. Until then neither `takeUnsentTemperatures` nor `shutdown()` can see it.

I reproduced this with the platform test doubles in memory. After a successful Off, advance 100 ms, then invoke 22 °C, Auto and Off synchronously in that order. After 650 ms all three callers had succeeded and the client had sent 22 °C after the final Off, which can turn heating back on. Replacing the final Off with `shutdown()` still sent 22 °C; replacing it with 23 °C sent only the older 22 °C. These cases require the final action before the microtask resumes. Whether Apple Home delivers this sequence is unverified.

Track the pending temperature from entry so a later Off can supply its result, shutdown can reject it, and a newer temperature wins. Cover all three sequences while preserving the existing temperature-first Auto/Heat cases. The lead's security review and row G's Home scene check remain outstanding.
