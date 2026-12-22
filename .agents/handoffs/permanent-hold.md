# Package: 4.0 permanent hold

Queue row 2. Rests on [decision 1](../decisions.md), the [agreed design](../../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet) and the [research](../../docs/research/permanent-hold.md). Read at `39b3a65`.

- [Lead's plan](#leads-plan): rows, questions for the owner, what the hardware probe decides
- [Lead's brief of row A](#leads-brief-of-row-a): refresh after a write
- [Lead's brief of row B](#leads-brief-of-row-b): Off wins

---

# Lead's plan

## Rows

| Row | Work | Kind | Waits for | Brief |
|---|---|---|---|---|
| A | Refresh the tile after a write, and never show a reading older than that write | Not small | — | Below |
| B | Off wins over a temperature sent with it | Hard to undo (list items 3, 4) | A | Below |
| C | `holdMode`, the `deviceFixed` call, and the new meaning of temperature, Heat and Auto | Hard to undo (3, 4); hard (c: client, handlers and config change together) | B, the hardware probe (queue row 1), questions 2, 3 and 4 | After those |
| D | What Frost Protection and Vacation do to held rooms | Hard to undo (3, 4) | C, question 1, and the [frost and vacation check](#frost-and-vacation-check) if a hold is to survive | After those |
| E | Child-lock query: add the sub-selection the schema asks for | Hard to undo (4) | The hardware probe. Drop the row if the shipped query is accepted | After that |
| F | Release text: CHANGELOG entry, QA checklist, roadmap | Small | D | The overseer's |
| G | QA checklist on a real Homebridge host, then the lead's security read, then the release | Gate | F | — |

One writer at a time: A to D all change `src/index.js`, so they run in that order. E can go anywhere after the probe.

A and B change nothing about how long a temperature lasts. They fix faults that 3.13.2 has today and do not depend on the hardware result. They ship with 4.0, not as a 3.x patch ([decision 4](../decisions.md)).

## Questions for the owner

"Today" in questions 2 and 4 was run offline against the real handlers with a stub client. In questions 1 and 3 it is read from the code. Nothing here was tried on a thermostat.

### 1. Should a permanent hold survive Frost Protection and Vacation?

Today, turning Frost Protection off puts every room on its schedule, including rooms that were Off or held.

| Option | After Frost Protection is turned off |
|---|---|
| 1a | As today. Every hold is lost, and the README says so |
| **1b (pick)** | Held rooms return to their hold. All other rooms go to their schedule, as today |
| 1c | Every room returns to what it was before, including Off. This also changes what happens to rooms that were Off, and the plugin has to remember them itself |

**Why 1b:** a hold described as lasting "until Auto or Off" should not end because of a third switch. 1c is a wider change than the hold needs.

**Vacation, what the code tells us:** turning it off sends `cancelHoliday` with only the location. The plugin names no room and sends nothing else, so Warmup alone decides what each room returns to.
**What it cannot tell us:** whether a held room comes back held. The schema says only "Cancel holiday on location and all devices". A holiday can also end in the Warmup app or by its end date, without the plugin.
The pick is to apply the same answer to both switches, once the check below shows what Warmup does.

### 2. A room is Off and a temperature arrives on its own. What happens?

Today the room heats for `duration` minutes. The same happens in a room under Frost Protection or Vacation, which HomeKit also shows as Off.

| Option | Result |
|---|---|
| 2a | The room is held at that temperature until someone changes it |
| **2b (pick)** | The room stays Off. The temperature is remembered and used when Heat is next chosen |
| 2c | The room heats for `duration` minutes, as today, even in permanent mode |

**Why 2b:** if Off and a temperature reach the plugin as two separate requests, it cannot tell them from two separate wishes. Under 2a, a scene meant to switch heating off could then leave it on for good. Under 2b the order and the gap stop mattering.
**Cost of 2b:** an automation that only sets a temperature no longer heats a room that is Off; it must also set Heat. The number on the tile may also jump back, because Warmup still reports the old one.

### 3. What does Heat do before a temperature was ever chosen?

Today Heat resumes the schedule, so the tile returns to Auto.

| Option | Result |
|---|---|
| **3a (pick)** | Hold the manual temperature Warmup already stores for the room (`fixedTemp`). If it is missing or out of range, resume the schedule and log why |
| 3b | Hold a set value, for example 21 °C |
| 3c | Resume the schedule, as today |

**Why 3a:** it is the room's own value, not one we invent. Home Assistant's integration does the same: its Heat asks for fixed mode without naming a temperature. The probe prints the stored value for every room, so the owner can see the numbers before choosing.

### 4. Auto and a temperature arrive together. Which one counts?

The agreed design covers Off with a temperature and Heat with a temperature, but not this pair. Today the schedule is resumed and the temperature is then applied over it for `duration` minutes.

| Option | Result in permanent mode |
|---|---|
| **4a (pick)** | Auto counts and the temperature is ignored |
| 4b | The temperature is held and the tile shows Heat |

**Why 4a:** a hold ends with Auto, so a request that says Auto should not start one. Under 4b, a scene that sends both could never return a room to its schedule.

## How decision 1 is read

For the overseer to confirm or correct; each is a consequence of the decision, not a new choice.

- **`timed` is 3.x unchanged**, including Heat resuming the schedule, and a temperature change in a `fixed` room becoming a timed one. The one exception is row B: Off wins in both modes.
- **Heat in a room already held** sends nothing, as today.
- **Heat in a room on a timed override**, for example a boost started in the Warmup app, holds the override's temperature. Someone chose it, and it is what the tile shows.
- **An unknown `holdMode` value** is treated as `permanent`, with a warning in the log.

## Row C, planned

One decision, made in one place from three inputs: the mode asked for, the temperature asked for, and what the room is doing. It is a pure function beside `src/lib/state.js`, so the whole table can be tested without HomeKit. The table with the picks filled in, permanent mode:

| Asked for | Room on schedule or override | Room held | Room Off, frost or vacation |
|---|---|---|---|
| Temperature | Hold it | Hold it | Stay Off, remember it (2b) |
| Heat | Hold the last chosen temperature | Nothing | Hold the last chosen temperature |
| Heat and temperature | Hold it | Hold it | Hold it |
| Auto, with or without a temperature | Schedule (4a) | Schedule | Schedule |
| Off, with or without a temperature | Off | Off | Off |

"Last chosen" is the newest of: a temperature set in HomeKit, the temperature of a running override, and Warmup's stored `fixedTemp`. The probe should show whether a hold updates `fixedTemp`. If it does, the last choice survives a restart without the plugin storing it, except for a temperature remembered under 2b.

Each row of the table is at most one write. Points the brief will settle:

- **Room state.** The last poll can be up to `refresh` seconds old, so the function must use the last mode the plugin successfully sent when that is newer.
- **Countdown.** `RemainingDuration` comes straight from `overrideDur`. It must read 0 for a held room, whatever Warmup reports there.
- **Same change:** `config.schema.json`, README and CLAUDE.md, because the setting and its description ship together.

**An upgrading install:**

- With no `holdMode` in its config, it holds permanently from the first start of 4.0. `duration` then has no effect unless `holdMode` is `timed`.
- An override already running finishes on its own timer.
- Accessory UUIDs, services and names do not change.
- The log states the hold mode once at each start.
- Going back to 3.x does not release held rooms. They stay held until Auto is chosen. The CHANGELOG has to say so.

## What the hardware probe decides

| Probe line | Decides |
|---|---|
| Permanent hold: WORKS | Row C goes ahead on `deviceFixed` |
| Permanent hold: REJECTED or NOT APPLIED | Row C stops. The known alternative is the older REST call Home Assistant uses, which needs its own design read |
| `overrideMinutes` in the "after" line | Whether row C must zero the countdown itself |
| `fixedTemp`, all rooms | Question 3, and whether "last chosen" needs storing |
| Setback and schedule | The likely source of the 5 °C, and the later "until next heating period" option |
| Lock query as shipped: REJECTED | Row E is a live fault, not tidying |

**Suggestion before it is run:** the probe does not say how long Warmup took to show a change. Printing the seconds in its "after" line would tell row A whether its delay is long enough. That is a change of a few lines to a script that writes, so it needs a reader. If the probe has already been run, skip it: row G covers the same point.

## Frost and vacation check

Needed only if the answer to question 1 is 1b or 1c, and only after the probe reports that a hold works. Only the owner can run it: it changes the whole house, and rooms that are Off come back on their schedule at step 4.

Run `node tools/probe-hold.js` (read-only) at each step marked **read**, and keep the output.

1. In the Warmup app, set one room to a manual temperature. **Read.**
2. Turn that room Off in Home. **Read.** Set the manual temperature again.
3. Turn Frost Protection on in Home. **Read.**
4. Turn it off. **Read.** Set the manual temperature again.
5. Turn Vacation Mode on. **Read.**
6. Turn it off. **Read.** Put the rooms back as wanted.

What it shows: whether `roomMode` stays `fixed` and `fixedTemp` keeps its value underneath Off, frost and vacation. If both do, the plugin can restore holds from what Warmup reports, and rows C and D need no memory of their own.

## Not in this package

"Until next heating period" and display brightness. The first is recorded as later work, the second as an open question; neither is needed for the hold.

---

# Lead's brief of row A

**Refresh after a write.** After the plugin changes a room, the tile shows what Warmup reports within a few seconds, and a reading requested before the change is never shown over it.

## Why

Two faults, both in 3.13.2:

1. Nothing reads Warmup back after a write, so a tile can show the old state for up to `refresh` seconds.
2. A poll that starts before a write and finishes after it puts the old state back. Reproduced: a room is on its schedule, a poll starts, Off is tapped and accepted, the poll returns, and the tile shows Auto while the room is Off.

Rests on point 4 of the agreed design (refresh after the write). It changes what is read and shown, never what is sent.

## Files

`src/index.js`, `test/integration/platform-state.test.js`, and a CHANGELOG line under an unreleased heading. No change to `src/lib/`, the queries, the config or any service.

## Held to

1. **When.** Once a room's write settles, the plugin reads Warmup after a short delay. Start with 2 s, as a named constant. It reads after a failed write too: a request that timed out may still have landed.
2. **One read per burst.** `getStatus` returns every room, so a scene that changes six rooms causes one read, after the last write.
3. **One reading path.** The poll tick and the refresh run the same code, including room discovery, the switch states and the error log line. Do not make a second copy.
4. **Never two at once.** If a poll is running when the refresh is due, run the refresh once when that poll ends. An interval tick that finds a read running is still skipped.
5. **No stale readings.** For each room, ignore a reading whose request started before that room's latest write settled, and any reading while a write for that room is waiting or running. A temperature inside its 300 ms wait counts as waiting. Ignoring means neither the tile nor `accessory.context.room` changes. Other rooms in the same reading update normally.
6. **HomeKit is answered by the write, not the refresh.** HAP-NodeJS gives up on a handler after 9 s in total.
7. **Shutdown** cancels a waiting refresh, and a read that ends after shutdown pushes nothing.

The location switches write outside the per-room queue. Leave them as they are; row D covers them.

## Guards already in the code

Checked against the points above; none has to change.

- `wire-format.test.js`, "write cache behaviour": a write must not alter the client's room cache. So do not patch `client.room`. `accessory.context.room` is the same object, so do not mutate that either.
- `platform-state.test.js`, "a slow poll does not get a second one stacked" and "a failed poll clears the in-flight flag": both count `getStatus` calls, and the second reads `_pollInFlight` by name. Keep the name and its meaning.
- "an unchanged room set does not re-attach or rewrite the accessory cache" applies to the refresh as well.

## Tests

Shown failing against the current code first:

1. After an accepted mode change, `getStatus` is called once with no interval tick, and the tile takes the returned state.
2. Writes to two rooms close together cause one `getStatus`.
3. The stale poll above: the tile does not return to Auto, `context.room` is not replaced, and the refresh then corrects both.
4. A refresh that falls due during a poll runs once, after it, and the two never overlap.
5. A rejected write is followed by a refresh.

Passing from the start, or only meaningful once the refresh exists. Say so in the report:

6. In the stale-poll case, a second room in the same reading still updates.
7. The handler's promise settles before the refresh runs.
8. After `shutdown()`, no refresh runs.

Tests 2 and 6 need a second room; the stub client returns one, so extend the stub inside the test, not the shared default.

## Upgrade

No setting and no action. Two side effects to put in the CHANGELOG line: one extra request to Warmup after a change, and one extra Eve history point.
On models that ignore child lock, the lock tile now corrects itself within seconds instead of at the next poll.

## Stop and report

- If a guard named above has to change.
- If point 5 cannot be met without changing the order in which writes are sent.

## Evidence owed

- The five tests failing before and passing after, and the gate.
- **On a real host, at row G:** change a mode and a temperature, and watch the tile for ten seconds. If it flips back and then corrects itself, Warmup reports a change later than 2 s and the constant is too short.

---

# Lead's brief of row B

**Off wins.** When Off and a temperature arrive together, only Off is sent.

## Why

A temperature waits 300 ms before it is sent; a mode goes out at once. So Off with 21° is sent as `deviceOff`, then `deviceOverride 21`, whichever arrived first, and the room heats. Reproduced in both orders. Rests on "Off beats a temperature sent with it" in the agreed design.

HAP-NodeJS starts the handlers of one request in a single loop, so a pair from one request arrives well inside the 300 ms.

## Files

`src/index.js`, `test/integration/platform-state.test.js`, a CHANGELOG line, and the Off row of the README's mode table. No change to `src/lib/` or the config.

## Held to

1. **Off is still sent at once.** It does not wait to see whether a temperature follows.
2. **A temperature already waiting** for that room when Off arrives is dropped.
3. **A temperature that arrives within 300 ms after Off** (`SLIDER_DEBOUNCE_MS`) is dropped.
4. **A dropped temperature gets Off's result.** Every caller waiting on it resolves when Off succeeds and rejects with the same HAP status when Off fails. It is never sent afterwards, even if Off failed.
5. **A later Heat or Auto ends the 300 ms.** Off, then Heat with 22° in quick succession, still sends the 22°.
6. **Per room.** Off in one room drops nothing in another.
7. **Everything else goes out exactly as in 3.13.2,** including Heat or Auto with a temperature. Row C changes those.

A drop is logged at debug level.

## Not covered, on purpose

A temperature that arrives more than 300 ms after Off still turns the room on. That is question 2 and is not decided. Do not extend the window to cover it, and do not add a test that fixes today's behaviour in place. Name it in the report as still open.

## Guards already in the code

Checked; none has to change.

- "target temperature debounce resolves every caller and sends only the latest value"
- "writes for one accessory are serialized, so the last one wins"
- "two platform instances keep write operations on their own Warmup clients", which sends Off in one and Auto in the other

`shutdown()` rejects waiting temperatures. That stays, and state added for point 3 is cleared there too.

## Tests

Shown failing against the current code first:

1. Off then 21° in the same tick: `setRoomOff` once, `setTargetTemperature` never.
2. 21° then Off in the same tick: the same.
3. `setRoomOff` rejects: both callers reject, and no temperature is sent.

Guards, expected to pass before and after:

4. Off, then Heat with 22° inside 300 ms: the 22° is sent.
5. Off in room one with 21° in room two: both are sent.

Wait past 300 ms before asserting that a temperature was not sent; otherwise tests 1 to 3 pass against the current code.

## Upgrade

No setting and no action, in either hold mode. A scene that sends Off with a temperature now turns the room off. Before, it turned the room off and then heated it for `duration` minutes. The CHANGELOG line says that plainly, because someone may have an automation that relied on it.

## Stop and report

- If a guard named above has to change.
- If row A is not in the branch yet: both change the same handlers.

## Evidence owed

- The three tests failing before and passing after, and the gate.
- **On a real host, at row G:** a Home scene that sets a room to Off, saved while the room shows a temperature. Record what the plugin received, from the debug log, and that the room stays off for a full `refresh` after it. This also answers what Apple Home sends, which the research could not establish.
