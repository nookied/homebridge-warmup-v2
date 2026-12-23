# Package: 4.0 permanent hold

Queue row 2. Rests on [decision 1](../decisions.md), the [agreed design](../../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet) and the [research](../../docs/research/permanent-hold.md). Read at `39b3a65`.

- [Lead's plan](#leads-plan): rows, the owner's answers, what the hardware probe decides
- [Lead's brief of row A](#leads-brief-of-row-a): refresh after a write
- [Lead's brief of row B](#leads-brief-of-row-b): Off wins
- [Lead's sorting of the re-read of row B](#leads-sorting-of-the-re-read-of-row-b), and [the correction's brief](#leads-brief-of-row-bs-correction): one record of unsent temperatures
- [Lead's sorting of queue row 16](#leads-sorting-of-queue-row-16): changes still sent when Homebridge stops, with the owner's choice and [a brief](#leads-brief-of-queue-row-16)
- [Lead's brief of queue row 13](#leads-brief-of-queue-row-13): a beta channel in the release workflow
- [Lead's brief of queue row 17](#leads-brief-of-queue-row-17): publishing in a job of its own, and pinned actions, [the sorting of the fresh read](#leads-sorting-of-the-read-of-queue-row-17), [my read](#leads-read-of-queue-row-17) and [the correction's brief](#leads-brief-of-queue-row-17s-correction)
- [Lead's brief of row A2](#leads-brief-of-row-a2): readings taken just after a write
- [Lead's brief of row C](#leads-brief-of-row-c): the permanent hold
- [Lead's read of row C](#leads-read-of-row-c) and [the sorting](#leads-sorting-of-the-read-of-row-c)
- [Lead's sorting of queue rows 26 and 27](#leads-sorting-of-queue-rows-26-and-27), [four questions for the owner](#questions-for-the-owner) and [the brief of the pass](#leads-brief-of-queue-rows-21-22-26-and-27) (row D)
- [Lead's read of the pass](#leads-read-of-the-pass), with the builder's seven points, [the sorting](#leads-sorting-of-the-read-of-the-pass) of the fresh session's read and [the correction's brief](#leads-brief-of-the-passs-correction), and [my read of it](#leads-read-of-the-passs-correction)
- [Lead's sorting](#leads-sorting-of-the-read-of-the-countdown-and-the-correction) of the read of the countdown and the correction, [the last correction's brief](#leads-brief-of-the-last-correction) and [my read of it](#leads-read-of-the-last-correction)
- [Lead's brief of queue row 30](#leads-brief-of-queue-row-30): the Vacation temperature, dropped from 4.0
- [Lead's brief of queue row 24](#leads-brief-of-queue-row-24): standby brightness, [my read](#leads-read-of-queue-row-24), [the sorting of the fresh read](#leads-sorting-of-the-read-of-queue-row-24) [the correction's brief](#leads-brief-of-queue-row-24s-correction) and [my read of it](#leads-read-of-queue-row-24s-correction)
- [Lead's brief of queue row 31](#leads-brief-of-queue-row-31): both brightness levels from the configuration, [the sorting of the fresh read](#leads-sorting-of-the-read-of-queue-row-31), [my read](#leads-read-of-queue-row-31) [the correction's brief](#leads-brief-of-queue-row-31s-correction) and [my read of it](#leads-read-of-queue-row-31s-correction)
- [Lead's brief of queue row 15](#leads-brief-of-queue-row-15): what the tile of an Off room shows, with [a question for the owner](#a-question-for-the-owner-on-row-15), [the sorting of the fresh read](#leads-sorting-of-the-read-of-queue-row-15), [my read](#leads-read-of-queue-row-15) and [the correction's brief](#leads-brief-of-queue-row-15s-correction)
- [Lead's brief of row F](#leads-brief-of-row-f): release text and QA checklist
- [Lead's read of the release](#leads-read-of-the-release): what blocks the tag, what is unproven, and [the texts to change](#texts-to-change-for-no-beta) for no beta
- [Lead's brief of queue row 18](#leads-brief-of-queue-row-18): child lock (row E)
- [Lead's sorting of queue row 19](#leads-sorting-of-queue-row-19), and [its brief](#leads-brief-of-queue-row-19): the countdown (row C2)
- [The CTO's read](#the-ctos-read) and [the overseer's check](#overseers-check-of-the-ctos-read), with the owner's answers

---

# Lead's plan

## Rows

| Row | Work | Kind | Waits for | Brief |
|---|---|---|---|---|
| A | Refresh the tile after a write, and never show a reading older than that write | Not small | — | Below |
| B | Off wins over a temperature sent with it | Hard to undo (list items 3, 4) | A | Below |
| A2 | A reading taken just after a write is not shown, and a second read-back follows. Found by the [write test](#write-test-2026-12-22) | Not small | — | [Below](#leads-brief-of-row-a2) |
| C | `holdMode`, the `deviceFixed` call, and the new meaning of temperature, Heat and Auto | Hard to undo (3, 4); hard (c: client, handlers and config change together) | A2, and the answer about the wall display | [Below](#leads-brief-of-row-c) |
| C2 | The countdown counts down (queue row 19) | Not small | D | [Below](#leads-brief-of-queue-row-19) |
| D | One pass: what a room is doing, what Heat holds, the Frost Protection and Vacation switches, a start that fails (queue rows 21, 22, 26, 27) | Hard; hard to undo (3, 4) | C, and four [answers](#questions-for-the-owner) for its second half | [Below](#leads-brief-of-queue-rows-21-22-26-and-27) |
| H | The Vacation temperature (queue row 30) | Hard to undo (3) | Dropped from 4.0 ([decision 30](../decisions.md)) | [Below](#leads-brief-of-queue-row-30) |
| I | Standby brightness as a light (queue row 24) | Hard to undo (2, 3, 4) | D | [Below](#leads-brief-of-queue-row-24) |
| J | Holds survive Frost Protection and Vacation (queue row 11) | Hard to undo (3, 4) | Dropped from 4.0 ([decision 30](../decisions.md)) | None |
| K | Brightness in use and in standby from the configuration (queue row 31) | Hard to undo (3, 4) | I | [Below](#leads-brief-of-queue-row-31) |
| E | Child lock: every command is refused today, because the query lacks its sub-selection (queue row 18) | Hard to undo (4) | The owner's choice of release | [Below](#leads-brief-of-queue-row-18) |
| F | Release text: CHANGELOG entry, README, QA checklist | Small | C2 and I | [Below](#leads-brief-of-row-f) |
| G | QA checklist on a real Homebridge host, then the lead's security read of the whole push, then a beta before the final release ([decision 9](../decisions.md)) | Gate | F, and the release workflow change (queue row 13) | — |

Status and order are in [the queue](../queue.md).

One writer at a time: A, B, A2, C, D, C2 and I all change `src/index.js`, so they run in that order. E touches only the client and texts and can go at any point.

A and B change nothing about how long a temperature lasts. They fix faults that 3.13.2 has today and do not depend on the hardware result. They ship with 4.0, not as a 3.x patch ([decision 4](../decisions.md)).

## The owner's answers

All four questions are settled. The options stay here because the reads below refer to them.

"Today" in questions 2 and 4 was run offline against the real handlers with a stub client. In questions 1 and 3 it is read from the code. Nothing here was tried on a thermostat.

### 1. Should a permanent hold survive Frost Protection and Vacation?

Today, turning Frost Protection off puts every room on its schedule, including rooms that were Off or held.

| Option | After Frost Protection is turned off |
|---|---|
| **1a (decided for 4.0)** | As today. Every hold is lost, and the README says so |
| 1b | Held rooms return to their hold. All other rooms go to their schedule, as today |
| 1c | Every room returns to what it was before, including Off. This also changes what happens to rooms that were Off, and the plugin has to remember them itself |

**Decided:** 1a in 4.0 ([decision 5](../decisions.md)). 1b is not in 4.0 ([decision 30](../decisions.md)). If it is taken up later, it needs the [frost and vacation check](#frost-and-vacation-check) first.

**Vacation, what the code tells us:** turning it off sends `cancelHoliday` with only the location. The plugin names no room and sends nothing else, so Warmup alone decides what each room returns to.
**What it cannot tell us:** whether a held room comes back held. The schema says only "Cancel holiday on location and all devices". A holiday can also end in the Warmup app or by its end date, without the plugin.
In 4.0 the plugin sends nothing after `cancelHoliday`, and the README says that Warmup decides what a held room returns to.

### 2. A room is Off and a temperature arrives on its own. What happens?

Today the room heats for `duration` minutes. The same happens in a room under Frost Protection or Vacation, which HomeKit also shows as Off.

| Option | Result |
|---|---|
| 2a | The room is held at that temperature until someone changes it |
| **2b (decided)** | The room stays Off. The temperature is remembered and used when Heat is next chosen |
| 2c | The room heats for `duration` minutes, as today, even in permanent mode |

**Decided:** 2b ([decision 6](../decisions.md)), and the same for a room under Frost Protection or Vacation ([decision 11](../decisions.md)).

**Why:** if Off and a temperature reach the plugin as two separate requests, it cannot tell them from two separate wishes. Under 2a, a scene meant to switch heating off could then leave it on for good. Under 2b neither the order nor the gap can make the room heat.
**Cost:** an automation that only sets a temperature no longer heats a room that is Off; it must also set Heat. The README has to say so. The number on the tile may also jump back, because Warmup still reports the old one.

### 3. What does Heat do before a temperature was ever chosen?

Today Heat resumes the schedule, so the tile returns to Auto.

| Option | Result |
|---|---|
| 3a | Hold the manual temperature Warmup already stores for the room (`fixedTemp`) |
| 3b | Hold a set value, for example 21 °C |
| 3c | Resume the schedule, as today |
| **3d (decided)** | Hold the room's Warmup comfort temperature (`comfortTemp`) |

**Decided:** 3d ([decision 10](../decisions.md)). A temperature someone chose comes first; [row C](#row-c-planned) has the order.

**Why not 3a:** the [read-only probe](#read-only-probe-2026-12-22) showed that `fixedTemp` is not a stored choice. It repeats the current target: 0 in the four Off rooms, and 19 °C in the room on its schedule, which is that room's setback. Heat would have held the setback, which decision 1 rules out.

**Corrected by the write test:** `fixedTemp` does keep the last hold. It still read the held 19 °C after the schedule took over at 16 °C, and after the room was Off again. The 19 °C in the room on its schedule may therefore be an old hold; nothing tells it apart from the setback. This does not reopen [decision 10](../decisions.md): the plugin keeps the last choice itself, and `fixedTemp` would only help in a room that was held before 4.0 was installed.

**If `comfortTemp` is missing or outside the room's range,** Heat resumes the schedule and logs why. All six rooms reported 20 °C, so this should be rare. Whether it can be empty is not known.

### 4. Auto and a temperature arrive together. Which one counts?

The agreed design covers Off with a temperature and Heat with a temperature, but not this pair. Today the schedule is resumed and the temperature is then applied over it for `duration` minutes.

| Option | Result in permanent mode |
|---|---|
| **4a (decided)** | Auto counts and the temperature is ignored |
| 4b | The temperature is held and the tile shows Heat |

**Decided:** 4a ([decision 7](../decisions.md)).

**Why:** a hold ends with Auto, so a request that says Auto should not start one. Under 4b, a scene that sends both could never return a room to its schedule.

This covers the two arriving together. If Apple Home sends them as separate requests, the temperature alone would start a hold. Row G has to record which it does.

## How decision 1 is read

Confirmed by the overseer. The third is also the owner's ([decision 8](../decisions.md)).

- **`timed` is 3.x unchanged**, including Heat resuming the schedule, and a temperature change in a `fixed` room becoming a timed one. The one exception is row B: Off wins in both modes. So the answers to questions 2, 3 and 4 describe permanent mode.
- **Heat in a room already held** sends nothing, as today.
- **Heat in a room on a timed override**, for example a boost started in the Warmup app, holds the override's temperature. Someone chose it, and it is what the tile shows.
- **`holdMode` is matched without regard to case or surrounding spaces,** so "Timed" means `timed` (F11). Any other unknown value is treated as `permanent`, with a warning in the log.

## Row C, planned

One decision, made in one place from three inputs: the mode asked for, the temperature asked for, and what the room is doing. It is a pure function beside `src/lib/state.js`, so the whole table can be tested without HomeKit. The table in permanent mode:

| Asked for | Room on schedule or override | Room held | Room Off, frost or vacation |
|---|---|---|---|
| Temperature | Hold it | Hold it | Stay Off, remember it (2b) |
| Heat | Hold the chosen temperature | Nothing | Hold the chosen temperature |
| Heat and temperature | Hold it | Hold it | Hold it |
| Auto, with or without a temperature | Schedule (4a) | Schedule | Schedule |
| Off, with or without a temperature | Off | Off | Off |

**The chosen temperature** is the first of these that exists:

1. A temperature in the same request.
2. The temperature of an override that is running now.
3. The last temperature chosen for the room, kept by the plugin.
4. Warmup's `comfortTemp`, if it is inside the room's range.
5. None: resume the schedule and log why.

**Why the running override comes before the kept temperature.** The CTO's option A has them the other way round. They only compete when an override is running and an older choice is on record, for example a boost to 24° in the Warmup app after 22° was set in HomeKit last week. [Decision 8](../decisions.md) says that Heat makes the override's temperature permanent, and 24° is what the tile shows. The CTO's order would hold 22°.

**An override counts only while `runMode` is `override`.** `overrideTemp` keeps its value afterwards: the probe found old ones in three Off rooms, one of them 5 °C.

**`fixedTemp` is not in the list;** question 3 says why.

### The kept temperature

Warmup keeps the last hold in `fixedTemp`, but not a temperature that is only remembered for an Off room (decision 6), so the plugin has to keep one itself. It is one value per room. The newest of these replaces it:

- a temperature from HomeKit that was sent as a hold;
- a temperature that arrived alone in a room that is Off, or under Frost Protection or Vacation;
- the temperature of a room that a reading shows as held, so that a hold set in the Warmup app counts too.

These do not replace it:

- a temperature dropped because Off or Auto came with it;
- an override's, unless Heat turns it into a hold;
- one equal to the room's minimum that arrives alone in an Off room. The tile of an Off room shows 5° only because the plugin raises Warmup's 0 to the minimum, so a scene can send that number back without anyone having chosen it.

It survives Auto, because decision 1 says Heat holds the last temperature chosen.

**Where it lives:** `accessory.context`, which Homebridge writes to disk itself at a clean shutdown (checked in Homebridge 2.6.0). It needs no save of its own. After a crash the saved value may be an older one, which Heat would then hold, or missing, in which case Heat falls through to the comfort temperature. This goes further than the CTO's "in memory only", which was written before the probe results: with memory alone, every restart would silently replace the last choice with 20 °C.

Each row of the table is at most one write. Points the [brief](#leads-brief-of-row-c) settles:

- **Room state.** The last poll can be up to `refresh` seconds old, so the function must use the last mode the plugin successfully sent when that is newer. This needs its own test (F8): in 3.13.2, Heat tapped soon after a temperature change still sees the old schedule, resumes it, and cancels the change.
- **Room id.** A missing room id turns a room's write into one for the whole house, because the id is optional in the schema and an undefined value is dropped from the request (F4). The new `deviceFixed` document declares `$rid: Int!`. The three existing documents stay as they are in this row.
- **Requests that send nothing.** A temperature that is only remembered causes no write, but the tile must still be corrected. It is decided at its turn in the room's queue, which triggers the refresh by itself.
- **`comfortTemp` is a new field in the room query.** That is a wire change: `Room.comfortTemp`, through `tenths()`, with `graphql.owned.json` and the unpaired fixture updated in the same change, and a live test before release. The probe's query with this field was accepted for all six rooms. If an account ever rejected it, every poll would fail, not only Heat.
- **Countdown.** A held room read 0 override minutes in the write test, so row C adds only a test. That the number does not count down is row C2.
- **Same change:** `config.schema.json`, README and CLAUDE.md, because the setting and its description ship together.

**An upgrading install:**

- With no `holdMode` in its config, it holds permanently from the first start of 4.0. `duration` then has no effect unless `holdMode` is `timed`.
- Heat no longer resumes the schedule. An automation that used it for that has to use Auto. In a room with no temperature on record, Heat holds the comfort temperature.
- An override already running finishes on its own timer.
- Accessory UUIDs, services and names do not change.
- The log states the hold mode once at each start.
- Going back to 3.x does not release held rooms. They stay held until Auto is chosen. The CHANGELOG has to say so.

### Owed at row G for row C

- Heat, Auto and a temperature alone, each on one room while Frost Protection is on, then while Vacation is on. What Warmup does with a room's write during a house-wide mode has never been observed. Turning Frost Protection off afterwards puts the whole house on its schedule.
- A scene with Auto and a temperature, to see whether they arrive together.
- A hold, a clean Homebridge restart, Off, then Heat: the hold's temperature returns.
- The live API tests, which cover the new field.
- **A hold set above the room's temperature:** the thermostat heats, and the hold is still there after more than `duration` minutes. The write test held 19 °C in a room at 21 °C, so no hold has been seen heating yet.
- What the wall thermostat shows during that hold.

## What the hardware probe decided

From the [write test](#write-test-2026-12-22), one room, one run.

| Question | Answer | What follows |
|---|---|---|
| Does `deviceFixed` stick? | Yes, in Warmup. The wall thermostat was reported not to show it | Row C goes ahead on `deviceFixed`. Its start waits for the answer about the display |
| Does a hold report override minutes? | No, 0 | Nothing to zero in row C |
| What do `runMode` and `overrideTemp` read during and after an override? | `override` and its temperature, then `schedule` and 0 | The order of the chosen temperature stands |
| Is row A's 2 s long enough? | For the mode, yes: a request sent 1.4 to 1.5 s after the write showed it, one sent at once did not. For the target temperature, no: after a release it took about 10 s more | Row A2 |
| Is the lock query accepted as shipped? | No | Row E is a live fault |
| Does `overrideDur` count down? | It still read 2 at 1:49 of a 2-minute override | Row C2 |

Brightness, active and standby, works and reaches the screen. It is not in this package.

## Frost and vacation check

For the later piece that restores holds (option 1b). 4.0 does not wait for it. Only the owner can run it: it changes the whole house, and rooms that are Off come back on their schedule at step 4.

Run `node tools/probe-hold.js` (read-only) at each step marked **read**, and keep the output.

1. In the Warmup app, set one room to a manual temperature. **Read.**
2. Turn that room Off in Home. **Read.** Set the manual temperature again.
3. Turn Frost Protection on in Home. **Read.**
4. Turn it off. **Read.** Set the manual temperature again.
5. Turn Vacation Mode on. **Read.**
6. Turn it off. **Read.** Put the rooms back as wanted.

What it shows: whether `roomMode` stays `fixed` and `fixedTemp` keeps its value underneath Off, frost and vacation. If both do, the plugin can restore holds from what Warmup reports, and needs no memory of its own.

**One more candidate:** the schema has a `turnOn` call for a single room, described only as "Turn room on". It may be Warmup's own way to leave Off or frost and return to what the room was (F3). If so, restoring a hold is one call per room. The probe cannot send it today, so testing it needs a reviewed addition to the script first.

## Not in this package

"Until next heating period" and display brightness. The first is recorded as later work, the second as an open question. Restoring holds after Frost Protection is later work too. None is needed for 4.0.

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
- **On a real host, at row G:** change a mode and a temperature, and watch the tile for ten seconds. If it flips back and then corrects itself, Warmup reports a change later than 2 s and the constant is too short. If the probe's write test has printed a time by then, compare the constant with it first.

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
7. **A dropped temperature leaves nothing behind.** Row A treats an entry in `_debouncers` as a write still to come and ignores the room's readings until it is gone. So a dropped temperature is removed at once, and one that arrives after Off adds no entry.
8. **Everything else goes out exactly as in 3.13.2,** including Heat or Auto with a temperature. Row C changes those.

A drop is logged at debug level.

## Not covered, on purpose

A temperature that arrives more than 300 ms after Off still turns the room on. [Decision 6](../decisions.md) changes that in permanent mode, and row C builds it. Do not extend the window to cover it, and do not add a test that fixes today's behaviour in place.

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
4. After either order, the refresh runs and the room takes its reading.

Guards, expected to pass before and after:

5. Off, then Heat with 22° inside 300 ms: the 22° is sent.
6. Off in room one with 21° in room two: both are sent.

Wait past 300 ms before asserting that a temperature was not sent; otherwise tests 1 to 3 pass against the current code. Test 4 may pass from the start; say so in the report if it does.

## Upgrade

No setting and no action, in either hold mode. A scene that sends Off with a temperature now turns the room off. Before, it turned the room off and then heated it for `duration` minutes. The CHANGELOG line says that plainly, because someone may have an automation that relied on it.

## Stop and report

- If a guard named above has to change.
- If row A is not in the branch yet: both change the same handlers.

## Evidence owed

- The three tests failing before and passing after, and the gate.
- **On a real host, at row G:** a Home scene that sets a room to Off, saved while the room shows a temperature. Record what the plugin received, from the debug log, and that the room stays off for a full `refresh` after it. This also answers what Apple Home sends, which the research could not establish.

---

# Lead's sorting of the re-read of row B

| Finding | Sorted as |
|---|---|
| [Re-read of `dc8bc42`](astra-read.md#re-read-of-dc8bc42): a temperature sent just after Off is on no list for a moment, so a later Off, `shutdown()` or newer temperature misses it | A fault. Correction row, briefed below |

**Reproduced** offline on the real handlers at `7dd6f94`, all three sequences: Off, 100 ms, then 22°, Auto and a last action in one tick.

| Last action | Sent after the Auto | Should be |
|---|---|---|
| Off | `deviceOff`, then `deviceOverride 22` | `deviceOff` |
| `shutdown()` | `deviceOverride 22` | Nothing |
| 23° | `deviceOverride 22` | `deviceOverride 23` |

With the last action one event-loop turn later, all three are already right.

**HomeKit cannot send this sequence.** The gap lasts until the next microtasks run, and the last action has to fall inside it:

- **In one request:** it needs the mode, or the temperature, twice. HAP-NodeJS refuses a request that names a characteristic twice, with a 422 and no handler called. Run on 2.4.0; read in 0.11.0, which Homebridge 1.6 uses.
- **In two requests:** microtasks run between them. Run on 2.4.0's own HTTP server with the plugin's handlers behind it: two requests in one packet, in two packets, and on two connections. All sent the right thing.
- **`shutdown()`** comes from a process signal, which is a turn of its own. This one is reasoned, not run.

**Mend it all the same.** Both of row B's faults have one cause: a temperature moves between places, and between two of them nothing can find it. Row C adds more decisions on top of this.

---

# Lead's brief of row B's correction

**One record of unsent temperatures.** From the moment HomeKit hands over a temperature until its cloud call starts, it is on one record that Off, `shutdown()` and a newer temperature all look at.

## Why one record

An unsent temperature can now be in three places: `_debouncers`, `_queuedTemperatures`, and a local variable inside `setTemperatureAfterOff`. Registering the third as well would close this gap and leave the design that produced two of them. `_debouncers` has only ever held this one characteristic, so nothing else needs it.

## Files

`src/index.js`, `test/integration/platform-state.test.js`, and the line of CLAUDE.md's "How it runs" that describes `_debouncers`. No CHANGELOG line: row B is unreleased and its line stays true.

## Held to

1. **One record, per room, from handler entry.** It replaces `_debouncers` and `_queuedTemperatures`. No temperature is held only by a closure or a local variable across a wait.
2. **An entry leaves in one of three ways, and its callers are answered once:**

   | How it leaves | Its callers get |
   |---|---|
   | Its cloud call starts | That call's result |
   | Off drops it | That Off's result, with the same HAP status if it fails |
   | `shutdown()` | A rejection, as today (`-70402`) |

3. **Check again after every wait.** Whatever resumes (the 300 ms timer, its turn in the write queue, the check of the Off window) acts only if the entry is still on the record and nothing else has moved it on.
4. **A newer temperature replaces one that is not queued yet,** and every caller shares the result. One already queued is still sent on its own, in order, as today.
5. **The Off window works as today.** A temperature inside it is decided once the other handlers of its request have started, so Auto or Heat listed second still saves it. A dropped one does not wait 300 ms to be answered.
6. **The newest Off answers.** Off is accepted, and 100 ms later one request brings 21° and another Off, which fails. Today the 21° reports success, from the first Off. It has to fail with the second. HomeKit can send this one; nothing wrong goes to Warmup.
7. **Readings.** `hasPendingWrite` counts what is on the record, so a dropped temperature stops blocking the room's readings.
8. **Nothing else changes** in what is sent, in what order or when.

The names and the shape of the record are the builder's choice.

## Tests

Shown failing against the current code first:

1. The three sequences in the table above, each with Auto and with Heat. Assert what is sent and what every caller gets. For Off, once accepted and once rejected. For `shutdown()`, also that no timer is left.
2. Point 6.

All existing tests stay green. One may change: "a temperature that arrives just after Off is dropped and leaves nothing waiting" reads `_debouncers` by name, in the same tick as the call, when the entry is now rightly on the record. Assert the effect instead: a reading requested after Off has settled still reaches the room's tile.

Wait past 300 ms before asserting that something was not sent.

## Not in this row

- What a temperature or a mode means in permanent mode (row C).
- Merging queued temperatures, or changing the 300 ms.

## Upgrade

Nothing. Row B is unreleased, and no sequence HomeKit can send goes out differently.

## Stop and report

- If any other existing test has to change.
- If point 8 cannot be met: name the sequence that changes.

## Evidence owed

- The new tests failing before and passing after, and the gate.
- A search showing that `_debouncers` and `_queuedTemperatures` are gone from `src/` and `test/`.
- The real Home scene check of [row B](#leads-brief-of-row-b) at row G, unchanged.

---

# Lead's sorting of queue row 16

**It needs the owner's choice before a brief is final.** The row holds two cases, and only the first can happen at home. Both were run offline on the real handlers at `b5651ac`.

| Case | Today | Can HomeKit cause it? |
|---|---|---|
| A change is waiting its turn behind a slow one when Homebridge stops | Off, Heat, Auto and child lock are still sent. A temperature is not | Yes |
| A change arrives after Homebridge has told the plugin to stop | It is sent, and can overtake one still running | No. Homebridge closes every HomeKit connection first, in 2.6.0 and in 1.6.0 (read) |

**How long it lasts:** Homebridge ends the process 5 s after the stop signal at the latest. A waiting change goes out only if the one before it finishes in that time.

## The owner's choice

You tap Off while an earlier change to that room is still on its way to Warmup, and Homebridge restarts at that moment. What happens to the Off?

| Option | Result |
|---|---|
| **1 (lead's pick)** | As today: Off is still sent if the earlier change finishes in time. The same goes for Heat, Auto and child lock. A waiting temperature is dropped |
| 2 | Nothing more is sent once Homebridge stops. The Off is lost and the room keeps heating |
| 3 | Everything waiting is sent, temperatures too |

**Why 1:** the change was asked for, and sending it late does no harm. Losing an Off does, and nobody would be told: the connection that would carry the error is already closed. Option 2 is tidier code for a worse result. Option 3 is new behaviour for a rare moment.

**What follows:**

- **Option 1:** no code. Close the row.
- **Option 2:** the brief below.
- **Option 3:** back to the lead for a brief. Sending a temperature at the moment of stopping has to respect Off and the 300 ms wait.

**Chosen: option 1** ([decision 15](../decisions.md)). The row is closed and the brief below is not used.

---

# Lead's brief of queue row 16

**Only if the owner picks option 2.** After `shutdown()`, no change starts a call to Warmup.

**Files:** `src/index.js`, `test/integration/platform-state.test.js`, a CHANGELOG line.

## Held to

1. **A waiting change is checked when its turn comes.** If the plugin has stopped, the client is not called and the caller is rejected with `-70402`, as a waiting temperature is today.
2. **A change that arrives after the stop is refused at once,** with the same status, for all five handlers: mode, temperature, child lock, Vacation and Frost Protection. It leaves no timer behind.
3. **A call already running is left to finish.**
4. **The log says what was dropped:** one warning with the room and the change. It is not reported as a failed request.
5. **Before shutdown, nothing changes.** `startPolling()` calls `shutdown()` and then clears `_stopped`, so a running plugin must never refuse a change.

## Tests

Shown failing first: Off, Heat, Auto and child lock waiting behind a held call when `shutdown()` runs; and each of the five handlers called after `shutdown()`. Assert what is sent, what the caller gets, and that no timer is left. The temperature waiting behind a call is covered already.

One existing test has to change: "after shutdown no refresh runs, waiting or newly asked for" sends an Off after `shutdown()` and expects it to succeed. Start that Off before `shutdown()` and let it finish after; what the test proves stays the same. If any other test has to change, stop and report.

## Read by

A fresh Claude session that did not build it, not Fable ([decision 13](../decisions.md)). It is on the hard-to-undo list (item 4), so a security read follows: the lead's, or that fresh session's if Opus builds.

---

# Lead's brief of queue row 13

**A beta goes out as a beta.** A version with a hyphen is published to npm's `beta` channel and marked as a prerelease on GitHub. It can never become `latest`.

## Waits for the owner

**Answered:** `beta`, and the workflow change is approved ([decision 16](../decisions.md)).

[Decision 9](../decisions.md) kept two things for the owner's word: the change to the workflow, and the channel's name.

| Name | What users of the Homebridge UI get |
|---|---|
| **`beta` (lead's pick)** | Someone on a beta is offered the next one, and the final release when it is out. The UI can also offer betas to someone who asks for them |
| `test` | Offered the next one in the same way, but only once they have installed one by hand |
| `next` | The UI does not know this name and offers no next beta |

Read in `homebridge-config-ui-x` 5.31.0. The rest of this brief says `beta`; another name replaces that word throughout, in the version number too, because the UI compares the two.

## What happens today

Checked with `npm publish --dry-run` on npm 11.21.3, which publishes nothing.

| Version | Command | Result |
|---|---|---|
| `4.0.0-beta.0` | as in the workflow now, no `--tag` | npm refuses: a prerelease needs a tag |
| `4.0.0-beta.0` | `--tag beta` | Channel `beta` |
| `4.0.0-beta.0` | `--tag latest` | Channel `latest`: every user would be offered it |
| `4.0.0` | no `--tag` | Channel `latest` |
| `3.9.2`, older than the current `latest` | no `--tag` | npm refuses |
| `3.9.2` | `--tag latest` | Channel `latest`: users would be offered an older version |

So a beta tag pushed today fails and publishes nothing. **An explicit `--tag latest` switches off both of npm's own guards.** That decides the design.

## Files

`.github/workflows/release.yml` and CLAUDE.md (the release steps, and the workflow's line under "CI / secrets"). Nothing under `src/`, no version change, no tag.

## Held to

1. **A stable version is published by exactly the command used now,** `npm publish --access public`. Never add `--tag latest`, and say why in a comment beside it.
2. **A version with a hyphen** gets the same command with `--tag beta`.
3. **The GitHub release** is a prerelease in the second case and not in the first. `prerelease: false` is fixed in the file today. GitHub never shows a prerelease as "Latest".
4. **One test decides both:** whether `github.ref_name` contains a hyphen. The step that compares the tag with `package.json` already runs first, and it stays first.
5. **Only fixed text reaches the shell.** The tag name is not pasted into a `run:` line. `contains(github.ref_name, '-')` choosing between two fixed strings meets this.
6. **Everything else in the file stays as it is:** its name, the trigger, the permissions, the missing `registry-url`, the npm version check, the removal of old tokens and the missing `--provenance`. The setup on npmjs.com does not change, because npm matches the file name.

## The release steps in CLAUDE.md

Add how a beta is made, next to the present steps:

| Step | Command | Version |
|---|---|---|
| First beta of 4.0 | `npm version premajor --preid beta` | `4.0.0-beta.0` |
| Each later one | `npm version prerelease --preid beta` | `4.0.0-beta.1` |
| The final release | `npm version major` | `4.0.0` |

And these four facts:

- `prerelease` run on 3.13.2 gives `3.13.3-beta.0`, not a 4.0 beta.
- The tag has to be on a commit that contains this workflow change.
- A published version cannot be replaced. A bad beta is followed by the next beta.
- After each beta, `npm view homebridge-warmup4ie-v2 dist-tags` must show `latest` unchanged. Testers install `homebridge-warmup4ie-v2@beta`.

Every tag push still needs the owner's word for that one.

## Not in this row

- Making the first beta, its CHANGELOG entry and the README's words about it (rows F and G).
- The firmware shown for the Vacation and Frost Protection switches. It is the plugin's version, so in a beta it reads `4.0.0-beta.0`, and a room without device firmware shows the same. HAP-NodeJS passes it on unchanged, and Homebridge does the same with its own version. Row G's host check looks at those tiles once.

## Upgrade

Nothing changes for anyone on a stable version.

## Stop and report

- If point 1 cannot be kept.
- If the change needs a new action, a new permission or a secret.

## Evidence owed

- The two resulting publish commands, each run with `--dry-run` in a scratch copy: `4.0.0-beta.0` goes to `beta`, `4.0.0` to `latest`. Never without `--dry-run`.
- The gate, and the diff of `release.yml` showing nothing else moved.
- **Only the first beta tag proves the workflow itself.** After it: the `beta` channel holds the beta, `latest` is unchanged, and the GitHub release says "Pre-release".

## Read by

A fresh Claude session that did not build it, not Fable ([decision 13](../decisions.md)). It is on the hard-to-undo list (items 1 and 6), so the lead's security read follows, or that fresh session's if Opus builds. The owner accepts it.

---

# Lead's brief of queue row 17

**Only the step that publishes may publish.** Tests and development tools run in a job without that right, and every GitHub action is pinned to an exact version. With it goes the publish-job half of queue row 29. Hard to undo (item 6). Rests on decision 33. Before the first beta tag.

## Today

One job does everything, with the right to publish to npm and to write to the repository from its first step. `npm ci`, ESLint and Jest bring in more than 200 packages by other people, and any of them could use that right. The three actions are named by tags their owners can move.

## Files

`.github/workflows/release.yml`, `.github/workflows/ci.yml`, a new `test/unit/workflows.test.js`, CLAUDE.md. Nothing under `src/`, no version change, no tag.

## Three jobs in `release.yml`

| Job | Rights | Runs |
|---|---|---|
| `test` | `contents: read` | checkout, setup-node, `npm ci`, lint, test, smoke, as now |
| `publish`, needs `test` | `contents: read`, `id-token: write` | checkout, setup-node, the tag check, the npm version check, the removal of old tokens, `npm publish` |
| `release`, needs `publish` | `contents: write` | checkout, the GitHub Release step |

The third job is my addition: the release action is by a third party, and in a job of its own it cannot publish to npm either. It also lets a failed GitHub release be run again without publishing twice.

## Held to

1. **The `publish` job installs nothing and runs nothing of ours but `npm publish`.** No `npm ci`, no npm script, no cache, and no files handed over from the `test` job. The package has no build step, so a plain checkout is all it needs: packed from a fresh clone without `node_modules` it has the same 18 files and the same checksum as from an installed folder.
2. **`npm publish` gets `--ignore-scripts`,** so a script added to `package.json` later does not run there. The rest of the command stays as it is: `--access public`, and `--tag beta` for a version with a hyphen by the same fixed expression. Never `--tag latest`.
3. **Rights are named per job,** and the file starts with `permissions: {}`, so a job added later has none. `id-token: write` appears once.
4. **Pins** are full commit ids, with the version in a comment:

| Action | Commit | Version | Why this one |
|---|---|---|---|
| `actions/checkout` | `3d3c42e5aac5ba805825da76410c181273ba90b1` | v7.0.1 | The CI run of 2026-12-23 used it |
| `actions/setup-node` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | v7.2.0 | The CI run of 2026-12-23 used it |
| `softprops/action-gh-release` | `efb35369e0ad2afab669f228072c1b0d510eae64` | v3.0.3 | The newest when 3.13.2 was released, and out for four months. v3.1.0 is four days old and changes how releases are made |

   The builder looks each one up again with `git ls-remote`. For `action-gh-release` the tag has an id of its own: the pin is the commit, the line ending in `^{}`.
5. **`ci.yml` is pinned too,** to the same two commits, so every push tries what a release will use. It also gets `permissions: contents: read`. That is the repository's default today, and it then no longer depends on a setting.
6. **checkout gets `persist-credentials: false`** in both files. No step uses git after it.
7. **`setup-node` in the `publish` job** has `node-version: lts/*` and `package-manager-cache: false`, no `cache` and no `registry-url`. The comment that explains the missing `registry-url` moves with it.
8. **Unchanged:** the file's name, the trigger, no `environment`, no `--provenance`, no secret, and the GitHub Release step with its prerelease test. npmjs.com needs no change: it matches the repository and the file name, not the job.

## Test

`test/unit/workflows.test.js` reads both files as text, as nothing else would notice a slip before a tag is pushed. Shown to fail on the old files:

- every `uses:` names a 40-character commit;
- `id-token: write` appears once, in the `publish` job;
- that job has no `npm ci`, `npm test`, `npm run` or `cache: npm`, and `npm publish` has `--ignore-scripts`;
- neither file sets `registry-url` or an `environment`, and no command has `--tag latest`. Comments that name them do not count.

No new dependency.

## CLAUDE.md

- The release steps and "CI / secrets": the three jobs, and which one may publish.
- How to move a pin: look up the commit of the new version, change it in both files, and let CI run on a branch before a tag. Nothing does this automatically.
- What to do when a job fails. *This brief first said that nothing is published when publishing fails. That is wrong, see [the correction](#leads-brief-of-queue-row-17s-correction).*

## The owner's step in GitHub

Not the builder's. Best done before the first beta tag; it does not block the build.

1. Repository **Settings → Rules → Rulesets → New ruleset → New tag ruleset**.
2. Name `Release tags`, enforcement **Active**.
3. Bypass list: add **Repository admin**, **Always allow**.
4. Target tags: include by pattern `v*`.
5. Rules: **Restrict creations**, **Restrict updates**, **Restrict deletions**. Nothing else. Create.

**What it does:** only an admin can make, move or delete a release tag. A tag matters more than the jobs above, as it runs the workflow file of its own commit. **What it does not do:** the owner is the only collaborator today, and anything that uses the owner's login on this machine passes it. The rule that every tag push needs the owner's word stays.

## Stop and report

- If publishing would need a secret, a new action, a right not in the table or a change on npmjs.com.
- If a commit id does not match its version.

## Evidence owed

- The new test failing on the old files, and the gate.
- In a scratch clone without `node_modules`, with the version set to `4.0.0-beta.0` and then `4.0.0`: the exact publish command with `--dry-run` goes to `beta` and to `latest`, with the same files as today. Never without `--dry-run`.
- After the push: CI green with the pins, and no failed run that names `release.yml`. GitHub reports a workflow file it cannot read.
- **Only the first beta tag proves the jobs.** After it: npm shows the beta with provenance, `latest` is unchanged, and the GitHub release says "Pre-release".

## Read by

A fresh Claude session reads the diff. Then my security read of both workflow files.

## Not in this row

The rest of queue row 29, and automatic updates of the pins.

# Lead's sorting of the read of queue row 17

A fresh session read `be7f9f2` and accepted it, with findings:

| Found | Goes to |
|---|---|
| 1. A red `publish` job can still have published: npm sends again after a server or network error, and is refused if the first one was stored | Correction, point 1. A fault of my brief |
| 2. "Re-run all jobs" runs `publish` again, which fails on a version that is out and skips `release`. A failure that is not the code's needs only a re-run. An old beta run again after a newer one would move `beta` back | Correction, point 1 |
| 3. GitHub sends no alert for an action pinned to a commit | Correction, point 2 |
| 4. 13 of 30 broken variants pass the test, `needs: test` removed from `publish` among them | Correction, point 3 |
| 5. The comment in `ci.yml` says that every push tries what a release will use, which is not true of the release action | Correction, point 2 |
| 5. "Shown to fail on the old files" holds for 4 of 7 cases | Not a fault of the build. The old files had no `registry-url` or `environment` to find |
| The release text is cut at the end, not refused, with this pin | The overseer's queue row 33 |

# Lead's read of queue row 17

Security read of `release.yml` and `ci.yml` in `be7f9f2`, built by Sonnet: **accepted, with the [correction](#leads-brief-of-queue-row-17s-correction) before the first beta tag.** The workflow files need one comment changed. The rest is the test and CLAUDE.md.

| Question | Found |
|---|---|
| Can anything but the publish step publish to npm? | No. `id-token: write` is in one job, which checks out, sets up Node and runs four fixed steps. No package is installed there, no cache restored, and npm runs no script of ours |
| Can tests or development tools write to the repository? | No. Their token only reads, in both files, and checkout does not keep it |
| Can the release action publish? | No. It has its own job without the publishing right. It can write to the repository, which making a release needs |
| Can the tag's name reach a shell? | No. It is read as a variable, or picks one of two fixed texts |
| Did anything needed for trusted publishing move? | No. Same file name and trigger, no `environment`, no `registry-url` |

**What I ran,** offline except for looking up tags: all three pins are the commits of the versions named beside them; the publish command as a dry run sends `4.0.0-beta.0` to `beta` and `4.0.0` to `latest`, 18 files each, from a clone without `node_modules`; 890 passed, 5 skipped, lint and smoke green.

**What this does not cover:** a tag runs the workflow file of its own commit, so whoever can push a `v*` tag can publish. That is the owner's step in the brief, and it is not set up yet.

**Not verified:** the jobs themselves. Only the first beta tag proves them.

# Lead's brief of queue row 17's correction

Small. CLAUDE.md, a comment in `.github/workflows/ci.yml`, `test/unit/workflows.test.js`. **`release.yml` does not change.**

1. **CLAUDE.md, what to do when a release run goes red.** It replaces the two lines under step 7:

| Red | Do |
|---|---|
| `test` | Nothing was published. If the code is at fault, fix it on a new commit and tag the next version. If not, "Re-run failed jobs" |
| `publish` | Look first, after a minute: `npm view homebridge-warmup4ie-v2 versions dist-tags`. A red job can still have published |
| ... the version is there | It is out. Do not run it again. Make the GitHub release by hand for that tag, as a prerelease for a beta |
| ... it is not there | As for `test` |
| `release` | "Re-run failed jobs". The version is on npm |

   Below it: never "Re-run all jobs", because `publish` then fails on a version that is out, and `release` is skipped. Never run an older version again once a newer one is out, because it would move `beta` back.
2. **Texts.** The comment in `ci.yml` says that a push tries the two actions both files share, and that the release action is tried only by a tag. CLAUDE.md says that GitHub sends no alert for an action pinned to a commit, so the three are looked up by hand before a stable release: is there a security fix newer than the pin?
3. **The test compares whole jobs instead of looking for single slips.** With comments removed and commit ids replaced by a placeholder:
   - the `publish` and `release` jobs are exactly the text in the test;
   - the file has exactly the jobs `test`, `publish` and `release`, and starts with `permissions: {}`;
   - the rights of `test`, and of `ci.yml`, are exactly `contents: read`.

   A change to `release.yml` then has to be made in the test too, on purpose. A comment there says so. The checks of the pins, of `registry-url`, `environment` and `--tag latest` stay for both files. Those the comparison makes needless go.

**Tests.** Shown to fail for each of the reader's 13 variants, and for an added job that can write. Tried on a scratch copy: a test like this fails for 14 broken variants, all of which pass today, and passes on the file as it is.

**Read by** the session that read row 17: the diff only. I do not read it again unless `release.yml` changes.

---

---

# Lead's brief of row A2

**Readings just after a write.** Warmup goes on reporting the old state for about a second after it accepts a change, and an old target temperature for about ten. The tile must not show the first, and must correct the second soon.

## Why

Row A ignores a reading requested before a write settled. The [write test](#write-test-2026-12-22) shows that this is not enough:

1. A reading requested right after a hold or an override was accepted still showed the old state; one requested 1.4 to 1.5 s after it did not. Run offline at `e603a5d` with that delay: a room on its schedule, Off accepted, a poll 0.2 s later. The tile goes back to Auto until the refresh at 2 s.
2. After a release, the mode was right within 0.4 s but the target took about 10 s more. The refresh at 2 s therefore shows Auto with the held temperature, and nothing corrects it before the next poll, which can be ten minutes away. In 4.0 this follows every Auto.

Row C also decides from these readings, so this row comes first.

## Files

`src/index.js`, `test/integration/platform-state.test.js`, the unreleased CHANGELOG entry of row A, and the README and CLAUDE.md lines that say "about 2 seconds". Nothing under `src/lib/`.

## Held to

1. **A reading of a room is stale if it was requested less than 1.5 s after the room's latest write settled,** successful or not. A named constant, shorter than `REFRESH_AFTER_WRITE_MS` so that the refresh itself always counts.
2. **A second read-back 15 s after the last write,** a named constant too. A new write restarts both waits. It uses the same path, the same coalescing and the same rules as the first.
3. **Use a clock that cannot jump,** `performance.now()`, not `Date.now()`. It can replace the sequence counter; do not keep two orderings.
4. **`shutdown()` cancels both.**
5. Everything else of [row A](#leads-brief-of-row-a) holds, "one read per burst" now for each of the two.

## Guards already in the code

Tried in a scratch copy: with points 1 to 4 in place, 317 of the 318 tests pass unchanged.

The one that fails is "a temperature that arrives just after Off is dropped and leaves nothing waiting". It uses a poll 300 ms after Off to prove that nothing is waiting, and that reading is now stale. **You may change how this test proves it, not what it claims:** for example count the timers, as "a temperature saved by …" does.

## Tests

Shown failing first:

1. The case above: a poll requested 0.2 s after Off was accepted, answering with the old state, changes neither the tile nor `context.room`.
2. After Auto on a held room, a first read-back with the old target and a second with the new one: the tile ends on the new one with no interval tick.

Then: a write between the two read-backs restarts both; no read after `shutdown()`; another room in a stale reading still updates.

## Upgrade

No setting. One more request to Warmup and one more Eve history point after a change.

## Stop and report

If any other existing test has to change.

## Evidence owed

The two tests failing before and passing after, and the gate. **At row G:** a held room set to Auto shows the schedule's temperature within about 20 s.

Both delays come from one run on one room. If row G shows longer ones, only the constants change.

---

# Lead's brief of row C

**The permanent hold.** With `holdMode: "permanent"`, the default, a temperature set in HomeKit stays until someone chooses Auto, Off or another temperature. With `"timed"`, a change lasts `duration` minutes, as in 3.x.

Rests on decisions 1, 6, 7, 8, 10, 11 and 15. The table and the order of the chosen temperature are in [Row C, planned](#row-c-planned); they are part of this brief and are not repeated here.

## Before the build starts

**All three are met.** Row A2 is in; the wall showed the room's temperature ([write test](#write-test-2026-12-22)); and both readings are confirmed ([decisions 19 and 20](../decisions.md)).

- **Row A2 is in.**
- **The wall display.** The write test reported that the thermostat did not show the held 19 °C. Brightness changes from the same run did reach that screen, so it was receiving. The room was at 21 °C, and a display that shows the room's temperature would look just like that. If it showed anything that contradicts a hold, such as Off or the schedule, this row waits for another hardware test.
- **Two readings of mine to confirm,** because both go a step beyond what was decided:
  1. *Heat together with the room's minimum temperature, in a room that is Off, counts as Heat alone.* An Off room's tile shows 5° only because the plugin raises Warmup's 0 to the minimum. A scene recorded then sends the 5° back, and the probe found one room whose last override was 5 °C. In 3.x that costs `duration` minutes; as a permanent hold it would leave the room at 5 °C until someone notices.
  2. *Heat judged from an old reading is fixed in `timed` too.* Today, Heat within seconds after Off in a room that had an override sends nothing and reports success, and Heat soon after a temperature change cancels that change. Both were run offline at `e603a5d`. The rule stays as it is in 3.x; only its input becomes current. If `timed` should keep the fault, one condition does it.

## Files

- `src/lib/warmup4ie.js`: the new write, and `comfortTemp` in the room query and in `normalizeRoom`
- a new pure module beside `src/lib/state.js` for the decision
- `src/index.js`
- `config.schema.json`, `README.md`, `CLAUDE.md`, `CHANGELOG.md`
- `test/`, with `graphql.owned.json` and the unpaired fixture

## Held to

**The write**

1. The document the probe sent, with an operation name as the others have: `mutation DeviceFixed($lid: Int!, $rid: Int!, $temperature: Int!) { deviceFixed(lid: $lid, rid: $rid, temperature: $temperature) }`. Without a room id Warmup would hold the whole house, so the method also refuses to send without one.
2. The documents already there stay as they are. The room query gains `comfortTemp` on `Room` and nothing else.

**When a decision is made**

3. **At the write's turn in the room's queue,** not when HomeKit calls. Off may be accepted or refused in between, and the answer depends on it.
4. **What the room is doing** is the mode of the last write the plugin had accepted for it, until a reading that is not stale replaces it. A failed write leaves it as it was; the read-back settles it. (Replaced by [the pass](#leads-brief-of-queue-rows-21-22-26-and-27), points 1 and 2.)
5. **`holiday` and `anti_frost` count as Off, `fixed` as held, `override` as an override, everything else as on schedule.**

**Requests that belong together, in `permanent` mode**

6. **Every mode goes into the queue at once,** as Off does today, and takes the room's unsent temperatures with it. Off and Auto drop them. Heat uses the newest and sends one hold.
7. **Auto opens the same 300 ms window as Off,** in which a temperature is dropped with Auto's result. Heat closes a window, as today.
8. **Either order in one request gives the same result.** HAP-NodeJS starts all handlers of a request before any goes on. So Heat can join the queue at once and pick up its temperature one microtask later, still before its write starts. Do not delay Heat to wait for a temperature.
9. **Callers of a temperature that Heat took get the result of Heat's write.**
10. **`shutdown()`** ([decision 15](../decisions.md)): Off, Heat, Auto and child lock already in the queue are still sent, and a temperature waiting on its own is rejected. A temperature that Heat took is part of Heat and goes with it. Heat must never go out with an older temperature because its own was dropped.

**The kept temperature** ([what replaces it](#the-kept-temperature))

11. One value per room in `accessory.context`, written when it is chosen, never at shutdown: Homebridge 1.6.0 saves before it tells plugins to stop.
12. A hold replaces it once Warmup accepts the hold. A temperature alone in an Off room replaces it at its turn.
13. **A reading that shows a hold replaces it only if it was requested at least 15 s after the plugin's last write to the room.** Before that the reading may still carry the previous target.
14. **"With Off" means within the 300 ms, or still unsent when Off arrives.** Such a temperature is dropped and not kept. One that comes later is kept for the next Heat. The room stays Off either way.
15. An override's temperature, the kept one and `comfortTemp` count only inside the room's range.

**The setting**

16. `holdMode`, trimmed and in any case. Absent or empty means `permanent`. Any other value means `permanent` too, with one warning naming the two valid words.
17. The log states the mode once per start.
18. `config.schema.json` offers the two words with `permanent` as the default, and says that `duration` only counts with `timed`.

**`timed` mode** sends what 3.x sends, apart from Off winning (row B) and the second reading above. Keep its path separate instead of threading conditions through the new one.

## Guards already in the code

Tried in a scratch copy: once temperatures go out by another client method, 16 of the 318 tests fail. All are in `platform-state.test.js`, and all pin 3.x behaviour with a config that names no `holdMode`:

- "target temperature debounce resolves every caller …"
- "writes for one accessory are serialized …"
- "a reading that arrives while a change is waiting or being sent is ignored"
- "keeps the room for a temperature still waiting, until the next reading"
- 12 in "Off wins over a temperature"

**Allowed:** adding `holdMode: 'timed'` to the config these tests use. **Not allowed:** changing an assertion.

**Watch the tests that would go on passing.** Several in "Off wins over a temperature" assert that `setTargetTemperature` was *not* called, which is always true in permanent mode. Run that whole group in `timed`, and give permanent mode its own versions that check the new method.

The client must still leave `client.room` alone after a write ("write cache behaviour").

## Tests

Shown failing first, in `permanent` mode unless named:

1. A temperature on a room on schedule, on an override and already held: one hold each, no override.
2. Heat with a temperature, both orders: one write, a hold at that temperature, both callers answered.
3. Auto with a temperature, both orders: the schedule alone.
4. A temperature alone in a room that is Off, then again under `holiday` and `anti_frost`: nothing sent, the caller succeeds, the room is read back. The next Heat holds it, also in a new platform given the saved `context`.
5. Off still on its way and a temperature 400 ms after it: nothing is sent if Off is accepted, a hold if it is refused.
6. A temperature, then Heat 0.5 s later: the hold stays and nothing more is sent. Also in `timed`, where the override stays.
7. A room on an override, Off, then Heat 0.5 s later: a hold at the kept or comfort temperature. In `timed`: the schedule.
8. Heat with nothing chosen holds `comfortTemp`. With `comfortTemp` missing or out of range it resumes the schedule and logs why.
9. Heat on a running override holds its temperature, even with an older kept one. An old `overrideTemp` in any other mode is ignored.
10. The minimum temperature in an Off room, alone and with Heat: not kept, not held.
11. A temperature queued behind a slow write, then Auto: dropped.
12. `shutdown()` while Heat with 21° is queued: the hold at 21° is still sent, and no other temperature.
13. A reading with the old target 2 s after a new hold does not replace the kept temperature. A hold made in the Warmup app does, at a later reading.
14. The setting: absent, empty, `" Timed "`, `"permanent"`, a mistyped word, a non-string.
15. The write's exact document and variables, and its refusal without a room id.

The decision function gets the whole table as a unit test. A room with no thermostat, or without `comfortTemp`, must not throw.

## Upgrade

The list is in [Row C, planned](#row-c-planned). The CHANGELOG puts it under a breaking change, and the README says it where someone upgrading will look. In particular: a temperature alone no longer heats a room that is Off, Heat no longer resumes the schedule, and going back to 3.x does not release held rooms.

## Not in this row

What Frost Protection and Vacation do to the plugin's record of the room, and their README text (row D). The countdown (C2). What an Off room's tile shows (queue row 15). The version number.

## Stop and report

- If a test outside the 16 has to change, or an assertion anywhere.
- If two writes for one request cannot be avoided.
- If any path could send a write without a room id.

## Evidence owed

- Tests 1 to 15 failing before and passing after, and the gate.
- Tests 2 and 3 repeated over HTTP against a real HAP-NodeJS server, as for row B: both orders, in one request and in two.
- The list of what each HomeKit action sent in 3.13.2 and sends now, in both modes.
- **On hardware, at row G:** the list under [Owed at row G for row C](#owed-at-row-g-for-row-c).

## Read by

A fresh Claude session that did not build it, not Fable ([decision 13](../decisions.md)). Then the lead's security read before a push, or that session's if Opus builds.

---

# Lead's brief of queue row 18

**Child lock works.** Every lock and unlock from HomeKit is refused by Warmup today. One addition to the query fixes that. This is row E.

## The owner's choice

| Option | What it means |
|---|---|
| **1. A patch, 3.13.3, now (lead's pick)** | Users get a working lock without waiting for 4.0 and its beta. Costs the owner one more release: a hardware check, a push and a tag |
| 2. With 4.0 | One release less. The tile stays broken until 4.0 is final |

The change is the same either way. `src/lib/` does not differ between `main` and `research`.

## Why

`deviceAdvanced` returns a `Room`, and GraphQL requires a query to name at least one field of it. Ours names none, so Warmup answers HTTP 409, and HomeKit shows an error. The same query ending in `{ id }` was accepted in the [write test](#write-test-2026-12-22).

It is the only one. In the schema every other mutation the plugin sends returns a Boolean, which takes no fields.

The tests missed it because their stub accepts any query, and [QA_TESTS.md](../../QA_TESTS.md) says that child lock was never exercised on a real host. Whether Warmup ever accepted the old query is not known.

## Files

- `src/lib/warmup4ie.js`: the one query
- `test/unit/wire-format.test.js`
- `README.md` (the `disableChildLock` row and "Child lock tile in HomeKit doesn't actually lock my thermostat"), the `disableChildLock` description in `config.schema.json`, its comment in CLAUDE.md, and `CHANGELOG.md`

No change to `src/index.js`, the tile, the setting or its default.

## Held to

1. **Exactly the accepted query:** `… { deviceAdvanced(lid: $lid, rid: $rid, lock: $lock) { id } }`. Same variables, same types, nothing else selected.
2. **The texts stop blaming the model.** They say that the Element accepts the command and ignores it. While every command is refused, nobody can have seen that. Say that up to 3.13.2 every lock command was refused, and that `disableChildLock` hides the tile for anyone who does not want it or whose thermostat ignores it.
3. **The CHANGELOG says what can surprise:** a scene or automation that sets the lock has failed until now and will start to lock the thermostat's screen. Unlock it from the same tile.

## Tests

Shown failing first: the lock query matches the accepted document exactly. The three existing child-lock tests pass unchanged.

## As a patch from `main`

- Branch from `origin/main`, which is 3.13.2, and carry only this change. Nothing from `research` comes along.
- The CHANGELOG entry goes under its own `3.13.3` heading. `main` has no unreleased section.
- `npm version patch` gives 3.13.3. The release workflow on `main` is the older one and publishes a stable version correctly.
- **Release it before 4.0.0 is final.** After that, npm refuses an older version as `latest`. A 4.0 beta in between does no harm.
- Then merge `main` into `research`, so that 4.0 contains the fix and its CHANGELOG entry. Expect a conflict in the CHANGELOG only.

## With 4.0

The same change on `research`, at any point between other rows, with the entry in the unreleased section. Remove "on models that ignore child lock" from row A's entry there, for the same reason as point 2.

## Upgrade

Nothing to do. Someone who hid the tile because it did not work can set `disableChildLock` back to `false`.

## Stop and report

If anything beyond the query has to change to make the lock work.

## Evidence owed

- The test failing before and passing after, and the gate.
- **Before the tag, on the owner's Homebridge host, by the owner:** lock from the Home app, and the thermostat's screen refuses touch; unlock, and it accepts it again; no "Set ChildLock … failed" in the log. The write test only re-sent the current value, so no panel has been seen locking. If the screen ignores the command although Warmup reports the lock as on, the fix is still right, and the README names that model.

## Read by

A fresh Claude session that did not build it, then the lead's security read, or that session's if Opus builds.

---

# Lead's sorting of queue row 19

**A fault, on thin evidence.** The time left that HomeKit gets is `overrideDur` as Warmup reports it. In the write test it read 2 at the start of a 2-minute override and still 2 at 1:49, so a one-hour override may show 60 minutes until it ends. One short run cannot tell "never counts down" from "updates rarely".

- **It does not belong in row C.** In permanent mode only an override started in the Warmup app has a countdown at all, and a hold reads 0. It is its own row, C2, after C.
- **It needs no owner decision:** it corrects a number and changes nothing the plugin sends.
- **It need not wait for more evidence.** The brief below gives the right number whether Warmup counts down or not.

# Lead's brief of queue row 19

**The countdown counts down.** The remaining time shrinks while an override runs, and is 0 when none does.

## Files

`src/lib/state.js` for the calculation, `src/index.js`, their tests, and a CHANGELOG line.

## Held to

1. **Time left = the smaller of** the minutes Warmup reports **and** the minutes at the start less the time passed since. Never below 0.
2. **The start** is the first reading that shows the override, or the moment Warmup accepts one the plugin sent (`timed` mode).
3. (Replaced by point 1 of the [last correction](#leads-brief-of-the-last-correction).) **A new start** when the reported minutes go up, when the override temperature changes, or when no override ran in the reading before.
4. **0 whenever `runMode` is not `override`.**
5. The start is kept in `accessory.context` with the time of day, so that a restart does not begin the count again.

**Known limits, for the CHANGELOG or a comment:** an override started in the Warmup app counts from the first reading, so it can show up to one polling interval too much. If the app starts an identical one again and Warmup really does not count down, the plugin cannot notice.

## Tests

Shown failing first: 60 minutes reported three times over ten minutes gives 60, 55 and 50. Then: a source that does count down is not subtracted twice; a new override starts again; a held room, a room on schedule and one that is Off read 0; a restart half way.

## Evidence owed

The tests failing before and passing after, and the gate. **On hardware, when convenient:** start an override of 15 minutes or more in the Warmup app and run the read-only probe at once and ten minutes later. It shows whether Warmup's number moves. The row does not wait for it.

## Read by

A fresh Claude session that did not build it.

---

# Lead's read of row C

Security read of `fdc4bb2`, built by Sonnet: **accepted.** Nothing in it blocks the next row. It should not be released without [the pass](#leads-brief-of-queue-rows-21-22-26-and-27).

**Checked**

- **The new call cannot reach the whole house.** The room id is declared as required, and the method refuses to send without one. The document is the one the write test proved, apart from its operation name.
- **The other calls are unchanged.** The room query gains `comfortTemp` and nothing else.
- **750 random runs, about 4,160 writes,** with the real client against a simulated Warmup, in both modes, some with refused, failed and dropped calls. Every write named its room, `permanent` never sent an override, `timed` never sent a hold, every caller got an answer, and where no call failed, a last Off always won, as did a last Auto in `permanent`.
- **The setting** falls back to `permanent` with a warning. The kept temperature is checked against the room's range before it is used, so a damaged cache cannot send an odd value.
- **Nothing private** in the diff, the new log lines or the package. The one new packaged file is `src/lib/hold.js`.
- Lint, smoke and 550 tests pass, 4 skipped.

**Not verified:** anything on a thermostat or a Warmup account. `comfortTemp` inside the plugin's own query, and `deviceFixed` with its operation name, wait for the live test.

# Lead's sorting of the read of row C

| Finding | Sorted as |
|---|---|
| 1. A temperature lost when Heat arrives with the minimum, in one of two orders | Fault, small: [the pass](#leads-brief-of-queue-rows-21-22-26-and-27) |
| 2. Heat and the minimum as two requests hold the minimum. (In one request: [question 2](#questions-for-the-owner)) | Evidence owed, from the owner: queue row 14 shows whether Apple Home sends them apart. If it does, it goes back to the owner with options |
| 3. Frost Protection or Vacation from the switch is not on record | Fault: [the pass](#leads-brief-of-queue-rows-21-22-26-and-27) |
| 4. Heat after an Off that timed out but took effect sends nothing | Fault, and mine: point 4 of the brief asked for it. In [the pass](#leads-brief-of-queue-rows-21-22-26-and-27) |
| 5. A restart within seconds of a new hold may keep the older temperature | Not a fault: once a reading shows the new hold, it replaces the older temperature |
| 6. A change made in the Warmup app since the last poll is not known yet | **A fault after all:** a hold made on such a reading does not end by itself. [Sorted again](#leads-sorting-of-queue-rows-26-and-27) |
| 7. Under Frost Protection a tile may show something other than the minimum | Evidence owed, from the owner at row G: what the tile shows while Frost Protection is on. Decision 19 does not cover another value, so if there is one, the owner chooses |

The builder's three interpretations are right as built.

**Found while checking 3 and 4,** run offline with the real client:

- **A switch tap overtakes changes still queued for a room.** Off, Heat, then Frost Protection last: Frost is sent first and the room ends up held. 3.13.2 also sends the switch at once.
- **A reading already under way puts the switch back.** Frost Protection is on in Warmup and its switch shows Off until the next reading.
- **Finding 4 is easier to hit than it reads.** HomeKit gives up after 9 s and the request after 20 s. A Heat tapped in between waits behind Off, is answered with success, sends nothing, and the room stays Off. No Warmup timeout of this kind has been observed.

**Order:** [the pass](#leads-brief-of-queue-rows-21-22-26-and-27), its [correction](#leads-brief-of-the-passs-correction), C2, queue row 24, F, then G.

# Lead's brief of row C's correction

**Replaced** by the [brief of queue rows 21, 22, 26 and 27](#leads-brief-of-queue-rows-21-22-26-and-27), before anything was built from it.

# Lead's brief of row D

**Replaced** by the [brief of queue rows 21, 22, 26 and 27](#leads-brief-of-queue-rows-21-22-26-and-27), before anything was built from it.

---

# Lead's brief of row F

**The release text of 4.0, and a checklist that matches it.** Small, texts only. It waits for every other row, because all of them change the same texts.

## Files

CHANGELOG, README, `QA_TESTS.md`, CLAUDE.md. The roadmap and the queue are the overseer's.

## Held to

1. **CHANGELOG: one entry for 4.0.** The child-lock fix, written as 3.13.3, moves into it, because 3.13.3 is not released on its own. What changes for someone upgrading comes first: temperatures stay, a temperature alone no longer heats an Off room, Heat no longer follows the schedule, how to keep the old behaviour, and that going back to 3.x does not release held rooms, and that a hold ends when Frost Protection is turned off. Then the fixes. The GitHub release shows the whole file, so the top has to stand on its own.
2. **Name and date.** The entry is headed `4.0.0-beta.0` for the first beta, dated the day it is tagged. Later betas add to it, and the final release renames it to `4.0.0`.
3. **Say only what was seen.** The entry names what no thermostat has shown yet, from row G's list as it then stands. A sentence that row G later proves wrong is corrected before the final release.
4. **README, a short paragraph on the beta,** which is removed again at the final release: install `homebridge-warmup4ie-v2@beta`, expect rough edges, report on GitHub. To go back: set held rooms to Auto, then install `@latest`. After 4.0.0 the `beta` name still points at the last beta, so testers move with `@latest`.
5. **One known gap:** the CHANGELOG says that a temperature alone in an Off room is kept for the next Heat, without the exception for the minimum or anything below it. Then **check every 4.0 sentence** in README, `config.schema.json` and CLAUDE.md against the code as it is after C2, and list any that was wrong. A wrong one in the schema is reported, not changed here.
6. **No version number, tag or date is set in this row** beyond the heading. `npm version` does that, at the owner's word.

**`QA_TESTS.md`**

It still describes 3.x. These lines fail on a correct 4.0:

| Section | Says | In 4.0 |
|---|---|---|
| 3 | A slider drag shows an override for `duration` minutes, which then expires | A hold that stays. The override check moves to a short `timed` part |
| 3, 4 | Heat resumes the schedule; Auto is the same as Heat | Heat holds a temperature; Auto resumes the schedule |
| 5 | Set a 5-minute override and wait | Only with `holdMode: "timed"` |
| 6 | Off, Heat, Off, Heat leaves no orphaned override | The last tap counts |

7. Add one 4.0 section with what only a real host can show, taken from [row C's list](#owed-at-row-g-for-row-c), row D's, and the notes in the queue: the Off scene, the scene with Heat, and a held room set to Auto showing the schedule temperature within about 20 s. Mark the steps that affect the whole house. Do not repeat what the offline tests prove. Add the Screen light, with the setting on: it moves the screen, what Off does and whether a touch wakes it, On brings the level back, a level set on the thermostat shows after a poll, and turning the setting off removes the light.
8. Add the checks after the first beta: `npm view homebridge-warmup4ie-v2 dist-tags` shows `beta` on it and `latest` unchanged, and the GitHub release says "Pre-release".
9. The release log at the end of the file stays as it is.

## Read by

The overseer, as for any small row. Row G is the real test of the checklist.

---

# Lead's sorting of queue rows 26 and 27

From the review of 2026-12-22, with the [CTO's proposed rules](roadmap.md). "Run" means reproduced here offline: the real plugin and client, with a simulated Warmup. Nothing was tried on a thermostat.

| Fault | Sorted as |
|---|---|
| A temperature alone holds a room that was turned off in the Warmup app or on the wall since the last poll. Run | In the pass, [question 1](#questions-for-the-owner). I had sorted this as not a fault after the read of row C. That was wrong: decision 6 says the room stays Off, and here the hold lasts until someone notices |
| A write that failed but took effect: a later Heat or temperature is not sent, and HomeKit is told it worked. Run, in both modes | In the pass |
| Warmup shows an Off late, a read-back undoes the plugin's record, and a temperature turns the room on. Run with a 3 s delay; 1.4 s is the most seen | In the pass |
| A room with no reported mode counts as on schedule. Run | In the pass |
| Heat with the minimum temperature holds the minimum for good in a room that is not Off, and remembers it. Run | In the pass, [question 2](#questions-for-the-owner) |
| Off, schedule and override are sent without a room id if there is none, which reaches the whole house. Child lock has no check either, but Warmup would refuse it | In the pass |
| After a hold that failed but took effect, Heat uses the temperature before it. Run | In the pass |
| The two switches: no order, no record, a reading puts them back. Run | In the pass, [questions 3 and 4](#questions-for-the-owner) |
| A failed or empty start: taps are answered with success and nothing is sent, until Homebridge restarts. The same during login. Run | In the pass (row 26) |
| Frost Protection off with no room in frost puts every room on its schedule. Run | In the pass (row 26) |
| Stopping clears the rooms' queues, so a late change could overtake | In the pass: one line goes |
| Warmup answers `false` instead of `true` | In the pass, but only a warning and a fresh look at the room. What `false` means has never been seen, so HomeKit still gets success, as today |
| No test notices if the slider's wait is no longer restarted | In the pass: one test |
| Several rooms log in again at once when the token ends | Later. It matters only if a new login ends older tokens, which is not known. Each retry already uses the newest token |
| A maximum lowered in Warmup is not picked up until a restart | Rejected for now: it needs a range change while running, and the kept temperature is already checked against the new range |
| Off, tapped on its own, takes a room out of Frost Protection | Rejected: the approved table says Off means Off. Only the scene is changed, by question 3 |
| The tile of an Off room jumps back after a temperature | Queue row 15 |
| Upgrade notes, documents, publishing, probe script | Queue rows 23, 28, 29 and 17 |

**The CTO's rules**

| Rule | Taken? |
|---|---|
| After a failed write the mode is unknown until a fresh reading | Yes, after any failure. A refusal costs one extra reading, and telling the two apart would need a list of error texts |
| On an unknown mode nothing is skipped | **Changed.** "Skip nothing" would send a temperature alone to a room that may be Off, against decision 6. The plugin reads the room first, then follows the table |
| No reported mode is unknown, not on schedule | Yes |
| Every per-room call requires a room id | Yes |
| The switches share the rooms' order and record | Yes |
| A failed start: capped back-off, never on refused credentials, taps refused | Yes |

# Questions for the owner

Each goes beyond the approved table. The brief is written for the recommended answers, and says what changes otherwise.

**1. Should the plugin look before it acts on a room?** It matters for a temperature on its own and for Heat without a temperature.

| | What happens |
|---|---|
| Today | It goes by the last poll, up to a minute old (`refresh`). A room turned off in the Warmup app in that minute is switched on and held |
| **A (recommended)** | It asks Warmup first, unless it changed the room itself in the last 15 s. That took about 0.4 s in the write test, and 1.5 s more after a change that failed. If Warmup cannot be read, nothing is sent and HomeKit shows an error |
| B | It asks only after a change that failed. No other delay, and the case above stays |

Neither covers a change on the wall thermostat fully: it took up to a minute to reach Warmup itself.

**2. Heat arrives with the room's minimum temperature, usually 5 °C, in a room that is not Off.** A scene saved while a tile showed Off can send that. Decision 19 settled it only for a room that is Off.

| | What happens |
|---|---|
| Today | The room is held at 5 °C until someone changes it, and later Heats return to 5 °C |
| **A (recommended)** | The minimum never counts as a choice for Heat, whatever the room is doing: Heat uses the last chosen or the comfort temperature. Setting 5 °C on its own in a heated room still holds 5 °C |
| B | As today |

**3. A scene switches Frost Protection or Vacation and changes rooms too.**

| | What happens |
|---|---|
| Today | Everything is sent at once. "Frost off, bedroom Off" can end with the bedroom on its schedule; "Frost on, every room Off" can end with no room in frost |
| **A (recommended)** | The switch goes first, then the rooms. "Frost off, bedroom Off" leaves the bedroom Off. With a switch that goes *on*, a room's Off is not sent, because the room is already shown as Off; so the whole house stays in frost. A room set to Heat or Auto still gets it |
| B | In the order they arrive, which depends on how Apple Home lists them |

This works when they come in one request. Whether Apple Home does that is part of queue row 14.

**4. A switch is tapped while a room's change is still on its way.**

| | What happens |
|---|---|
| Today | The switch is sent at once. The older change can arrive after it and take that room out of frost |
| **A (recommended)** | The switch waits its turn. Normally that is not noticeable. If Warmup hangs, it is sent about 20 s later for each request that hangs, while HomeKit shows "No Response" after 9 s |
| B | As today |

# Lead's brief of queue rows 21, 22, 26 and 27

**One pass: the plugin knows what a room is doing before it acts, and says so when it does not.** Hard, and hard to undo (list items 3 and 4). It replaces my earlier briefs of row C's correction and row D. Rests on decisions 5, 6, 8, 10, 11, 15, 19, 20 and 23, and on the answers to the [four questions](#questions-for-the-owner).

A trial of all of it, in a scratch copy, changed or added about 190 lines of `src/index.js`. It is not a build and was not kept.

## Files

`src/index.js`, `src/lib/hold.js`, `src/lib/warmup4ie.js`, their tests, a simulated Warmup under `test/`, README, CLAUDE.md, CHANGELOG. No setting changes.

## Held to

**What a room is doing**

1. **One record per room: the mode of the plugin's last write, and when it was settled.** A write that failed for any reason, or was answered `false`, is recorded as unknown. Child lock is not a mode and is not recorded.
2. **A decision that depends on the room is made at its turn in the queue, from the first of these that applies:**

   | Situation | Go by |
   |---|---|
   | The last write was accepted less than 15 s ago | That write, even if a reading says otherwise |
   | Homebridge is stopping | Nothing is read; the room counts as unknown |
   | Anything else | A reading requested now. After a write, not before 1.5 s have passed since it settled |

   Reuse the two existing constants for 15 s and 1.5 s.
3. **Which decisions depend on it:** a temperature alone in `permanent` mode; Heat without a usable temperature; every Heat in `timed` mode; Frost Protection off. Nothing else reads first. Heat with a temperature, Off, Auto and Vacation are sent without looking.
4. **Rooms deciding at the same moment share one reading,** at most 2 s old and never older than point 2 allows. A scene over six rooms costs one.
5. That reading is used for the decision even though a change to the room is pending, and it updates the kept temperature under the usual 15 s rule. It does not move the tile; the read-back does.
6. **If the reading fails, or no longer has the room,** nothing is sent, the caller gets an error, and it is logged.
7. **If Warmup reports no mode for the room:** Heat still sends its hold (`timed`: the schedule). A temperature alone is refused with an error, because the plugin can neither promise to hold it nor to keep the room Off.

**What Heat holds**

8. **The room's minimum is never what Heat holds** (question 2): not when sent with Heat, not when kept, not from a running override or the comfort temperature. A reading that shows a hold at the minimum does not become the kept temperature.
9. **The kept temperature is stored when a hold is sent,** not when it is accepted: it is what was asked for, and the hold may have taken effect.
10. **Heat takes a temperature that was replaced in the same request.** A room is Off, 21° is still waiting, and one request brings the minimum and Heat: the room is held at 21° whichever is listed first. A value replaced by an earlier request, as in a slider drag, stays gone.

**Frost Protection and Vacation, in both modes**

11. **A switch write takes a turn in every room's queue.** It starts when the changes already queued are done, whether they worked or not, and later changes wait for it. Join all queues in one synchronous step.
12. **Within one request the switch goes first,** wherever it is listed, then the rooms' changes. Of two switches, the one going off goes first. Everything HomeKit sends in one request arrives in one synchronous step, also across accessories; run against HAP-NodeJS 0.11.2 and 2.4.0.
13. **A room's Off sent in the same request as a switch going on is not sent** once Warmup has accepted the switch. Its caller gets success. If the switch fails, the Off is sent.
14. **The record afterwards:** Frost on, `anti_frost`. Frost off, `schedule`. Vacation on, `holiday`. Vacation off, unknown, because only Warmup knows what each room returns to. A failure, unknown.
15. **Frost Protection off sends nothing when no room is in frost.** The caller gets success and the rooms' records stay as they are. If any room is in frost, it is sent for the whole house, as today.
16. **It counts as a write to every room and to both switch tiles:** the same guards against old readings, and the same two read-backs. A switch tile ignores a reading that is too old for the switch itself; one room being changed must not freeze it.
17. **What is sent stays the same:** one request for the house, nothing after `cancelHoliday`.
18. **Room for queue row 11.** (Dropped from 4.0 after this was built. The function stays as it is.) Write the switch's turn as one function that ends by naming the mode each room was left in. Row 11 will then add a hold per room inside that turn, and only it will differ by room. Build nothing else for it: no memory of earlier modes, no setting.

**A start that fails**

19. **Handlers are bound to the cached tiles before login,** and every change is refused until a start has succeeded: with an error, never with success. The same when the credentials are missing.
20. **A failed start is tried again** after 30 s, then 1, 2, 4 and 8 minutes, then every 15. **Not when Warmup refuses the credentials** (error 101): the log says to correct them and restart.
21. **No rooms at all is a failed start too.** Cached tiles stay.
22. Each attempt uses a new client, and the plugin uses it only once it has rooms. `shutdown()` stops the retries.

**The client**

23. **Every per-room call refuses to send without a room id,** a positive whole number, with one shared check. The documents stay as they are. The whole-house calls keep their own.

**Stopping**

24. `shutdown()` no longer clears the queues. What [decision 15](../decisions.md) lists is still sent, in order. A Heat that has to decide then sends its hold without reading.

**Texts**

25. README: what happens when Warmup cannot be read, after a failed start, and with a wrong password. A short section on the two switches: both are for the whole house; Frost Protection off puts every room on its schedule, held and Off rooms included, and Heat then returns to the last chosen temperature; after Vacation, Warmup decides. Heat or Auto takes one room out. What Warmup does with that has not been seen, so say what the plugin sends, not more.
26. "Upgrading from 3.x": a hold ends when Frost Protection is turned off.
27. CHANGELOG: each fault as a fix, in plain words. CLAUDE.md: "How it runs" points 2, 3 and 7, the config of the 4.0 section, and its "Not built" paragraph.

## If the owner answers otherwise

| Answer | Change |
|---|---|
| 1B | Point 2, last row: read only when the record is unknown or the mode is missing; otherwise go by the later of the last write and the last reading |
| 2B | Point 8 goes; decision 19 stays as built |
| 3B | Points 12 and 13 go |
| 4B | Point 11 goes, and with it 12 and 13. The records and guards stay |

## Existing tests that change

In the trial 9 of 554 failed, in `hold.test.js` and `platform-state.test.js`. Only these may change:

| Test | Allowed |
|---|---|
| "50, on the edge of the range, counts" | The minimum no longer counts (point 8) |
| "a temperature alone in a room in … mode is kept for the next Heat", three | Two readings instead of one |
| "a temperature 400 ms after an Off still on its way, which is then refused" | More time before the same hold |
| "timed: a Heat that sends nothing still lets a temperature just after Off through" | More time before the same override |
| "a rejected write leaves what the room was doing as it was, and keeps nothing" | Rewritten for points 1 and 9: the next Heat holds the 22° that failed |
| "a reading that arrives while a hold is waiting or being sent is ignored" | The room it compares with. That the tile does not move stays asserted |
| "keeps the room for a temperature still waiting, until the next reading" (in `permanent`) | The temperature is refused if the reading no longer has the room (point 6). That the tile stays is still asserted |

## Tests

**First, a simulated Warmup** in `test/`, driven through the real client with only `fetch` replaced. It can answer late, refuse, take effect without answering, show a change later, and be changed from outside. The review's faults only show with one.

Shown failing first, each as a sequence that checks what was sent, how the room ended and what every caller got:

1. Every row marked "Run" in the [sorting](#leads-sorting-of-queue-rows-26-and-27).
2. Point 2, each row of its table. A second temperature within 15 s of the first causes no extra reading.
3. Six rooms changed at once: one reading.
4. A reading that fails, and one without the room.
5. Point 10, in both orders.
6. The scenes of question 3, with the switch listed first and last. Vacation off and Frost on together, both ways.
7. A switch behind a slow room change; a switch that fails, after which the rooms' changes still go out; a room's slider being dragged while a reading updates the switches.
8. Frost Protection off: no room in frost, one room in frost, and straight after it was turned on.
9. Start: two failures then success; no rooms then success; refused credentials; a tap during login and after a failure; `shutdown()` during the wait.
10. Each per-room call without a room id.
11. Heat queued behind a slow Off when Homebridge stops.
12. A slider moved several times within 1.2 s sends one hold. It passes today; show that it fails without the timer's restart.

Then a random run with a fixed seed: no temperature alone turns on a room that is Off, every write has its room, every caller is answered, nothing is left in a queue. The trial ran 920 of these. Three were flagged. Two were traced and are within the rules: a Heat asked for before the room was turned off outside, and a shared reading under 2 s old. The third did not come back when the seed was run again, so the builder's version must print the steps of any run it flags.

## Upgrade

No new setting. The four answers change what a tap does, so the CHANGELOG lists them for someone coming from 3.x, together with the retry and the refused taps.

## Not in this row

Restoring holds (queue row 11). What an Off tile shows (15). The countdown (19). The Vacation temperature (30).

## Stop and report

- If a test outside the table above has to change.
- If a change could be sent twice, or a queue could stay blocked.
- If a reading would be needed for anything not named in point 3.

## Order of work

Four commits, each with the gate green and its own texts:

1. The simulated Warmup, and the client's room check (point 23).
2. The start (19 to 22).
3. The record, the reading and Heat (1 to 10, and 24). Waits for answers 1 and 2.
4. The switches (11 to 18). Waits for answers 3 and 4.

**1 and 2 depend on none of the four answers** and can be built first. One read covers all four.

## Evidence owed

- The tests failing before and passing after, and the gate.
- The table of [row C](#row-c-planned) run again over HTTP against HAP-NodeJS, and one scene with a switch and two rooms in one request.
- **On hardware, at row G:** how long a temperature change takes from tap to tile; a room turned off in the app and then given a temperature in Home; a scene with a switch and rooms. For the last, the debug log shows whether it arrives as one request (queue row 14).

## Read by

A fresh Claude session that did not build it, not Fable. Then the lead's security read, or that session's if Opus builds.

---

# Lead's read of the pass

Security read of `4119a80..c6409fd` (`1b6f2d0`, `90d8af9`, `0f809a8`, `c6409fd`), built by Sonnet: **accepted.** Nothing in it has to be undone. A small [correction](#leads-brief-of-the-passs-correction) follows, before 4.0.

**What I ran,** offline, on a scratch copy of `c6409fd`:

- The gate: 700 passed, 4 skipped. The package holds the same kinds of files as before; no test or note is in it.
- The random test with 5000 seeds instead of 1000: none flagged.
- 17 sequences of my own, in both modes: switches with rooms, slow and lost answers, two switches with one refused, stopping. One showed a fault in my brief (ruling 4).
- 31 checks in the code switched off one at a time. A test noticed 30. The one it missed is in the correction.

**Read for the hard-to-undo items (3 and 4):**

| Question | Found |
|---|---|
| Can a per-room call reach the whole house? | No. All five refuse without a positive whole number, before anything is sent |
| Can a change be sent twice, or a queue stay blocked? | Not found. Each change has one place in its queue, and a failure lets the next one go |
| Can a refused password be tried over and over at the start? | No. Error 101 ends the attempts. Any other refusal waits up to 15 minutes between tries |
| Is anything reported as done that was not sent? | Only what the brief allows: a room's Off next to a switch going on, Frost Protection off with no room in frost, a temperature kept for an Off room, and an answer of `false`, which is logged |
| What does going back need? | Nothing new. The saved data is the kept temperature, as in row C |

**The builder's seven points**

| Point | Ruling |
|---|---|
| 1. A unit test still expects `decide()` to hold a minimum sent with Heat | The plugin behaves as briefed, and stopping at a test outside the table was right. But the rule now sits in two files. It moves into `decide()`, and that test changes: correction |
| 2. `timed`: Heat with a temperature looks first | Right as built. My point 3 was wrong for `timed`: Heat sends no temperature there, so it always depends on the room. If the reading fails, the temperature is still sent |
| 3. `not_set` counts as on schedule | Right as built. It is a mode Warmup reports, its tile does not show Off, and no room has been seen in it |
| 4. Frost Protection off: a room no longer listed is ignored; no rooms is an error; a room without a mode, or stopping, sends it | Right, except the room without a mode. One such room would make every Frost Protection off end every hold in the house, which is the fault this was to fix. Run. My brief did not cover it: correction. Stopping I ruled right here, and changed after the [second read](#leads-sorting-of-the-read-of-the-pass) |
| 5. A temperature still in its 300 ms wait goes after the switch | Right as built. In `permanent` mode it is then kept, and the room stays in frost. In `timed` mode it is sent and takes the room out of frost, as in 3.x. The README has to say so: correction |
| 6. Child lock without a room id would be refused, not reach the house | Correct, and my sorting was wrong. Changed there. The check is still worth having |
| 7. An account with no rooms is tried every 15 minutes at most, not at every poll | Right as built, and what point 21 asked for. The first room of a new account can take 15 minutes to appear, or a restart |

**Run by the builder, not by me:** row C's table (60 cells) and 8 switch scenes over HTTP against HAP-NodeJS 2.4.0 and 0.11.2, all sent as briefed. The code before the last commit fails 5 of the 8 scenes. The script is not in the repository. The hardware list of the brief stays for row G, without the whole-house check.

# Lead's sorting of the read of the pass

A fresh Claude session read the pass and accepted it as built to the brief. All of what follows goes into one correction, with what my own read found.

| Finding | Sorted as |
|---|---|
| 1. The name `anti_frost` has never been seen on a real account | Fault in my brief: [correction](#leads-brief-of-the-passs-correction), point 1. It is not checked before 4.0, so the plugin needs a second way to know |
| 2. A room that reports no mode makes every Frost Protection off go out | Fault in my brief: point 1 |
| 3. Frost Protection off waiting while Homebridge stops goes out without a look, and can end every hold | Fault in my brief: point 1. [Decision 15](../decisions.md) lists what is still sent at a stop, and the switches are not in it. The last reading is enough to decide on |
| 4. Off waits behind a Heat whose reading hangs, 20 s or more | Not a fault: changes to one room go in order, Off waited for a slow Heat before the pass too, and the room ends Off. The README names such waits only for switches: point 3 |
| 5. `not_set` counts as on schedule | As ruled above: right as built |
| 6. A minimum raised in Warmup while running: Heat with the old minimum holds it, below the range | Taken, because point 2 changes that line anyway: Heat ignores anything at or below the minimum |
| Five guards that no test notices when they are removed | All five in the correction. They are small, and four of them guard what a room is believed to be doing |

# Lead's brief of the pass's correction

Hard to undo (item 3, for point 1). `src/index.js`, `src/lib/hold.js`, their tests, README, CLAUDE.md, CHANGELOG. On top of the countdown (`0e5dc6d`). I tried points 1 and 2 in a scratch copy; it was not kept.

1. **When Frost Protection off is sent.** Each room's mode is the plugin's own write if that is under 15 s old, and otherwise what a new reading says. **While Homebridge stops, the last reading shown takes the place of a new one.** It is sent if any of these holds:

   | | Sent when |
   |---|---|
   | a | A room is in `anti_frost` |
   | b | No room has a mode |
   | c | No reading since the start, of any kind, has shown `anti_frost`, and for some room the plugin's last write, however old, was an accepted Frost Protection on |

   Otherwise nothing is sent and the caller gets success, as now. A room without a mode, next to rooms that have one, is no reason to send it. A reading that fails or lists no rooms stays an error.

   **Row c is for the case that Warmup uses another name.** That name comes from its schema only. If it is right, the read-back after 2 s shows it, and c no longer applies. If it is wrong, c lets "Frost Protection off" from a scene or an automation still work. It is lost at a restart, does nothing for frost turned on in the app, and does not mend the tiles. Save nothing for it.
2. **A temperature sent with Heat that is at or below the room's minimum is dropped in `decide()`,** not in `sendHeat`. The check whether the room has to be read first uses the same comparison. A temperature on its own stays as it is.
3. **README and CHANGELOG:**
   - "When no room is in Frost Protection, the plugin sends nothing" becomes: when Warmup reports no room in it.
   - The plugin recognises Frost Protection by a name that has not been checked on a real account. If its switch goes back to Off by itself while the house is in Frost Protection, turn it off in the Warmup app.
   - In `timed` mode a temperature also takes a room out of Frost Protection or Vacation.
   - Changes to one room go in order too: if Warmup is not answering, an Off waits for the change before it, and the Home app can show an error although the Off is still sent.

   CLAUDE.md: "How it runs", point 7, and the paragraph on the switches.

**Existing tests that change.** In the trial 5 of 726 failed, and only these may change:

| Test | Allowed |
|---|---|
| "with a room that reports no mode, it is sent" | Becomes two: next to a room with a mode, not sent; every room without one, sent |
| "is taken after Homebridge stops, in order" | Starts with the house in frost. A second one, with no room in frost: only the Off is sent |
| "in … mode is a choice like any other", three | A minimum sent with Heat is dropped; on its own it is still held |

"With a reading that lists no room" stays, and test 8 below joins it.

**New tests,** 1 to 3 shown failing first, 4 to 8 shown failing with the guard they name taken out:

1. The simulated Warmup reports another name for frost. On, a minute, off: sent. Then a hold, 20 s, and off again: not sent.
2. The right name. On, read back, then a room held in the app: off is not sent. The same after an "on" that was refused.
3. Heat with 5° after the minimum was raised to 7°: the chosen temperature is held.
4. A poll requested before a switch and answered after it does not put the rooms' tiles back.
5. Frost Protection off after a change that failed: read no sooner than 1.5 s later.
6. Frost Protection off goes by a room's own change under 15 s old when the reading still shows the old mode.
7. Heat with only the minimum, in a room held in the app since the last poll: the hold stays.
8. Frost Protection off when the location is there but lists no rooms: an error, and nothing sent.
9. Frost Protection on is refused, the room is on its schedule, and a temperature alone is held. It must fail when a failed switch is recorded as accepted.

**Stop and report** if another test has to change, or if anything but Frost Protection off and the temperature sent with Heat would behave differently.

**Read by** one fresh Claude session, together with the countdown, then the lead's security read of the correction's diff.


# Lead's read of the pass's correction

Security read of `94ffb7d`, built by Sonnet: **accepted.** Nothing has to change in the code before 4.0. The countdown (`0e5dc6d`) is not part of this read.

**What I ran,** offline, on a scratch copy:

- Lint, smoke and every test: 738 passed, 4 skipped. The random test ran on 4000 seeds (5001 to 9000) instead of its usual 1000: none flagged.
- 17 sequences of my own: Frost Protection under its own name and under three others, in both hold modes, with rooms changed in between, with an off that fails, together with Vacation, and at a stop.
- 13 guards of the correction taken out one at a time. A test noticed every one.

**Item 3, commands for the whole house:** Frost Protection off is sent in the three cases of the brief and no other that I found. After a later hold it was not sent again, under any of the names. No new kind of request, and nothing new is saved.

**One limit, left as it is.** If Warmup uses another name for frost **and** a Frost Protection off fails without being made, the fallback is used up: the next off sends nothing and is answered with success. It takes both, and the README already points to the Warmup app. Under the right name the next off is sent.

**The builder's points**

| Point | Ruling |
|---|---|
| 1. New test 2 cannot fail on the old code | Right, and my brief asked for the impossible. The old code never sent it there. Shown failing without its guards is enough |
| 2. The README sentence on when nothing is sent is not true in two cases | Right, my wording was wrong. New wording in the [last correction](#leads-brief-of-the-last-correction) |
| 3. With an inverted range, a temperature below that "minimum" sent with Heat is dropped | Accepted. No such range has been seen, and Heat then resumes the schedule with a warning, as it does there without a temperature |
| The two extra tests | Good: each covers a guard that nothing else would notice |

**README and CHANGELOG:** the wording is in the [brief of the last correction](#leads-brief-of-the-last-correction). What stood here was still wrong in one case, and is replaced.

# Lead's sorting of the read of the countdown and the correction

A fresh Claude session read `0e5dc6d` and `94ffb7d`. It accepted the correction, and found the countdown built to its brief but wrong in cases the brief missed.

| Finding | Sorted as |
|---|---|
| 1. An override shortened in the app at the same temperature shows the wrong time until it ends | Fault in my brief, which started a new count only when the minutes go up. [Taken](#leads-brief-of-the-last-correction) |
| 2. The count stays at 0 while an identical override, started unseen, still runs | A known limit. Nothing tells the plugin when the second one began, so any other number would be a guess, and up to its full length too high. The CHANGELOG names it in general words |
| 3. A reading without the minutes or the temperature starts the count again | Taken. It has not been seen, but Warmup's fields can be empty, and the new rule covers it in the same lines |
| Two guards of the countdown that no test notices | They go: the new rule does not need them |
| 4. Frost Protection off is skipped at a stop, in three rare cases | A known limit of going by the last reading shown. It takes a stop within seconds, and the switch shows the true state after the restart |
| 5. The fallback for another frost name can end holds made in the app, once for each Frost Protection on | A known limit. Without the fallback, a scene could not turn frost off at all under another name |
| 6. A temperature below a raised minimum, sent on its own to an Off room, replaces the kept one | Taken: one line, and the same comparison as for Heat |
| Nothing tests that one room is enough for the fallback | Taken |
| The sentence on when nothing is sent is also untrue just after a Frost Protection on | Right. Taken, in the reader's wording |

# Lead's brief of the last correction

Small. `src/lib/state.js`, `src/lib/hold.js`, their tests, `test/integration/switches.test.js`, README, CHANGELOG, CLAUDE.md. I tried points 1 and 2 in a scratch copy, which was not kept: every existing test passed unchanged.

1. **The countdown starts again whenever the minutes Warmup reports, or the override temperature, differ from the last reading,** up or down, as well as after a reading without an override. Time left = the minutes reported, less the time since they were first reported. Never below 0, and never above the minutes reported. This holds whether Warmup's number stands still, counts down, or moves now and then.
   - `reported` is no longer kept, as `minutes` is always the last number reported.
   - Minutes or a temperature that are missing from a reading count as unchanged.
   - An override sent from HomeKit in `timed` mode starts the count when Warmup accepts it, as now.
2. **In an Off room a temperature on its own, at or below the minimum, is ignored,** not only one equal to it. Use `isAboveMinimum`, as Heat does. In a room that is not Off nothing changes.
3. **Wording.**
   - README: "When Warmup reports no room in Frost Protection, the plugin sends nothing." becomes "When, as far as the plugin can tell, no room is in Frost Protection, it sends nothing."
   - CHANGELOG, on Frost Protection off: "and sends nothing when Warmup reports no room in it" becomes "and sends nothing when, as far as it can tell, no room is in it".
   - CHANGELOG, on the time left: remove "and shows whichever is less"; the count also starts again when Warmup's number or the temperature changes. End the entry with: if an identical override is started again without the plugin noticing, it shows too little, down to 0 while the override still runs.
   - The comment above `startCountdown` and any line on the countdown in CLAUDE.md follow point 1.

**Tests.** No existing one changes. New, 1 to 3 shown failing first:

1. 120 minutes, then 60 at minute 10 at the same temperature. At 1, 30, 50 and 59 minutes after that: 59, 30, 10 and 1.
2. 60 minutes; at minute 30 a reading without the minutes, at minute 31 a full one: 30, then 29. The same with the temperature missing.
3. 22° is kept, the minimum goes from 5° to 7°, 5° is sent alone to the Off room, then Heat: 22° is held.
4. Warmup's number moves only every 15 minutes: 60, 50, 45, 35 and 30 at minutes 0, 10, 15, 25 and 30.
5. Two rooms, another name for frost: on, one room to Heat, a minute, off: sent. It must fail when "some room" becomes "every room".

**Read by** the session that read the two commits: the diff only. Point 2 decides what a later Heat holds, so I read `hold.js` as well.

# Lead's read of the last correction

Read of `src/lib/hold.js` in `54ee635`, built by Sonnet: **accepted.** The rest of the diff is the fresh session's, which accepted it too.

I compared the old and the new decision over 4200 combinations of mode, room state, range and temperature. They differ in one case only: a temperature on its own, below the minimum, in a room that shows Off. It was kept for the next Heat, and is now ignored. Nothing is sent that was not sent before. With the comparison put back, four tests fail.

| The builder's points | Ruling |
|---|---|
| 1. A first reading without the temperature or the minutes, and a later one with it, starts the count again | Accepted. Never seen, and it shows too much only by the time between the two |
| 2. With an inverted range, a temperature below that "minimum" sent alone to an Off room is ignored | Accepted. Nothing is sent, and the kept temperature stays |
| 3. "Never above the minutes reported" has no test | Accepted. It matters only if the clock is set back during an override |
| 4. "Or anything below it" added to the texts | Right |

---

# Lead's brief of queue row 30

**Dropped from 4.0 ([decision 30](../decisions.md)). Not to be built.** Kept in case it is taken up later.

**A setting for the Vacation temperature.** Hard to undo (item 3). After the pass above, which changes the same switch.

## Files

`src/index.js`, `config.schema.json`, tests, README, CLAUDE.md, CHANGELOG. The client already takes a temperature.

## Held to

1. `vacationTemperature`, in °C, default **5**, from 5 to 30 in steps of 0.5. That is the range the client falls back on; a room's own limits may be narrower.
2. Absent or empty means 5. A value outside the range, or not a number, means 5 too, with one warning. It is not moved to the nearest limit: a typing error like 210 must not heat an empty house to 30 °C.
3. It is used when the switch goes on. Changing it does not touch a Vacation that is already running.
4. The length stays 365 days, ended by the switch.
5. With the default, the request is the same as today.
6. The schema and README say that it is for the whole house, and that `disableVacationSwitch` makes it unused. The switch's own description no longer promises a frost-low temperature.

**A consequence:** a room on Vacation shows as Off with this temperature on its tile. Decision 6 is unaffected.

## Tests

Shown failing first: 12.5 is sent as 125. Then absent, empty, 5, 4.9, 210, a word; and that a Vacation already running is left alone when the plugin restarts with another value. "setLocationHoliday: deviceHoliday with default 5°C × 365 days" must stay as it is.

## Evidence owed

The tests and the gate. **On hardware:** no temperature other than 5 °C has been tried. Set one for the [whole-house check](#frost-and-vacation-check) and read a room back.

## Read by

As the pass above.

---

# Lead's brief of queue row 24

**The thermostat's standby brightness as a dimmable light, off by default.** One light per thermostat. Hard to undo (items 2, 3 and 4). Rests on decisions 21, 23 and 25. Standby is how bright the screen is while nobody uses it. After the pass above, because both change the rooms' queue.

## One thing to see before the release

**What does level 0 do?** Levels go from 0 to 10; the write test only set standby to 9. The brief builds "Off" as 0. On one thermostat, once it is built: turn the light off. Does the screen go dark, does a touch wake it, and does "On" bring the old level back?

| Level 0 | What follows |
|---|---|
| Dark, and wakes on touch | As built |
| Still lit | As built, and the README says the screen stays faintly lit |
| Refused, or does not wake | Not released like this; back to the owner |

**Seen on 2026-12-23**, one thermostat: dark, and it wakes on touch, so as built. Turning it up lit the screen again, and a level set on the thermostat showed in Home.

## Files

`src/lib/warmup4ie.js`, `src/index.js`, `config.schema.json`, tests and fixtures, README, CLAUDE.md, CHANGELOG.

## Held to

1. **The write:** `deviceAdvanced` with `brightnessStandby` and `{ id }`, as the probe sent it, but with the room id declared `Int!`. Same room check as every per-room call.
2. **The room query** gains only `brightnessStdby`, under `parameters`. That is its name for reading; for writing it is `brightnessStandby`. An account that refuses the field would lose every poll, so it needs a live test before release.
3. **A light on the thermostat's own accessory,** added like the lock, with a fixed subtype and the name `<room> Screen`. It is not linked to the thermostat: linking broke renaming in 3.10.3.
4. **Ten steps:** HomeKit's percentage in steps of 10. A room that reports no level gets no light, and a level outside 0 to 10 is not shown.
5. **Writes go through the room's queue,** with the slider's 300 ms wait. On and a brightness in one request are one write. They are no mode: they leave the room's record alone and never cause a reading first.
6. **The setting is `enableScreenBrightness`, off by default.** Turning it off removes the light at the next start, like `disableChildLock`.
7. The README says that "turn off all the lights" dims the screens, and that some models may accept the command and ignore it. Only one device has been tried.

## Tests

Shown failing first: the exact document and variables; 70 % sent as 7; Off sends 0, then On returns to the last level above 0, or 5 if none is known; On with 40 % in one request, both orders; a drag sends once; the setting off, then on, then off again; a room without the field; a brightness change between a hold and a Heat changes nothing about either.

## Upgrade

Nothing changes for anyone who does not turn it on.

## Evidence owed

The tests and the gate; the live API tests; and on one thermostat: the light moves the screen, and a level set on the thermostat shows in Home after a poll.

## Read by

As the pass above.


# Lead's read of queue row 24

Security read of `4374b82`, built by Sonnet: **accepted, with a small [correction](#leads-brief-of-queue-row-24s-correction) before 4.0.**

**What I ran,** offline, on a scratch copy:

- Lint, smoke and every test but the random one: 792 passed, 4 skipped.
- The random test with changes to the light added to it, on 3000 seeds of its own: none flagged.
- Seven sequences of my own, among them a light change that hangs before an Off, one next to Frost Protection, and a stop.
- Eleven guards taken out one at a time. A test noticed ten. The eleventh clears a list at a stop that nothing uses afterwards.
- HAP-NodeJS 2.4.0: which percentages it hands to the plugin.

**Read for the hard-to-undo items (2, 3 and 4):**

| Question | Found |
|---|---|
| Can it reach the whole house, or another setting of the thermostat? | No. The room id is checked and declared as required, and the document names only the standby brightness |
| Can it change the heating? | No. It is no mode, and records none. It takes a turn in the room's queue, so if Warmup hangs on it, an Off behind it waits up to 20 s, as behind any other change |
| Does anything change for someone who leaves it off? | One thing: the room query. See ruling 1 |
| Does turning it off undo it? | The lights go at the next start. The level last sent stays on the thermostat |

**The builder's points**

| Point | Ruling |
|---|---|
| 1. The room query asks for the level even with the setting off | Right to raise, and my brief asked for it. Asked for only when the setting is on: correction |
| 2. A brightness write has an entry of its own, not one for the room | Right. A light must not keep a hold made in the app from being remembered |
| 3. A light stays when a later reading has no level, and a level first reported while running may need a restart | Right as built |
| 4. A level outside 0 to 10: the light is there and reads off | Accepted at first. After the fresh read: no light, see the correction |
| 5. An off light shows the level that On brings back | Right, as other dimmable lights do |
| 6. Off with a brightness in one request sends 0 | Right for one request. It must not reach a later one, see the correction |
| 7. At a stop, a change in its 300 ms wait is refused and one in the queue is sent | Right, as for a temperature and a child lock |

**Found besides:** a brightness of 1 to 4 % sends level 0, and the light then shows Off. HAP-NodeJS does not round to the ten steps, so Siri or an automation can send it. What a screen does at level 0 has not been seen, so only Off or 0 % should send it.

# Lead's sorting of the read of queue row 24

A fresh session read `4374b82`: it matches the brief, with no fault in holds, modes, switches or the queue. It confirmed both points already in the correction. The rest:

| Found | Goes to |
|---|---|
| A level outside 0 to 10 still creates a light, shown Off | Correction, point 3 |
| Off, then a brightness in a later request within 300 ms, sends only 0, and both are told it worked | Correction, point 4. The later request is the last thing asked for |
| A thermostat that reports no level at start gets no light until a restart or a change in the list of rooms, and no text says so | Correction, point 5. The behaviour stays |
| No test holds: a light stays when a reading lacks the level; On's level is chosen at its turn; the refusal before a start; whole levels only | Correction, tests |
| No test holds: the list cleared at a stop, and the write record deleted with its room | No test. Both only tidy up, and nothing reads them afterwards |
| `QA_TESTS.md` has no check of the light | Row F, point 7 |

# Lead's brief of queue row 24's correction

Small. `src/lib/warmup4ie.js`, `src/index.js`, their tests, `test/live/api.test.js`, README, CLAUDE.md, CHANGELOG.

1. **The room query asks for `brightnessStdby` only when `enableScreenBrightness` is on.** With it off, the query is exactly the one of `54ee635`. The client takes the setting from the options it already gets.
2. **1 to 4 % sends level 1.** 0 % and Off still send 0; everything else rounds as now.
3. **No light for a level that cannot be shown.** Creating the light and showing a level use the same check: a whole number from 0 to 10. A light already there still stays.
4. **Off, or 0 %, wins only over what came in the same request.** A request that comes later, still within the 300 ms, replaces it: Off, then 40 %, sends 4; 0 %, then On, returns to the last level. One request is what HomeKit asks in one synchronous step, as for the queues. It stays one write, 300 ms after the last change, and every caller is answered.
5. **Texts:** the CHANGELOG and CLAUDE.md no longer say that the level is asked for in any case. The README says that a thermostat which reports no level when Homebridge starts gets its light at the next restart, not while running.
6. **One more live test,** read-only: with the setting on, the rooms come back and each level is null or a whole number. Only the owner runs it. Without it the live tests would never send the new query.

**Tests.** Shown failing first: the query with the setting off and on, each in full; 1 and 4 % send 1 (5 % already does), and 0 % sends 0; levels 255, -1 and 4.5 at start give no light; Off, then 40 % 100 ms later, sends 4, and 0 %, then On, sends the last level.

These pass on the old code, so each is shown to fail with its guard taken out: after a restart whose reading lacks the level, the light is still there; On asked while a brightness waits behind a slow write sends that brightness's level; before a start, a change is refused at once, not after the 300 ms; a level of 4.5 in a later reading is not shown.

The test "the room query asks for it under parameters" then sets the option. No other existing test changes.

**Read by** the session that reads row 24: the diff only. I read the query and point 4.

# Lead's read of queue row 24's correction

Read of the query and point 4 in `471f640`, built by Sonnet: **accepted, nothing to change.** The rest of the diff is for the session that read row 24.

- **The query.** With the setting off it is, character for character, the one of `54ee635`. With it on it differs only by `brightnessStdby`. Over a start and two polls in the simulated house, no reading asked for the field with the setting off, and every one did with it on.
- **Point 4.** Fourteen sequences of requests, among them Off, then a brightness, in one request and in two: each sent one write per wait, and all but the case below ended on what was asked last.
- **Tests.** 814 passed, 5 skipped; lint and smoke green. Five guards taken out one at a time, all noticed.

| The builder's points | Ruling |
|---|---|
| 1. The README adds "unless a room is added or removed" | Right. The sentence in my brief was wrong without it |
| 2. 40 %, then Off, then On, as three requests inside the wait, sends the last level known and not 40 %. The same for Off with 40 %, then On | Accepted. The light is on, as asked last, and the tile shows the real level at the next reading. It takes three requests within a fraction of a second, or two with a brightness sent along with Off. Sent more slowly, On gives 40 % |
| 3. "0 % sends 0" and the query with the setting on passed on the old code | Right. Both are held now |

**Not verified:** the query with the field in full against the live API, and anything on a thermostat.

---

# Lead's brief of queue row 31

**Two screen brightness levels in the plugin configuration: in use, and standby.** Each is one level for all thermostats, sent once when it is set or changed, and left alone when empty. No HomeKit control for the level in use. Hard to undo (items 3 and 4). Rests on decisions 31 and 32. In 4.0.

## The settings

| Key | Sends | Levels | Empty |
|---|---|---|---|
| `screenLevelInUse` | `deviceAdvanced` with `brightness` | 1 to 10 | Nothing sent |
| `screenLevelStandby` | `deviceAdvanced` with `brightnessStandby` | 0 to 10; 0 is blank, and wakes on touch | Nothing sent |

They work whether or not `enableScreenBrightness` is on, and do not change what it does.

## Files

`src/lib/warmup4ie.js`, `src/index.js`, `config.schema.json`, tests and their helpers, README, CLAUDE.md, CHANGELOG, `QA_TESTS.md`.

## Held to

1. **The writes.** Standby uses the document that is there. In use gets its own, the same but for `brightness: $value`, with the room id declared `Int!` and the same room check. The two levels are never put in one request: only the separate ones have been seen to work. **The room query does not change.**
2. **What is remembered.** For each room and each setting, the level last accepted, in `accessory.context`. A level is due when the setting holds a level and the remembered one differs. No error from Warmup counts as accepted, as for the child lock and the light.
3. **Saved at once.** After an accepted level the plugin calls `api.updatePlatformAccessories` for that tile, if it is still one of ours. Homebridge otherwise saves the context only at a normal stop, so after a power cut the level would be sent again, over one set on the thermostat since.
4. **When.** After each successful start, once polling has begun, for every room; and when a changed list of rooms is reconciled, so a room that appears later gets the levels once. Never at an ordinary poll. A room without a thermostat (`hasThermostat` false) is skipped and nothing is remembered for it.
5. **Each write takes its turn in the room's queue.** They are no mode, record none and read nothing first. In use counts as a write under a key of its own, and standby under the light's key, so neither holds back the room's readings. At its turn a write is dropped if the plugin is stopping, if the room is gone, or if the level is no longer due.
6. **A send that fails** is logged as a warning that names the room and the setting and says that it is tried again at the next start. It is not remembered, and no poll tries it again. An accepted one is logged at info.
7. **Emptying a setting** forgets its remembered level at the next successful start, before that start saves the tiles. Setting the same level later then sends it again. The plugin has to start once with the setting empty; the README says so.
8. **Values.** Empty is a missing key, `null` or blank text. Anything else that is not a whole number in the range, `"7"` as text included, is refused with one warning at start: nothing is sent, nothing is forgotten, and it is not rounded to the nearest level. The other setting still works.
9. **The schema** gives both fields as whole numbers with their range and **no `default`**, as the settings form could fill one in and send a level nobody chose.

## With the Screen light on

| Case | What happens |
|---|---|
| A configured level above 0 is accepted | It becomes the level that On returns to, as one sent from Home does |
| A configured 0 is accepted | The light shows Off. On returns to the last level above 0, or 5 |
| A level is set later from Home, on the thermostat or in the app | It stays, also over a restart |
| The configured level failed, and a level from Home was accepted since | The Home level stays: an accepted change from the light marks the configured level as dealt with, saved as in point 3 |
| The setting changes later | The new level is sent once, over whatever is there |

A level set on the thermostat or in the app after a failed send cannot be told apart, so the next start sends the configured one. The warning is what tells the user.

## Tests

Shown failing first:

- the exact document and variables of the level in use, and no send without a room id;
- both set, two rooms: each level once to each; a restart sends nothing; one changed sends only that one; both emptied, then set again, sends both;
- neither set: nothing is sent, nothing is saved besides what is today, and the room query is the one of `471f640`, with the light off and on;
- 0 for in use, 11, 4.5, `"7"`, `true`: one warning and nothing sent; the right value again after such a start sends nothing;
- refused: a warning, nothing at the next polls, sent at the next start;
- accepted: the save comes after the level is in the context, and once for each accepted level;
- a room added while running gets both, the others nothing; a room without a thermostat gets nothing;
- a level still waiting behind a slow write at a stop is not sent, and is sent at the next start;
- each row of the light's table; a hold, Heat and an Off next to a configured level are unaffected;
- the random test sometimes starts with both set, with no new rule broken.

The simulated Warmup has to tell the two levels apart by the document: both call the variable `value`. No existing test changes.

## Texts

- **README:** both keys in the table, and a short part next to the Screen light: sent once at a start of Homebridge, what empty means, how to send a level again (empty, restart, set, restart), that some models may accept and ignore it, and that clearing Homebridge's accessory cache sends the levels again. "The brightness while in use is not offered" becomes "is not a HomeKit control" and points there.
- **Going back to 3.x:** the thermostats keep their levels. The two keys do nothing there.
- **CHANGELOG,** under Added. **CLAUDE.md:** the settings, the API table, "How it runs", and the known issue that says active brightness is not offered.
- **`QA_TESTS.md`:** on a host, both levels reach the screens after a restart; one changed on a thermostat survives the next restart; an emptied setting changes nothing.

## Upgrade

Nothing changes for anyone who sets neither. The remembered levels are new values in the tile's context, which 3.13.2 neither reads nor clears.

## Evidence owed

The tests and the gate. On one thermostat: each level reaches the screen, and a level changed on the thermostat survives a restart. The document for the level in use has so far been sent only with the room id declared `Int`.

## Accepted

If Warmup hangs, an Off in the same room can wait behind both levels, about 40 s, as behind any two changes. The Frost Protection and Vacation switches wait for every room, so for them one hanging room is enough. It can happen only when a level is being sent: at a start that has one due, or when a room is added.

## Read by

A fresh Claude session reads the diff. Then my security read: points 1 to 5 and 7.

# Lead's sorting of the read of queue row 31

A fresh session read `4b342eb` and accepted it, with nine findings:

| Found | Goes to |
|---|---|
| 1. A failed send leaves the previous level remembered. 3 accepted, 9 sent but its answer lost, 3 set again: nothing is sent, and the room stays at 9 | Correction, point 1. A fault of my brief, point 2: after a failed send nobody knows what the screen has |
| 2. Moving the plugin into a child bridge sends both levels again | Correction, texts. The plugin remembers with the tile, and there the tile is new |
| 3. A room first listed without a thermostat gets nothing when one is paired, until the next start | Correction, texts. The behaviour stays |
| 4. A room missing from one reading and back in the next is sent both levels again | Texts, with 2. The tile is new there too, which is older than this row and costs more than a brightness |
| 5. "0 is blank, and wakes on touch" was seen on one thermostat only; nothing shows that the app offers brightness | Correction, texts. That the settings are untried stays out of the form: the README and the CHANGELOG say it, and the check comes before the release |
| 6. 3.13.2 keeps the remembered levels, so going back and returning with the same levels sends nothing | Not a fault. The thermostats still have those levels, or one set since, which stays |
| 7. An Off and the Frost Protection switch waited 40 s behind two hanging levels | Accepted. The brief now names the switches too |
| 8. Counting the level in use against the light's entry is not caught by a test | Correction, point 2. The other two need none: one cannot be reached, one is harmless |
| 9. The roadmap describes the brightness of 4.0 as the light only | The overseer's file |

# Lead's read of queue row 31

Security read of points 1 to 5 and 7 in `4b342eb`, built by Sonnet: **accepted, with the [correction](#leads-brief-of-queue-row-31s-correction) before 4.0.**

| Question | Found |
|---|---|
| Can it reach the whole house, or another setting of the thermostat? | No. The room id is checked and declared as required, and each document names one brightness |
| Can it change the heating? | No. It records no mode and holds back no reading. It can only make another change wait, see "Accepted" in the brief |
| Can it send a level again and again? | No. No poll sends one, and each accepted level is saved at once. A failing one goes once per start |
| Does anything change for someone who sets neither? | No. The room query is the one of `471f640`, and nothing is sent |

**What I ran,** offline, on scratch copies: the gate (874 passed, 5 skipped, lint and smoke green); 2000 random runs of its own seeds, each starting with both levels set, three in four with the first send slow, refused or lost: none flagged; nine sequences of my own over restarts and power cuts, which showed finding 1 and nothing else; fifteen guards taken out one at a time, thirteen noticed. The two others are finding 8's: the own entry, and the check at its turn that a level is still due, which nothing can reach today.

**Not verified:** anything live. The document for the level in use has not been sent to Warmup in this form.

# Lead's brief of queue row 31's correction

Small. `src/index.js`, `test/integration/screen-levels.test.js`, `config.schema.json`, README, CLAUDE.md, CHANGELOG.

1. **A level being replaced is forgotten before the new one is sent, and that is saved first.** At its turn, once it is certain that the level goes out: if the room has a remembered level for that setting, delete it, save the tile, then send. An accepted send remembers the new level, as now. A failed one leaves nothing remembered, so whatever the setting holds at the next start is sent. A first level is still saved once. A level dropped at its turn forgets nothing.
2. **Texts:**
   - README: the plugin remembers the levels with the tile, so they are sent again when the tile is new: after the accessory cache is cleared, after the plugin is moved into or out of a child bridge, or when a room disappears from Warmup and comes back.
   - README: a room added while the plugin runs gets the levels if it has a thermostat by then, otherwise at the next start after one is paired.
   - README and CHANGELOG: a level set later "on a thermostat or from the light" stays, without naming the app.
   - README, CHANGELOG, `config.schema.json` and CLAUDE.md: 0 was blank and woke on touch on the one thermostat tried.
   - CLAUDE.md: point 1.

**Tests.** Shown failing first, for both settings: 3 accepted, 9 refused or its answer lost, then 3 set again sends 3; the same with a power cut after the failed send. Passing on the old code, so shown to fail with the guard taken out: while a level in use waits on a slow answer, a poll still shows a new standby level on the light. No existing test changes.

**What it means for a user:** 3 set again after a refused 9 is sent, over a level set on the thermostat since. That is a change of the setting, so decisions 31 and 32 hold.

**Tried** on a scratch copy: point 1 mends the case for both settings, with a power cut too, and no existing test changes.

**Read by** the session that read row 31: the diff only. I read point 1.

# Lead's read of queue row 31's correction

Read of point 1 in `f509cc1`, built by Sonnet: **accepted, nothing to change.** The rest of the diff is for the session that read row 31.

- **The change.** The remembered level is deleted and the tile saved after the last check and right before the send. A level that is dropped at its turn forgets nothing.
- **Tried,** offline, on a scratch copy: 3 accepted, 9 refused, its answer lost or the connection dropped, then 3 again, for both settings, with and without a power cut: 3 is sent each time, and the room has it. The same when the power goes while 9 is on its way. An accepted level still survives a power cut without being sent again, and a level from Home after a failed send still stays.
- **Gate:** 883 passed, 5 skipped; lint and smoke green.
- **Guards:** four broken one at a time, three noticed by a test. Not noticed: forgetting a level that is then not sent, for example at a stop. The code is right there, and a fault would only send a level once too often. A test can go in with a later change.
- **Known limit:** Homebridge 2.6.0 can put a save off by up to a second. A power cut in that second leaves the old level on disk. It matters only if the setting is also put back before the next start.

**Not verified:** anything live.

---

# Lead's brief of queue row 15

The tile of a room that is Off shows the temperature that Heat would hold ([decision 34](../decisions.md)). Read at `5dfbea2`.

## Today

Warmup reports a target of 0 for an Off room. `effectiveTargetTemp` raises it to the room's minimum, so the tile shows 5°. Heat then holds something else: the last chosen temperature, or the comfort temperature.

## Files

`src/index.js`, the comments in `src/lib/hold.js`, `test/integration/platform-state.test.js`, `test/integration/random.test.js`, README, CHANGELOG, CLAUDE.md, `QA_TESTS.md`.

## Held to

1. **One rule, not two.** For a room Warmup reports as `off`, in `permanent` mode, the tile shows what `decide('heat', [], room)` would hold, with the room built by `roomFor`. The order of the chosen temperature is not written a second time.
2. **Nothing to hold: as today.** Without a usable chosen or comfort temperature the tile shows the room's minimum, and Heat resumes the schedule. Working out what to show logs nothing.
3. **`timed` mode: as today.** Heat holds nothing there.
4. **Only `off`.** A room under Frost Protection or Vacation shows what it shows today, [unless the owner picks otherwise](#a-question-for-the-owner-on-row-15).
5. **Only the tile changes.** The number is worked out when it is shown. `context.room` keeps what Warmup reported, nothing is remembered because it was shown, and nothing is sent. The Eve history goes on recording Warmup's own target: a line at 21° beside a room that is not heating would look like a fault.
6. **`decide()` does not change.**

## What follows from it

| Case | The tile |
|---|---|
| First start, nothing remembered | The comfort temperature, from the first reading. It is not remembered until Heat holds it |
| A temperature alone, sent to an Off room | It stays on the tile. Today the tile goes back to 5° after about 2 s |
| The minimum or below, sent alone to an Off room | Ignored, and the tile returns to the temperature Heat would hold |
| A held room turned Off | Goes on showing the held temperature |
| Off with a temperature | The temperature is dropped, and the tile returns to the earlier one |
| Warmup reports no target for an Off room | The temperature Heat would hold. Today nothing is written |

**Decisions 19 and 27 stay as they are.** The minimum still never counts with Heat. The reason is now narrower: scenes saved before 4.0 carry it, and a tile still shows it in points 2 to 4. The comments and the README give that reason instead of "an Off tile shows the minimum".

**A scene saved from an Off tile** keeps the number it recorded, as the owner was told. With Heat it holds that number, also after another temperature has been chosen for the room.

**One known limit:** a tile is as old as the last reading. If the room was changed in the Warmup app since, Heat goes by the newer reading.

## A question for the owner on row 15

**What should a tile show while Frost Protection or Vacation is on?** HomeKit shows those rooms as Off too. The owner was asked about rooms that are Off, and these two were not mentioned.

| | While it is on | For and against |
|---|---|---|
| **A (recommended)** | As today: the temperature Warmup reports, such as 5°, or 15° for a vacation set to that in the Warmup app | It is the temperature Warmup keeps the room at, and the room can be heating to it. But a temperature set on such a tile is kept for the next Heat while the tile goes back to the old number |
| **B** | The temperature Heat would hold, as for Off | All tiles that say Off behave alike. But the tile no longer shows the vacation or frost temperature, and can show 21° while the room is heated to 5° |

What Warmup reports under Frost Protection has not been seen on a real account. The build does not wait: it follows A, and B changes one condition, its tests and a sentence in each text.

## Tests

Shown to fail first, except where marked as a guard.

1. An Off room shows the last chosen temperature; without one, the comfort temperature.
2. *Guard:* with neither, or with a comfort temperature at the minimum, it shows the minimum, and no warning is logged.
3. A chosen temperature that a raised minimum has put out of range is not shown: the comfort temperature is.
4. A held room turned Off: 5° is never written to the tile.
5. A temperature alone to an Off room is still on the tile after both read-backs. The existing test "a temperature alone in a room in %s mode is kept for the next Heat, and nothing is sent" expects 5° in three modes. Only its `off` case changes, to 22°.
6. Heat with the temperature the tile shows holds it. *Guard:* Heat with 5° still holds the chosen one.
7. *Guards:* `timed` mode shows the minimum; `anti_frost` and `holiday` show what Warmup reports, 15° included; the history entry of an Off room has the same `setTemp` as before; `context.room.targetTemp` stays 0, and showing a temperature does not set `chosenTemp`.
8. **A rule for the random runs:** at the end of a run in `permanent` mode, for each room Warmup has as `off`, note the tile's temperature, send Heat alone and check that this is what is held. Clear any trouble still queued first, and tell the test's own record of the Heat, as its other actions do.

If any other existing test fails, stop and report it.

**Tried on a scratch copy:** the change is a few lines. Of the existing tests only the one in point 5 fails. In 3000 random runs the rule held for all 788 Off rooms it checked, and it fails on today's code.

## Texts

- **README:** the Off item under "Temperature changes"; the paragraph on the minimum under "Modes", with what an Off tile shows; a line under "Upgrading from 3.x".
- **CHANGELOG:** under "Changed" in the 4.0 entry, with `timed` mode named as unchanged. Not in the list to read before upgrading: nothing heats differently.
- **CLAUDE.md:** the function list, "The 5 °C seen on tiles" in the 4.0 section, and the `TargetTemperature` row of the HomeKit mapping.
- **`QA_TESTS.md`:** the item on a scene "saved while an Off tile showed 5 °C" is now about scenes saved before 4.0. New: an Off tile shows the temperature that Heat then holds; a temperature set on an Off tile stays there; a scene with Heat saved from an Off tile holds the number it showed.

ROADMAP line 57 names this as open. It is the overseer's.

## Upgrade

In `permanent` mode, Off tiles go from 5° to the comfort temperature at the first reading after the upgrade. Going back to 3.x brings the 5° back. Nothing is migrated. *Not complete: scenes saved from a 4.0 Off tile matter when going back, see [the correction](#leads-brief-of-queue-row-15s-correction).*

## Stop and report

- `decide()` or `hold.js` would need more than a changed comment.
- Something other than the tile reads the shown temperature back and acts on it.

## Evidence owed

The tests above, lint, smoke, the whole suite, and 3000 random runs. From the owner at row G: a look at an Off tile in the Home app, and at one under Frost Protection.

## Read by

A fresh Claude session, then my security read.

---

# Lead's sorting of the read of queue row 15

A fresh session read `8bbd804` and accepted it, with findings:

| Found | Goes to |
|---|---|
| 1. After going back to 3.x, a scene saved from a 4.0 Off tile can heat the room it turns off. In `timed` mode, Auto or Heat with the recorded number starts an override of it | Correction, points 1 and 2. Missing from my brief. Reproduced on 3.13.2: Off with 21° sends Off, then an override of 21° |
| 2. The number a tile showed, sent back without a mode, counts as a choice | Not a fault. In an Off room it is kept for the next Heat (decision 6) and nothing heats. In a room on its schedule any temperature alone is held; there the old 5° was held too. My brief's line "not remembered until Heat holds it" leaves out a client that sends the number back. Whether one does is for row G, point 5 |
| 3. Four sentences are not exact | Correction, points 3 and 4 |
| 4. A room held at its minimum shows another temperature once it is Off | Not a fault: Heat never holds the minimum (decision 27), and the tile shows what Heat holds (34) |
| 5. HomeKit's range is set only when a tile is set up, so after a maximum is raised in Warmup the tile can stop at the old one until a restart | Older than this row and not made worse by it. For the overseer: a row of its own, not needed for 4.0 |
| 6. An automation that takes a target of 5° as a sign of Off no longer sees it | Correction, point 3 |
| Builder: Heat sent with the tile's number holds that number, although the room was changed in the app within the last poll | Not a fault: a temperature sent with Heat is what was asked for. Whether a tap on Heat in the Home app sends one is not known: point 5 |

# Lead's read of queue row 15

Security read of `8bbd804`, built by Sonnet: **accepted.** The code needs no change. The [correction](#leads-brief-of-queue-row-15s-correction) is texts only.

| Question | Found |
|---|---|
| Does it send anything, or change what is sent? | No. I ran 3000 random runs on the code before and after, with the same seeds. What was sent and when, what callers were told, what each room was left with, the kept temperatures, the history entries and the log are identical |
| Can showing a number set it? | No. The plugin only reports the value, which does not reach the handler of a change |
| Is there one rule for what Heat holds? | Yes. The tile asks `decide()`, whose code is unchanged |
| Are other tiles untouched? | Yes: `timed` mode, Frost Protection, Vacation and every room that is not Off |
| Do the tests notice a slip? | I broke the change in seven ways, and all seven were noticed |

The gate: 914 passed, 5 skipped, lint and smoke green.

**Not verified:** a real Home app, and what it sends when Heat is tapped on an Off tile.

# Lead's brief of queue row 15's correction

Small, texts and comments only: README, CHANGELOG, `QA_TESTS.md`, and comments in `src/index.js` and `src/lib/hold.js`. No line of code changes.

1. **Going back to 3.x.** README ("The 4.0 beta" and "Upgrading from 3.x") and the "Going back" item of the CHANGELOG say: a scene saved in 4.0 from the tile of an Off room carries a real temperature. In 3.x a scene that turns the room Off and carries a temperature can turn the heating on for `duration` minutes. Save such scenes again after going back, or delete them.
2. **Changing to `timed`.** README, where it tells how to keep changes timed: a scene with Heat or Auto that was saved from such a tile starts an override at the number it recorded.
3. **README, "Nothing heats differently".** Say instead that the room stays Off, that a scene with Heat saved from the tile holds the number it recorded, and that an automation which took a target of 5° as a sign of Off should look at the mode.
4. **What is recorded and raised.** The Eve history records Warmup's target raised to the room's minimum, as before: 5° where Warmup says 0. CHANGELOG and the comment in `pushRoomState` say that. The comment in `decide()` does not claim that the plugin raised every minimum a tile shows, as Warmup can report the minimum itself.
5. **`QA_TESTS.md`, two notes for the log:** when only Heat is tapped on an Off tile, whether a temperature arrives too; and in the item on the Off scene, how far apart the two arrive, and whether the scene's number is on the tile afterwards.

**Evidence owed:** lint and the whole suite. **Read by** the overseer. I do not read it again unless code changes.

---

# Lead's read of the release

Security read of everything from `origin/main` (`3232791`) to `c7a2ebf`, on 2026-12-23, for a release straight to `latest` ([decision 36](../decisions.md)).

**The code does not block the tag. Two things do:**

1. **The release texts describe a beta.** One sentence would mislead: the README's way back to 3.x installs `@latest`, which will be 4.0.0. The changes are [listed below](#texts-to-change-for-no-beta).
2. **Nobody has seen a held temperature heat a room, or last longer than `duration`.** This is what every upgrading install does by default. The longest hold on record was watched for a few minutes, below the room's temperature. A beta would have shown it. Without one, I advise seeing it once on the host before the tag: the first item of [QA section 5c](../../QA_TESTS.md#5c-new-in-40-what-only-a-real-host-can-show), one room, a little over an hour. Whether to wait for it is the owner's choice.

## What was checked

| Question | Result |
|---|---|
| Were the pieces ever tried together? | Not before this read. 1,020 random runs now have been, with the real client against the simulated Warmup: holds, scenes, both switches, the Screen light, both levels, the lock, rooms added and removed, changes from outside, failures and restarts, in both modes. None ended wrong. 420 of them used a stricter version of the check |
| Would that check notice a fault? | Four of five faults put in on purpose were noticed. The fifth, showing old readings, was not; a test of its own shows it, and nine of the project's tests fail with it |
| Upgrading from 3.13.2 | Simulated with rooms on schedule, Off, held and on an override: the same tiles and names, nothing sent, no warning. Only the Off tile's number changes, in `permanent` mode |
| Going back to 3.13.2 | The same tiles, nothing sent, no errors. A held room stays held, as the texts say |
| Package | 18 files, the same code as the folder. A dry run of `4.0.0` goes to `latest`. No private data, no notes or tools |
| Publishing jobs | Unchanged since [row 17's correction](#leads-brief-of-queue-row-17s-correction). The three pins still match their versions. CI passed with them (`77b99d8`) |
| Gate | Lint and smoke pass; 914 tests passed, 5 skipped. No known vulnerabilities, development tools included |
| Live | The four read-only tests passed on the host at `54e047e`, as the overseer reports. The one that changes a room was skipped |
| Private data in the public files | No email address, token, key or session link in the files. Two things are on GitHub already: two pushed commit messages carry session links (queue row 29), and an old entry in the QA_TESTS release log names real rooms, on `main` since before this release |

**Limits.** The simulated Warmup does what we assume Warmup does. The simulated Homebridge is not HAP: this read did not run the plugin on a real Homebridge 1.6 or 2.x. Going by the build on the host, a real start works.

## One finding across the pieces

**Vacation Mode off is always sent, even with no room on Vacation.** Frost Protection off asks first; Vacation off does not. 3.13.2 did the same, but there a change lasted an hour, and now a hold is meant to stay. A morning scene that contains "Vacation Mode off" sends `cancelHoliday` for the whole house each time. What Warmup then does with held and Off rooms is unknown. If it returns them to their schedule, such a scene ends every hold and can start heating Off rooms.

- It does not block the tag: the request is not new, and nothing shows that it does harm.
- **Evidence owed, from the owner, whole house:** with no Vacation on, one room held and the others noted, turn Vacation Mode off from a scene and see whether any room changes. Put the rooms back if so.
- If rooms change, Vacation off needs the same question first as Frost Protection off: a correction row, before the tag. If none do, nothing is needed.

## What stays unproven on a real account

| Unproven | What it could do to an upgrading user |
|---|---|
| A hold that heats, and lasts | The main feature would not do what the texts say. See point 2 at the top |
| The room query on other accounts: it now asks everyone for `comfortTemp` | If Warmup refused the field, the plugin would find no rooms at all. Unlikely: the field is in the schema and works on the one account tried |
| Whether a scene arrives as one request | Off with a temperature is covered up to 300 ms apart. Auto with a temperature that comes later could start a hold that stays |
| The name `anti_frost` | The Frost Protection switch would go back to Off by itself, and after a restart its Off would send nothing. The texts say what to do |
| What rooms do after Frost Protection or Vacation | Holds end, and Off rooms can start heating after Frost Protection off. The texts say so for Frost Protection |
| Child lock, Screen light and levels on other models | The command may be ignored. The light and the levels are off by default, and the texts say it |

## What going without a beta changes

- **The first run of the publishing jobs is the real release.** If `publish` fails and the version is not on npm, no user is affected: follow the table in [CLAUDE.md](../../CLAUDE.md#release-maintainer).
- **4.0.0 reaches everyone who updates, and cannot be replaced.** For a bad release the way out is 4.0.1. Until that is out, the owner can point new installs back with `npm dist-tag add homebridge-warmup4ie-v2@3.13.2 latest`, from a signed-in npm account. It does not move anyone who has updated. Not tried here.
- **Nobody outside this account will have tried 4.0.** Other models, other accounts and other people's scenes come first with the release, so the CHANGELOG's list "Not yet seen on a real thermostat or account" has to stay, less whatever the host checks settle.

## Texts to change for no beta

| Where | Change |
|---|---|
| README, "The 4.0 beta" | Remove the section. Move its second paragraph to "Upgrading from 3.x" as the way back, with `@3.13.2` in place of `@latest`, and drop its last sentence, about the `beta` channel. The warnings about scenes and the Screen light are already in that section: say each once |
| CHANGELOG, heading | `[4.0.0]`, dated the day of the tag |
| CHANGELOG, intro | Not "the first beta", no `@beta`. Keep that parts have not been tried on a real thermostat or account, and where they are listed |
| QA_TESTS, section 0 | Drop the note about a beta's heading |
| QA_TESTS, section 5c | "before the final release" becomes "before the tag". Add the Vacation Mode check above |
| QA_TESTS, section 8 | "After the tag": `latest` is `4.0.0`, there is no `beta`, the GitHub release is not marked "Pre-release", and the two switch tiles show `4.0.0` |
| CLAUDE.md, "Beta releases" | Say that 4.0.0 goes out with `npm version major` and no beta. Keep the commands as the way to make a beta of a later version, without the 4.0 rows and the 4.0 heading advice |
| ROADMAP, "A beta, then 4.0" | 4.0 directly |

The workflow stays as it is: its beta handling does nothing for `4.0.0`, and a change would make the first run less proven.

## Order up to the tag

1. The texts, read by the overseer.
2. The host checks: the hold that heats, and Vacation Mode off. The rest of section 5c as the owner chooses; what is not run stays in the CHANGELOG's list.
3. The owner's choice on queue row 29, because the merge brings the two commit messages into `main`.
4. The merge into `main`, and a green CI run there.
5. The tag ruleset for `v*` in GitHub ([row 17](#leads-brief-of-queue-row-17)). GitHub lists none today.
6. The CHANGELOG date, `npm version major`, and the owner's word for the tag.

# The CTO's read

Asked for by the owner. Read at `39b3a65`, plus the Lead's plan above as first filed. Filed as sent, except that a closing relay of the owner's words is left to the local log.

**Verdict.** The design is sound and the Lead's plan has the right shape (A, B, C in order; D conditional). Nothing blocks rows A and B. Before row C is briefed, three things should change (F4, F5, F6). Before the owner runs the probe, two small probe changes are worth making (F4, F10). On the questions it agrees with the Lead on 2, 3 and 4 and on both readings; on question 1 it differs on timing, not direction.

**How this was checked.** Code read in full, nothing executed: `src/index.js`, `src/lib/warmup4ie.js`, `src/lib/state.js`, `tools/probe-hold.js`, the research notes. Schema re-opened at the pinned commit (`ce0e04c`, lines 2306–2470 and 935–985). No number here is a measurement.

## Findings

- **F1.** `deviceFixed` takes an optional temperature (schema 2443–2453: `temperature: Int`, where `deviceOverride` has `Int!`). "Fixed mode at the room's stored temperature" is therefore a valid call. Schema only.
- **F2.** `RoomMode` is `undefined | program | fixed`. Off, frost and holiday exist only as `runMode`. Warmup has nowhere to keep "this room was Off" underneath frost, so option 1c needs the plugin's own memory. Option 1b can be read back only if `roomMode` stays `fixed` under `anti_frost`, which nobody has observed.
- **F3.** The schema has `turnOn`, `turnOff`, `cancelOverride` and `setRoomMode`, none used by the plugin. `turnOn` may be Warmup's own "leave frost or Off and return to what the room was"; if so, 1b is one call. A candidate for the frost and vacation check.
- **F4.** A missing room id widens a per-room write to the whole location: `src/lib/warmup4ie.js:113-115` and the probe's `M_FIXED` declare `$rid: Int`, an omitted `rid` is location-wide, and `JSON.stringify` drops an undefined variable. With `deviceFixed` that means every room held at one temperature. No path produces an undefined room id today. Declare `$rid: Int!` in the new document; changing the three existing documents is a wire change needing the live test at row G. The probe should send the document the plugin will ship.
- **F5.** "Last chosen is the newest of three" cannot be computed: `fixedTemp` carries no time. Make it a precedence: a temperature in the same request, then a running override's, then one remembered under 2b, then `fixedTemp`.
- **F6.** Option 3a's fallback ("resume the schedule") is the 3.13.2 fault again, for the rooms most likely to hit it: a room never in fixed mode is where `fixedTemp` is likeliest to be empty. Whether it bites depends on what the read-only probe prints.
- **F7.** Off wins: confirmed by reading (Off is sent at once, a temperature waits 300 ms). The Lead's reproduction was not re-run.
- **F8.** Heat's no-op test reads state up to `refresh` seconds old, so in 3.13.2 Heat tapped shortly after a temperature change cancels that override. "Last mode the plugin successfully sent" covers it; it deserves its own test in row C.
- **F9.** The location switches write outside the per-room queue and outside row A's stale-reading guard. If question 1 is answered 1a, row D shrinks to documentation and nobody owns this: a switch tap should then also trigger row A's refresh.
- **F10.** The probe does not time the read-back. Add it before the run, or row A's 2 s stays a guess until row G.
- **F11.** An unknown `holdMode` falling to `permanent` means a mistyped "Timed" lands on the mode that never stops heating. Match trimmed and case-insensitive.

## The questions

1. **Frost Protection off and holds.** Pick 1a in 4.0, and 1b as its own row after the frost and vacation check: row D is the only row resting on behaviour nobody has observed, and 1a loses nothing against 3.13.2. Vacation: off sends `cancelHoliday` only; since Warmup keeps `roomMode` apart from `runMode`, a held room may well come back held, so the two switches may already differ. Not knowable without hardware. Under 1a, add no `deviceProgram` after `cancelHoliday`; document what the check shows.
2. **A temperature alone on an Off room.** Pick 2b. Keep the remembered temperature in memory only; if showing it proves messy, fall back to "stays Off, temperature dropped", never 2a. State in the README that "set to 21" on an Off room no longer heats. Not checked: what Siri sends.
3. **Heat before any temperature was chosen.** Pick 3a, decided after the probe's `fixedTemp` numbers (F6). If never-held rooms carry no usable value, the fallback is the owner's choice between the temperature on the tile (which can be the setback) and a configured value; the CTO would pick the tile's.
4. **Auto with a temperature.** Pick 4a. If the two arrive as separate requests, the temperature alone starts a hold; row G's scene evidence shows whether Apple Home splits them.

**Readings.** Heat on a timed override becomes a permanent hold: agreed. `timed` is 3.x unchanged: agreed, but CLAUDE.md's list of faults to fix should say "in permanent mode".

**Not checked.** Nothing was run. The probe's restore logic and its test were not reviewed. The HAP-NodeJS claims in the briefs were not opened. The openHAB and Home Assistant sources were not re-opened. Nothing on hardware. Display settings were outside this read.

---

# Overseer's check of the CTO's read

| Finding | Result |
|---|---|
| F1, F2, F3 | Held: re-opened the schema at the pinned commit. F3: the mutations exist; what `turnOn` does is unobserved |
| F4 | Held: `$rid: Int` at those lines and in the probe; `rid` is optional in the schema |
| F5 | Held as reasoning. Take the precedence order |
| F6 | Open until the probe prints `fixedTemp` |
| F7, F8, F9 | Held by reading the handlers |
| F10 | Held: the probe logs the "after" state without a time, and polls every 5 s |
| F11 | Taken for row C |

**Taken:** F4, F5, F8, F11 into row C; F9 into row D; F4 (probe side) and F10 as a probe row; `turnOn` into the frost and vacation check.

**Owner's answers, 2026-12-22:** question 1: 1a in 4.0, 1b later after the check. Question 2: 2b. Question 4: 4a. Heat on a timed override makes a permanent hold. Question 3 waits for the probe.

**Not covered by those answers:** whether decision 6 also applies to a room under Frost Protection or Vacation, which HomeKit shows as Off. The question as put named only a room that is Off. It went to the owner with question 3 and is answered: yes, the same as Off (decision 11). Decisions 6 and 7 apply in `permanent` mode; `timed` stays 3.x.

---

# Read-only probe, 2026-12-22

Run by the CTO at the owner's word on the Homebridge host, at `3ca7789`; nothing was written to the account. Six rooms, lettered here; the full output is kept locally. Temperatures in tenths of °C.

| Room | runMode / roomMode | targetTemp | fixedTemp | overrideTemp / Dur | comfortTemp | setbackTemp |
|---|---|---|---|---|---|---|
| A | off / program | 0 | 0 | 255 / 0 | 200 | 160 |
| B | fixed / fixed | 200 | 200 | 0 / 0 | 200 | 160 |
| C | off / program | 0 | 0 | 0 / 0 | 200 | 160 |
| D | off / program | 0 | 0 | 50 / 0 | 200 | 160 |
| E | off / program | 0 | 0 | 215 / 0 | 200 | 160 |
| F | schedule / program | 190 | 190 | 0 / 0 | 200 | 190 |

What the CTO draws from it:

1. The 5 °C on tiles is the plugin's clamp of a 0 target, not the setback.
2. `fixedTemp` is not a stored last choice: it equals `targetTemp` and is 0 on Off rooms, so option 3a would resume the schedule on four of six rooms (F6). The write test must show what `fixedTemp` reads after a hold is released; if it follows the target, the plugin has to keep the chosen temperature itself.
3. The tile's temperature is not a safe fallback for an Off room; that part of question 3 is withdrawn.
4. `comfortTemp` is a real per-room value (200 everywhere). `overrideTemp` outlives an override, but one room holds 50, which a scene replaying a clamped tile would send; not to be built on.
5. The schedule read format is seven objects, one per day, each with `start`, `end` and `temp` periods as strings. The device's time zone field is empty.
6. Probe faults for queue row 6: a rejected query prints the start of the raw response, which includes location and room ids (the schedule query returned HTTP 409); and nothing tests an override running out.

**Overseer's check:** the table matches the saved output; the clamp is in `effectiveTargetTemp`; the raw-response print is in the probe's error path. `comfortTemp` in the app and whether it can be empty are unknown.

**Question 3** is being put to the owner by the CTO with these options: **A (CTO's pick)** a temperature remembered this session, then a running override's, then `fixedTemp` if in range, then `comfortTemp` if in range, else resume the schedule and log; **B** a new setting, default 21 °C; **C** resume the schedule.

---

# Read of row B and its correction, 2026-12-22

By a fresh Claude Opus session that did not build it, on the tree committed as `43a8499` (before one test and two comment lines were added). **Code read: accepted. Security read: accepted.**

- **Ran:** the gate; random and exhaustive interleavings against a model written from the briefs, with no mismatch and no unanswered caller; real HAP-NodeJS 2.4.0 over HTTP and 0.11.0 by direct call; the new tests against older code.
- **Added after the read:** a test that a second Off starts the 300 ms again (the code was right and nothing covered it).
- **Older behaviour noted, for row C:** Heat alone soon after Off can do nothing and still report success, because the handler trusts the last reading. 3.13.2 does the same. Row C's brief says whether `timed` mode fixes it too.
- **Older behaviour noted, for queue row 16:** a temperature handed over after shutdown is still sent. Homebridge takes the bridge down first, so HomeKit cannot trigger it.
- **Security:** the row only withholds writes; no new write, query or log above debug level; the published package is unchanged in contents.
- **Still owed:** what Apple Home and Siri really send (queue row 14) and the scene check on a real host (row G). The main open question is the 300 ms.

---

# Read of queue rows 6 and 12, 2026-12-22

By a fresh Claude Opus session that did not build them. Blocked twice (a restore reported as done when the room was not as it started; a room changed that could not be put back; a permanent hold underneath not checked), then **accepted** as committed in `4f39078` and the commit after it. Everything was run offline against a simulated Warmup; the command line, real delays and hardware were not exercised.

**Known and accepted:** the script can still report a restore as done when three things coincide: Warmup takes about a minute to show changes, Ctrl-C comes before the script has seen that delay, and one of the restore's writes is lost (10 of about 17,000 simulated runs). Before the first "read back after" line, do not interrupt; after any interrupted run, check the room in the MyHeating app a few minutes later.

**Not covered by a test:** the wait cap between restore steps, the later deadline for a second attempt, and an override that runs out just before it is sent.

---

# Read of queue row 13, 2026-12-22

By a fresh Claude Opus session that did not build it: **accepted**, no faults, no mends. Publish commands were run with `--dry-run` only and without credentials; the two expressions and the release action were checked from their sources.

**Security read** (lead engineer, `930cc1d`): accepted, no findings, nothing to mend before a push. Checked against the brief and npm's own source; publish commands with `--dry-run` only. It adds that a stable version with a hyphen in its build metadata would go out on `beta` and use up that number (`npm version major` never makes one), and it opened queue row 17.

**Still owed:** only the first beta tag proves the workflow on GitHub. After it, `beta` holds the beta, `latest` is unchanged and the release says "Pre-release".

**Notes:** every version with a hyphen goes to `beta`, release candidates included. The `beta` channel stays on the last beta after the final release, which moves only `latest` (queue row 10).

**Not verified:** the OIDC sign-in with `--tag`, a real upload, and the trusted-publisher settings on npmjs.com.

---

# Write test, 2026-12-22

One room, on the Homebridge host, run by the overseer at the owner's word for this run, with the owner at the wall thermostat. The room was Off before and after (**restored: yes**). The full output is kept locally.

| Probe line | Result |
|---|---|
| Permanent hold (`deviceFixed`) | **Works** in Warmup: `runMode` and `roomMode` `fixed`, override minutes 0. The wall thermostat did not show the held 19 °C: **it showed the room's 21 °C** (the owner, after the run), so nothing on the panel contradicted the hold |
| Read-back timing | A hold and an override showed in a request sent about 1.5 s after the write was accepted, not in one sent at once. A release showed its mode within 0.4 s, but `targetTemp` took about 10 s more to move to the schedule's temperature |
| Brightness, active and standby | Both work and both reach the screen |
| Changes made on the thermostat | Brightness set back on the device showed in Warmup within about a minute |
| Child lock, as shipped | **Rejected**, HTTP 409: `deviceAdvanced` needs a sub-selection. The same query with `{ id }` is accepted (current value re-sent, so whether the panel locks was not tested) |
| Release (`deviceProgram`) | Back to the schedule. `fixedTemp` kept the held value, also after the room was set to Off again |
| A 2-minute override | Ran out after 2:11, back to the schedule; `overrideTemp` then reads 0. `overrideDur` still read 2 at 1:49, so here it did not count down |
| Not put back | The stored last override temperature (now 0) and the stored fixed temperature |

**For the plan:** `fixedTemp` outliving Off differs from what the [read-only run](#read-only-probe-2026-12-22) suggested. Row E is a live fault (queue row 18).

---

# Read of queue row 18, 2026-12-22

On branch `fix-child-lock-3.13.3`, from `main`, commit `8a3b3d6`. By a fresh Claude Opus session that did not build it: **accepted**, with a mend of four CHANGELOG lines.

- The 3.7.0 notes say the old query was checked live, and the 3.10.0 notes pass on a user report that one model accepts the command and does not lock. So the brief's "nobody can have seen that" is not established. The builder wrote only what is true today, and the CHANGELOG now repeats the report as unchecked.
- For the lead: whether the README should still name that model, and the two comments in `src/index.js` that do.
- **Owed before the tag, on the owner's Homebridge host:** turn `disableChildLock` off, restart Homebridge, then lock and unlock and watch the panel. Watch too for the tile flipping back at the next poll.

---

# Read of row C, 2026-12-22

Commit `fdc4bb2`, built by Sonnet. By a fresh Claude Opus session that did not build it: **accepted**, with one test added. The whole table matched over a real HAP-NodeJS server (2.4.0 and 0.11.2), with random interleavings against a model of the brief; nothing reached Warmup.

**For the lead to sort:**

1. **Fault, minor.** Room Off, 21 alone; within 300 ms one request brings Heat and the minimum. With Heat listed first it holds 21; with the temperature first, the comfort temperature, and the 21 is lost although its caller was told it succeeded. `handleTargetTemperatureSet` overwrites the waiting value before the minimum is filtered out (point 8).
2. **Heat and the minimum as two separate requests** hold the minimum for good. Decision 19 rests on Apple Home sending both together (queue row 14, row G).
3. **Until row D,** after the Frost switch a temperature alone can take the room out of frost (against decision 11), and Heat in a held room can do nothing. Recording the mode when Warmup accepts the switch would close it. Vacation shares the path.
4. Heat straight after an Off that timed out but had landed sends nothing, as point 4 of the brief has it.
5. A restart within seconds of changing one hold to another can keep the older temperature.
6. A temperature sent to a room changed in the Warmup app since the last poll can be kept and then replaced by the app's hold.
7. **A question decision 19 does not answer:** a room under Frost Protection may show a value other than the minimum, and a scene with Heat would hold it. What the tile shows there has not been observed.

**The builder's interpretations to note:** a Heat that sends nothing now waits its turn and triggers the read-back; a reading's hold is taken from `targetTemp` and recorded in both modes; Heat then a temperature as two requests is two writes.

**Owed:** a live test of `comfortTemp` in the query and of `deviceFixed` with an operation name; the row G hardware list; `QA_TESTS.md` still describes 3.x (row F).

**Host check, 2026-12-22:** the owner locked and unlocked a thermostat from HomeKit on the Homebridge host running this build, and reported that both worked. The log showed no child-lock error. The lead's security read of `8a3b3d6` was accepted, with the README sentence it asked for added in the next commit.

