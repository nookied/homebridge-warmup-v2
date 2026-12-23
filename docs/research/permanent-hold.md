# Research: permanent hold and display settings

Researched 2026-12-22 against v3.13.2, before the build; what has since been seen on hardware is in [CLAUDE.md](../../CLAUDE.md#planned-40-permanent-hold-agreed-2026-12-22-not-built-yet). **Nothing here has been tested on a real
thermostat yet**; `tools/probe-hold.js` exists to do that (see [Next step](#next-step)).

## The problem

After a temperature change in HomeKit, the thermostat later switches itself to
Auto and 5 °C.

- **Auto is by design.** Every change is sent as `deviceOverride` for `duration`
  minutes (default 60). When it ends, Warmup resumes the schedule, which the
  plugin shows as Auto.
- **Corrected 2026-12-22 after a read-only hardware run.** This section first said
  Warmup reports the 5 °C, probably as the setback temperature. It does not: an
  Off room reports a target of 0, and the plugin's `effectiveTargetTemp` raises
  that to the device minimum (5 °C). Setback read 16 °C on five rooms and 19 °C
  on one. The run did not catch a room that showed Auto and 5 °C together.

## Faults in the current write path

Reproduced offline by calling the real `src/index.js` handlers with a stubbed client.

| HomeKit sends | Plugin sends | Problem |
|---|---|---|
| Heat (room on schedule) | `deviceProgram` | Goes straight back to Auto |
| Off + 21° together | `deviceOff`, then `deviceOverride 21` | Can turn heating back on |
| Heat + 22° together | `deviceProgram`, then `deviceOverride 22` | Two writes, and still timed |
| 22° (room in `fixed`) | `deviceOverride 22` | Permanent setting becomes temporary |

There is also no refresh after a write, so the tile can show the old mode for up
to one `refresh` interval. Not established: whether Apple Home really sends a
temperature along with Off. A Hubitat thread reports scenes sending both values
in random order, so the plugin should not depend on it.

## What the API offers

From the introspected schema. "Accepted by the schema" is not "works" (working rule 2).

| Need | Operation | Evidence |
|---|---|---|
| Permanent hold | `deviceFixed(lid, rid, temperature)` | openHAB's binding ships it. Home Assistant gets the same effect through REST `setProgramme` / `roomMode: "fixed"` |
| Timed change | `deviceOverride(..., minutes)`, 0–1440 | Used today |
| Resume schedule | `deviceProgram(lid, rid)` | Used today |
| Read / write setback | `parameters.setbackTemp` / `deviceAdvanced(setback:)` | Schema only |
| Read / write schedule | `Room.schedule` / `deviceSchedule(schedule:)` | Schema only. The write format is documented as `{"<0-6, 0=Sunday>":[{"start":"HH:MM","end":"HH:MM","temp":<tenths>}]}`; the read format is unknown |
| Device time zone | `Thermostat4iE.timezone` | Schema only |

### How comparable plugins behave

| Plugin | Temperature change | Heat | Auto |
|---|---|---|---|
| Home Assistant `ha-warmup` | Permanent; timed override is a separate action | Fixed mode | Schedule |
| `homebridge-warmup-wifi-thermostats` 0.1.0 | Timed on schedule, permanent if already fixed | Fixed mode | Schedule |
| `homebridge-evohome` 1.0.2 | `setpointMode`: until next switchpoint (default) or permanent | Shown while an override is active | Schedule |

## Display settings

| Setting | In the API? |
|---|---|
| Active brightness, 0–10 | Yes. Reads returned real values in the 2026-08-28 survey (`4`, and `10` on one device). Writes untested |
| Standby brightness, 0–10 | Yes, untested |
| Background (`light`, `dark`, `pure_black`, `user_uploaded`) | Yes, untested |
| Home screen style | Yes, untested |
| Night brightness | No. Not in the schema, and the live API listed only the two brightness fields above on 2026-12-22 (`tools/probe-screen.js`), although the 6iE and Element have it on the device |
| Contrast | No such field |

- The mutation says `brightnessStandby`; the readable field is `brightnessStdby`.
- An accepted write may do nothing. The README says the Element accepts child
  lock and ignores it, but the plugin's lock command is refused as shipped
  (write test, 2026-12-22), so that claim is unverified.
- HomeKit has no thermostat-brightness characteristic. The only route is a
  dimmable light, which "turn off all the lights" would also affect. If built, it
  should be opt-in. ROADMAP currently lists this as won't-fix.
- No other route was found. Only the 7iE supports Matter, and nothing found says
  it exposes display settings that way.

## Side finding: child-lock query

`GQL_DEVICE_ADVANCED_LOCK` fails validation against the published schema:
`deviceAdvanced` returns `Room`, so it needs a sub-selection such as `{ id }`.
Every other query the plugin sends validates. The v3.7.0 changelog records the
query as live-tested, so the gateway may be lenient or may have changed since.

## Decision and proposal

**Agreed:** `holdMode`, `permanent` by default or `timed` for 3.x behaviour,
released as **4.0** because automations that rely on heating stopping after an
hour would otherwise keep heating.

1. Temperature change → `deviceFixed`, until Auto or Off.
2. Heat → hold the last temperature the user chose, never the setback.
3. Auto → `deviceProgram`. Off → `deviceOff`, winning over a temperature sent with it.
4. Combine mode and temperature arriving together into one write, then refresh.
5. Later: "until next heating period", once schedule format and time zone are known.

**Still open:**
- What Heat should do before the user has ever chosen a temperature.
- Whether `deviceFixed` changes the underlying `roomMode`. If so, Off after a hold
  may later resume the hold rather than the schedule.
- Whether to offer display brightness at all.

## Next step

Run the probe on a machine that can reach Warmup, then record the results here:

```bash
node tools/probe-hold.js                        # read-only
node tools/probe-hold.js --write --room "Hall"  # tests one room, then restores it
```

It answers: does `deviceFixed` stick; what are the setback and schedule; do
brightness writes reach the panel; is the child-lock query accepted.

## Sources

**Read directly**
- [`jondarrer/warmup-api`](https://github.com/jondarrer/warmup-api/tree/ce0e04ce4da39e0a591d2ff573f4b60bc2c791bf) — schema
- [openHAB Warmup binding](https://github.com/openhab/openhab-addons/tree/1ca8531e6b2aad967bdb2b914076344295514c32/bundles/org.openhab.binding.warmup)
- [`ha-warmup/warmup`](https://github.com/ha-warmup/warmup/tree/2a1ecbb3f3483795135456c04e097de26a6e95a9)
- npm: [`homebridge-evohome`](https://www.npmjs.com/package/homebridge-evohome) 1.0.2, [`homebridge-warmup-wifi-thermostats`](https://www.npmjs.com/package/homebridge-warmup-wifi-thermostats) 0.1.0

**Seen only as search summaries, not opened** (the host was unreachable or the page was not fetched)
- [6iE manual](https://www.warmup.co.uk/wp-content/uploads/Warmup-6iE-IM.pdf) and [4iE manual](https://www.warmup.co.uk/wp-content/uploads/4iE-Installation-Manual-1.pdf) — setback
- [6iE brightness](https://www.warmup.co.uk/underfloor-heating/questions/programming/can-i-adjust-the-6ies-brightness), [Element brightness](https://www.warmup.co.uk/underfloor-heating/questions/programming/how-do-i-adjust-the-brightness-on-the-element-wifi-thermostat)
- [Warmup and Matter](https://www.warmup.com/warmupedia/questions/warmup-matter)
- [Hubitat: scene write order](https://community.hubitat.com/t/homekit-bridge-scene-sends-both-targettemperature-and-heatingthreshold-as-setheatingsetpoint-in-random-order/167255)
