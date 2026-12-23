'use strict';

// What `holdMode: "permanent"` sends for a change from HomeKit: one decision,
// from the mode asked for, the temperature asked for and what the room is doing.
// Pure, like ./state.js, so the whole table can be tested without HomeKit. Every
// temperature here is in tenths of °C.

// Frost Protection and Vacation show as Off in HomeKit and are treated as Off.
function roomState(runMode) {
  switch (runMode) {
    case 'off':
    case 'holiday':
    case 'anti_frost':
      return 'off';
    case 'fixed':
      return 'held';
    case 'override':
      return 'override';
    default:
      return 'schedule';
  }
}

// Whether a temperature the room reports, or one kept for it, may be held. Null
// and a missing bound compare as numbers in JavaScript, hence the first check.
function isInRange(temperature, room) {
  return [temperature, room.minTemp, room.maxTemp].every(Number.isFinite)
    && temperature >= room.minTemp && temperature <= room.maxTemp;
}

// Whether a temperature sent with Heat, or alone to an Off room, counts. At or
// below the room's minimum it was not chosen. A tile can still show the minimum
// without anyone's choice (nothing to hold, `timed` mode, Frost Protection or
// Vacation), a scene saved before 4.0 from an Off tile carries it, and after a
// minimum is raised in Warmup, HomeKit can still send the old one.
function isAboveMinimum(temperature, room) {
  return !(temperature <= room.minTemp);
}

// `mode` is 'off', 'heat', 'auto', or null for a temperature on its own.
// `temperatures` are those asked for with it, oldest first.
// `room` is { runMode, minTemp, maxTemp, overrideTemp, comfortTemp, chosenTemp },
// where chosenTemp is the last temperature chosen for the room.
//
// Returns { write: 'off' | 'schedule' | 'hold' | null }, with:
//   temperature    what to hold
//   keep           a temperature to remember without sending anything
//   nothingToHold  Heat found no temperature, so the schedule is resumed
function decide(mode, temperatures, room) {
  if (mode === 'off') return { write: 'off' };
  if (mode === 'auto') return { write: 'schedule' };

  const state = roomState(room.runMode);
  // The minimum coming back to an Off room is not taken as a choice: a tile can
  // show it without anyone having chosen it, whether the plugin raised Warmup's 0
  // to it or Warmup reported it. With Heat it counts in no room, as a scene saved
  // from such a tile sends both.
  const asked = temperatures
    .filter((temperature) => (mode !== 'heat' && state !== 'off') || isAboveMinimum(temperature, room))
    .at(-1);

  if (mode !== 'heat') {
    if (asked === undefined) return { write: null };
    return state === 'off' ? { write: null, keep: asked } : { write: 'hold', temperature: asked };
  }

  if (asked !== undefined) return { write: 'hold', temperature: asked };
  if (state === 'held') return { write: null };

  // `overrideTemp` outlives its override, so it counts only while one runs. The
  // minimum is not a choice wherever it comes from: a tile can show it, and a
  // scene saved before 4.0 from an Off tile carries it.
  const chosen = [state === 'override' ? room.overrideTemp : null, room.chosenTemp, room.comfortTemp]
    .find((temperature) => isInRange(temperature, room) && temperature !== room.minTemp);
  return chosen === undefined
    ? { write: 'schedule', nothingToHold: true }
    : { write: 'hold', temperature: chosen };
}

module.exports = { decide, isAboveMinimum, isInRange };
