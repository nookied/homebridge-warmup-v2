# Roadmap after 4.0: proposal

2026-12-22. The CTO seat's read, at the owner's word ([queue row 25](../queue.md)). The CTO read code and documents and ran nothing. **A proposal: none of it is decided** unless [decisions.md](../decisions.md) says so.

**Owner, 2026-12-22 (decision 23): one release, 4.0, once everything planned up to 4.2 is ready.** The order of work below still holds; the separate 3.13.4, 4.1 and 4.2 releases do not. 3.13.3 is held too (decision 24): the child-lock fix ships in 4.0.

**Later the same day (decision 30):** the Vacation temperature setting and holds that survive Frost Protection and Vacation are dropped.

## View

Harden first, then one feature per minor release, each behind a check on real hardware. The faults the adversarial review found share one root: when the plugin's record of a room's mode can be trusted. No feature after 4.0 is urgent.

## Order

1. 3.13.3 as built. Do not reopen it.
2. The two faults also in 3.13.2 (row 26), proposed as 3.13.4.
3. `main` into `research`, so `research` has the working lock query.
4. Rows 27, 21 and 22 as one design pass. Suggested rules:
   - A write that failed without a clear refusal leaves the room's mode unknown until a fresh reading. On an unknown mode nothing is skipped.
   - A room with no reported mode is unknown, not on schedule.
   - Every per-room call requires a room id and refuses a missing one before sending.
   - The Frost and Vacation switches share the rooms' order and record.
5. The review's simulated Warmup (lag, failures that landed, random order) in the test suite.
6. Rows 28, 19 and 23.
7. Rows 17 and 29 before the first beta tag.
8. Row 14, then row 15.
9. Row 10: hardware checks, beta, 4.0.

For row 26: retry a failed start with a capped back-off, never on refused credentials, and refuse taps until the start succeeds.

## Choices for the owner

| Question | CTO's pick | Other options |
|---|---|---|
| When do the two old faults ship? | 3.13.4, right after 3.13.3 | With 4.0; inside 3.13.3 |
| The publish job (rows 17, 29) | Tighten before the first beta tag | After 4.0; leave it |
| Session names and links already pushed | Remove from files, keep the two commit messages | Rewrite history |
| What an Off tile shows (row 15) | The temperature Heat would hold | The same, in 4.1; keep the minimum |
| Screen brightness, which value | Standby | Active; both |

The publish job change keeps the file name `release.yml` and a blank environment, or trusted publishing breaks.

## Features

| Release | What | Note |
|---|---|---|
| 4.1 | Holds survive Frost Protection and Vacation (row 11), and a setting for the Vacation temperature, default 5 °C | Needs a whole-house check only the owner can run |
| 4.2 | Screen brightness (row 24) | Unknown: whether standby 0 blanks the screen |
| Not scheduled | Hold until the next heating period | When a user asks. The device's time zone read empty, and an override lasts 24 hours at most |

**Not to build:** per-room frost tiles, sensor offsets, new energy graphs, display background, style and sounds, schedule editing, geofencing, a Boost switch. A second location is already ruled out (decision 22).
