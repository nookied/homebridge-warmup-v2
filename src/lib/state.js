'use strict';

// Pure mappings from Warmup `room` payloads to HAP HeatingCoolingState values,
// and the time left on an override. Extracted so unit tests can exercise them
// without spinning up HAP-NodeJS. Numeric values are HAP characteristic values:
//   CurrentHeatingCoolingState: 0=OFF, 1=HEAT, 2=COOL  (we only emit 0 and 1)
//   TargetHeatingCoolingState:  0=OFF, 1=HEAT, 2=COOL, 3=AUTO  (we only emit 0, 1, 3)
//
// `runMode` enum (per the GraphQL schema): not_set | off | schedule | override
//                                          | fixed | anti_frost | holiday |
//                                          | fil_pilote | gradual | relay | previous

function deriveCurrentHeatingState(room) {
  // No thermostat paired to this Room — there is no relay to be closed, so
  // reporting HEAT (which the temp-delta fallback below would do, since a
  // Room still carries currentTemp/targetTemp) would be a fiction.
  if (room.hasThermostat === false) return 0;
  // OFF only when the device is genuinely off — even when heating to a low
  // setpoint (`anti_frost`, `holiday`), the relay can still be active.
  if (room.runMode === 'off') return 0;
  // Real relay state from `Thermostat4iE.parameters.outputStatus` is the
  // most accurate signal. Fall back to the temp delta when it's not in the
  // payload (older API responses, or rooms without a thermostat object).
  if (typeof room.outputStatus === 'number') {
    return room.outputStatus !== 0 ? 1 : 0;
  }
  return room.currentTemp < room.targetTemp ? 1 : 0;
}

function deriveTargetHeatingState(room) {
  switch (room.runMode) {
    case 'off':
    case 'holiday':       // Location-wide vacation mode — user expectation: "off"
    case 'anti_frost':    // Frost protection — passive, low setpoint
      return 0;           // OFF
    case 'fixed':
    case 'override':
      return 1;           // HEAT (user-set fixed temperature)
    case 'schedule':
    case 'gradual':       // Early-start ramp-up to the next scheduled slot
      return 3;           // AUTO
    default:
      // Includes `not_set`, `fil_pilote`, `relay`, `previous` — rare modes
      // we have no real signal on. HEAT is the safe fallback (better than
      // showing OFF when heating is actually happening).
      return 1;
  }
}

// The time left on an override. Warmup's `overrideDur` was not seen to count
// down, but it may, or may move now and then, so the plugin counts from when the
// number last changed. What it keeps about the running override:
//
//   startedAt    time of day the count began, in ms, so a restart can go on
//   minutes      the minutes Warmup reported last
//   temperature  the override temperature, in tenths of °C
//
// The time left is `minutes` less the time since `startedAt`, from 0 to
// `minutes`. A new count starts when the minutes or the temperature differ from
// the last reading, up or down, and after a reading that showed no override. One
// missing from a reading counts as unchanged. Known limits: an override started
// in the Warmup app counts from the first reading that shows it, and an identical
// one started again goes unnoticed unless one of those changes is seen.
function startCountdown(minutes, temperature, now) {
  return { startedAt: now, minutes, temperature };
}

// What to keep after a reading of the room, and the seconds left.
function readCountdown(kept, room, now) {
  if (room.runMode !== 'override') return { countdown: undefined, seconds: 0 };
  const minutes = room.overrideDur ?? kept?.minutes ?? 0;
  const temperature = room.overrideTemp ?? kept?.temperature;
  const isNew = !kept || minutes !== kept.minutes || temperature !== kept.temperature;
  const countdown = isNew ? startCountdown(minutes, temperature, now) : kept;
  const counted = minutes * 60 - (now - countdown.startedAt) / 1000;
  return { countdown, seconds: Math.max(0, Math.round(Math.min(minutes * 60, counted))) };
}

module.exports = { deriveCurrentHeatingState, deriveTargetHeatingState, startCountdown, readCountdown };
