# Package: 4.0 permanent hold

Queue row 2. Rests on [decision 1](../decisions.md), the [agreed design](../../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet) and the [research](../../docs/research/permanent-hold.md). Read at `39b3a65`.

- [Lead's plan](#leads-plan): rows, the owner's answers, what the hardware probe decides
- [Lead's brief of row A](#leads-brief-of-row-a): refresh after a write
- [Lead's brief of row B](#leads-brief-of-row-b): Off wins
- [Lead's sorting of the re-read of row B](#leads-sorting-of-the-re-read-of-row-b), and [the correction's brief](#leads-brief-of-row-bs-correction): one record of unsent temperatures
- [Lead's sorting of queue row 16](#leads-sorting-of-queue-row-16): changes still sent when Homebridge stops, with the owner's choice and [a brief](#leads-brief-of-queue-row-16)
- [Lead's brief of queue row 13](#leads-brief-of-queue-row-13): a beta channel in the release workflow
- [Lead's brief of row A2](#leads-brief-of-row-a2): readings taken just after a write
- [Lead's brief of row C](#leads-brief-of-row-c): the permanent hold
- [Lead's read of row C](#leads-read-of-row-c), [the sorting](#leads-sorting-of-the-read-of-row-c) and [the correction's brief](#leads-brief-of-row-cs-correction)
- [Lead's brief of row D](#leads-brief-of-row-d): Frost Protection and Vacation
- [Lead's brief of row F](#leads-brief-of-row-f): release text and QA checklist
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
| D | Frost Protection and Vacation: a switch tap counts for every room at once, and the README says that holds end with Frost Protection | Hard to undo (3, 4) | C and [its correction](#leads-brief-of-row-cs-correction) | [Below](#leads-brief-of-row-d) |
| E | Child lock: every command is refused today, because the query lacks its sub-selection (queue row 18) | Hard to undo (4) | The owner's choice of release | [Below](#leads-brief-of-queue-row-18) |
| F | Release text: CHANGELOG entry, README, QA checklist | Small | C2, and 3.13.3 merged into `research` | [Below](#leads-brief-of-row-f) |
| G | QA checklist on a real Homebridge host, then the lead's security read of the whole push, then a beta before the final release ([decision 9](../decisions.md)) | Gate | F, and the release workflow change (queue row 13) | — |

Status and order are in [the queue](../queue.md).

One writer at a time: A, B, A2, C, D and C2 all change `src/index.js`, so they run in that order. E touches only the client and texts and can go at any point.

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

**Decided:** 1a in 4.0 ([decision 5](../decisions.md)). 1b becomes its own piece after 4.0, once the [frost and vacation check](#frost-and-vacation-check) has shown what Warmup does.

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
4. **What the room is doing** is the mode of the last write the plugin had accepted for it, until a reading that is not stale replaces it. A failed write leaves it as it was; the read-back settles it. (Changed for Heat by [the correction](#leads-brief-of-row-cs-correction).)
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
3. **A new start** when the reported minutes go up, when the override temperature changes, or when no override ran in the reading before.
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

Security read of `fdc4bb2`, built by Sonnet: **accepted.** Nothing in it blocks the next row. It should not be released without [the correction](#leads-brief-of-row-cs-correction) and [row D](#leads-brief-of-row-d).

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
| 1. A temperature lost when Heat arrives with the minimum, in one of two orders | Fault, small: [correction](#leads-brief-of-row-cs-correction) |
| 2. Heat and the minimum as two requests hold the minimum | Evidence owed, from the owner: queue row 14 shows whether Apple Home sends them apart. If it does, it goes back to the owner with options |
| 3. Frost Protection or Vacation from the switch is not on record | Fault: [row D](#leads-brief-of-row-d) |
| 4. Heat after an Off that timed out but took effect sends nothing | Fault, and mine: point 4 of the brief asked for it. [Correction](#leads-brief-of-row-cs-correction) |
| 5. A restart within seconds of a new hold may keep the older temperature | Not a fault: once a reading shows the new hold, it replaces the older temperature |
| 6. A change made in the Warmup app since the last poll is not known yet | Not a fault: any polling plugin has this, for at most `refresh` seconds |
| 7. Under Frost Protection a tile may show something other than the minimum | Evidence owed, from the owner at row G: what the tile shows while Frost Protection is on. Decision 19 does not cover another value, so if there is one, the owner chooses |

The builder's three interpretations are right as built.

**Found while checking 3 and 4,** run offline with the real client:

- **A switch tap overtakes changes still queued for a room.** Off, Heat, then Frost Protection last: Frost is sent first and the room ends up held. 3.13.2 also sends the switch at once. Row D.
- **A reading already under way puts the switch back.** Frost Protection is on in Warmup and its switch shows Off until the next reading. Row D.
- **Finding 4 is easier to hit than it reads.** HomeKit gives up after 9 s and the request after 20 s. A Heat tapped in between waits behind Off, is answered with success, sends nothing, and the room stays Off. No Warmup timeout of this kind has been observed.

**Order:** the correction, row D, C2, F, then G. The correction and row D can be one run with two commits.

# Lead's brief of row C's correction

**Two gaps in what Heat does, in `permanent` mode only.** `timed` stays as built. Hard to undo (list items 3 and 4), like the row it corrects.

## Files

`src/index.js`, `test/integration/platform-state.test.js`. No text changes: neither behaviour is described anywhere.

## Held to

1. **Heat takes a temperature that was replaced in the same request.** A room is Off, 21° is still waiting, and one request brings the minimum and Heat. Whichever is listed first, the room is held at 21°. A value replaced by an *earlier* request, as in a slider drag, stays gone.
2. **Heat does not trust "held" after a failed write.** This replaces the last sentence of point 4 in [row C's brief](#leads-brief-of-row-c). If a mode or temperature write to the room failed since the last accepted write or accepted reading, Heat in a held room sends its hold instead of nothing. If the failed write never took effect, that only repeats the hold.
3. A temperature alone after a refused Off still holds, as row C's test 5 has it. A failed child-lock write changes nothing here.

## Tests

Shown failing first:

1. Point 1 in both orders. One order passes today and must keep passing.
2. A held room, Off that fails, Heat queued behind it: one hold at the kept temperature. The same after a failed Auto.

A drag that ends at the minimum, then Heat as a later request, still holds the kept or comfort temperature. That passes today.

## Stop and report

If any existing test has to change. A trial version of this correction and row D together passed all 550 unchanged.

## Evidence owed

The tests failing before and passing after, and the gate.

## Read by

The session that reads row D.

---

# Lead's brief of row D

**Frost Protection and Vacation, tapped in HomeKit, count for every room at once.** Hard to undo (list items 3 and 4): it changes when a whole-house command is sent. Rests on decisions [5, 11 and 15](../decisions.md).

## Why

The two switches write past the rooms' queues and leave no trace in the plugin. Run offline at `fdc4bb2`:

| Done in HomeKit | Today | Wanted |
|---|---|---|
| Frost Protection on, then 21° alone in a room | The room is held at 21° and leaves frost, against decision 11 | The room stays in frost; 21° is kept |
| Frost Protection on, then Heat in a room that was held | Nothing is sent, HomeKit is told it worked | The room is held |
| Off, Heat, then Frost Protection last | Frost is sent first; the room ends up held | Frost is sent last |
| Frost Protection on while a reading is under way | The switch goes back to Off until the next reading | It stays on |

## Files

`src/index.js`, `test/integration/platform-state.test.js`, README, CLAUDE.md, CHANGELOG. Not the client: what is sent stays the same.

## Held to

**The write, in both modes**

1. **A switch write joins the queue of every room.** It starts when the changes already queued have finished, whether they worked or not, and later changes to any room wait for it. Join all queues in one synchronous step, so that two switches tapped together cannot wait for each other.
2. **It is still one request for the whole house,** the same as today. No extra `deviceProgram` after `cancelHoliday`, and nothing per room.
3. **It counts as a write to every room and to both switches,** in one place: readings under way or requested too soon are ignored for them, the 15 s rule for a kept temperature applies, and the two read-backs follow.
4. **A temperature still in its 300 ms wait does not hold the switch up.** It has its turn after the switch. In `permanent` mode it is then kept for the next Heat; in `timed` it goes out, as in 3.x.

**What the rooms are doing afterwards, once Warmup has accepted it**

| Switch | Every room counts as, until a reading replaces it |
|---|---|
| Frost Protection on | `anti_frost` |
| Frost Protection off | `schedule`: that is what the plugin sends |
| Vacation on | `holiday` |
| Vacation off | `holiday`, still. Only Warmup knows what each room returns to. This way Heat always sends something, and a temperature alone cannot switch on a room that was Off |

5. A switch write that fails changes no room's mode. It counts as a failed write to each room, as in [the correction](#leads-brief-of-row-cs-correction).
6. The kept temperature is not touched by either switch.

**A switch tile** follows a reading only if that reading is not too old for the switch itself. A single room being changed must not freeze the switches.

**Texts**

7. README, a short section on the two switches under "Behaviour": both apply to the whole house. Turning Frost Protection off puts every room on its schedule, including rooms that were held or Off; Heat then holds the room's last chosen temperature again. After Vacation, Warmup decides what each room returns to. A temperature alone leaves a room in either mode as it is; Heat or Auto takes that room out. What Warmup does with that Heat or Auto has not been seen on a thermostat, so say what the plugin sends, not more.
8. README, "Upgrading from 3.x": one line saying that a hold ends when Frost Protection is turned off.
9. CHANGELOG: the four rows above as fixes, in plain words. CLAUDE.md: "How it runs" point 7, and the "Not built" paragraph of the 4.0 section.

## A consequence

A switch tap can now wait for a room's change that is still on its way. A request that hangs is given up after 20 s, so Frost Protection can be sent that much later, while HomeKit says "No Response" after 9 s. It is still sent. Without the wait, the older change could undo it. If Homebridge stops meanwhile, the switch write is treated as Off is (decision 15).

## Guards already in the code

Four tests cover the switches: on and off call the right method, the state follows each poll, and two on registration. None covers order, readings under way or the rooms' record. All four passed unchanged in the trial.

## Tests

In `permanent` mode unless named. 1 to 6 are shown failing first; 7 and 8 pass today and must keep passing:

1. The four rows of the table under "Why". Rows 2 to 4 also in `timed`, where Heat in a held room resumes the schedule.
2. A temperature 100 ms before Frost Protection: kept, not sent.
3. Frost Protection on, then off, then Heat straight away in a room that had been held: a hold at the kept temperature.
4. Vacation off, then a temperature alone before the next reading: kept, not sent. Then Heat: a hold at that temperature.
5. Both switches tapped in the same moment, with a room write pending: all three finish, in order.
6. A switch write that fails: the caller gets the error, no room's mode changes, the rooms are read back, and later changes still go out.
7. A room whose slider is being dragged does not stop a reading from updating the switches.
8. One switch hidden, then both: nothing throws, and room changes work.

## Upgrade

No setting, accessory or name changes. Turning a switch on or off sends what it sent in 3.x.

## Not in this row

Restoring holds after Frost Protection (queue row 11). What Vacation leaves behind. What a tile shows under either mode (finding 7, row G).

## Stop and report

- If an existing test has to change.
- If a switch write could be sent twice, or a room's queue could stay blocked after it.

## Evidence owed

- The tests failing before and passing after, and the gate.
- The table under "Why" repeated with the real client and only `fetch` replaced.
- **On hardware, at row G,** together with [row C's list](#owed-at-row-g-for-row-c): what a tile shows while Frost Protection is on, and that Frost Protection off returns the rooms to their schedule. It affects the whole house, so only the owner can run it.

## Read by

A fresh Claude session that did not build it, not Fable. Then the lead's security read, or that session's if Opus builds.

---

# Lead's brief of row F

**The release text of 4.0, and a checklist that matches it.** Small, texts only. It waits for the correction, D and C2, and for 3.13.3 to be merged into `research`, because all of them change the same texts.

## Files

CHANGELOG, README, `QA_TESTS.md`, CLAUDE.md. The roadmap and the queue are the overseer's.

## Held to

1. **CHANGELOG: one entry for 4.0,** above 3.13.3. What changes for someone upgrading comes first: temperatures stay, a temperature alone no longer heats an Off room, Heat no longer follows the schedule, how to keep the old behaviour, and that going back to 3.x does not release held rooms. Then the fixes. The GitHub release shows the whole file, so the top has to stand on its own.
2. **Name and date.** The entry is headed `4.0.0-beta.0` for the first beta, dated the day it is tagged. Later betas add to it, and the final release renames it to `4.0.0`.
3. **Say only what was seen.** The entry names what no thermostat has shown yet, from row G's list as it then stands. A sentence that row G later proves wrong is corrected before the final release.
4. **README, a short paragraph on the beta,** which is removed again at the final release: install `homebridge-warmup4ie-v2@beta`, expect rough edges, report on GitHub. To go back: set held rooms to Auto, then install `@latest`. After 4.0.0 the `beta` name still points at the last beta, so testers move with `@latest`.
5. **Check every 4.0 sentence** in README, `config.schema.json` and CLAUDE.md against the code as it is after C2, and list any that was wrong. A wrong one in the schema is reported, not changed here.
6. **No version number, tag or date is set in this row** beyond the heading. `npm version` does that, at the owner's word.

**`QA_TESTS.md`**

It still describes 3.x. These lines fail on a correct 4.0:

| Section | Says | In 4.0 |
|---|---|---|
| 3 | A slider drag shows an override for `duration` minutes, which then expires | A hold that stays. The override check moves to a short `timed` part |
| 3, 4 | Heat resumes the schedule; Auto is the same as Heat | Heat holds a temperature; Auto resumes the schedule |
| 5 | Set a 5-minute override and wait | Only with `holdMode: "timed"` |
| 6 | Off, Heat, Off, Heat leaves no orphaned override | The last tap counts |

7. Add one 4.0 section with what only a real host can show, taken from [row C's list](#owed-at-row-g-for-row-c), row D's, and the notes in the queue: the Off scene, the scene with Heat, and a held room set to Auto showing the schedule temperature within about 20 s. Mark the steps that affect the whole house. Do not repeat what the offline tests prove.
8. Add the checks after the first beta: `npm view homebridge-warmup4ie-v2 dist-tags` shows `beta` on it and `latest` unchanged, and the GitHub release says "Pre-release".
9. The release log at the end of the file stays as it is.

## Read by

The overseer, as for any small row. Row G is the real test of the checklist.

---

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

