// What permanent mode sends for each change from HomeKit. Temperatures are
// tenths of °C.

const { decide } = require('../../src/lib/hold');

// A room with a range of 5–30° and a comfort temperature of 20°.
function room(runMode, overrides = {}) {
  return { runMode, minTemp: 50, maxTemp: 300, comfortTemp: 200, ...overrides };
}

const OFF = { write: 'off' };
const SCHEDULE = { write: 'schedule' };
const NOTHING = { write: null };
const hold = (temperature) => ({ write: 'hold', temperature });
const keep = (temperature) => ({ write: null, keep: temperature });

const ON_SCHEDULE = ['schedule', 'gradual', 'not_set', 'fil_pilote', 'relay', 'previous', undefined];
const ON_AN_OVERRIDE = ['override'];
const HELD = ['fixed'];
const OFF_MODES = ['off', 'holiday', 'anti_frost'];

describe('the permanent-mode table', () => {
  // Kept: 22°. Override temperature as reported: 24°.
  const state = (runMode) => room(runMode, { chosenTemp: 220, overrideTemp: 240 });
  const rows = (runModes, expected) => runModes.map((runMode) => ({ runMode, ...expected }));

  test.each([
    ...rows(ON_SCHEDULE, { expected: hold(210) }),
    ...rows(ON_AN_OVERRIDE, { expected: hold(210) }),
    ...rows(HELD, { expected: hold(210) }),
    ...rows(OFF_MODES, { expected: keep(210) })
  ])('a temperature in $runMode mode', ({ runMode, expected }) => {
    expect(decide(null, [210], state(runMode))).toEqual(expected);
  });

  test.each([
    ...rows(ON_SCHEDULE, { expected: hold(220) }),
    ...rows(ON_AN_OVERRIDE, { expected: hold(240) }),
    ...rows(HELD, { expected: NOTHING }),
    ...rows(OFF_MODES, { expected: hold(220) })
  ])('Heat in $runMode mode', ({ runMode, expected }) => {
    expect(decide('heat', [], state(runMode))).toEqual(expected);
  });

  const every = [...ON_SCHEDULE, ...ON_AN_OVERRIDE, ...HELD, ...OFF_MODES];

  test.each(every)('Heat and a temperature in %s mode holds it', (runMode) => {
    expect(decide('heat', [210], state(runMode))).toEqual(hold(210));
  });

  test.each(every)('Auto in %s mode is the schedule, with or without a temperature', (runMode) => {
    expect(decide('auto', [], state(runMode))).toEqual(SCHEDULE);
    expect(decide('auto', [210], state(runMode))).toEqual(SCHEDULE);
  });

  test.each(every)('Off in %s mode is Off, with or without a temperature', (runMode) => {
    expect(decide('off', [], state(runMode))).toEqual(OFF);
    expect(decide('off', [210], state(runMode))).toEqual(OFF);
  });
});

describe('the temperature Heat holds', () => {
  test('one asked for with it comes before every other, the newest first', () => {
    expect(decide('heat', [190, 210], room('override', { overrideTemp: 240, chosenTemp: 220 })))
      .toEqual(hold(210));
  });

  test('then a running override, then the kept one, then the comfort temperature', () => {
    expect(decide('heat', [], room('override', { overrideTemp: 240, chosenTemp: 220 }))).toEqual(hold(240));
    expect(decide('heat', [], room('override', { overrideTemp: 0, chosenTemp: 220 }))).toEqual(hold(220));
    expect(decide('heat', [], room('override'))).toEqual(hold(200));
    expect(decide('heat', [], room('schedule', { overrideTemp: 240 }))).toEqual(hold(200));
  });

  test.each([49, 301, 0, null, undefined, NaN])(
    'an override, kept or comfort temperature of %s does not count',
    (temperature) => {
      expect(decide('heat', [], room('override', { overrideTemp: temperature, chosenTemp: 220 })))
        .toEqual(hold(220));
      expect(decide('heat', [], room('schedule', { chosenTemp: temperature }))).toEqual(hold(200));
      expect(decide('heat', [], room('schedule', { comfortTemp: temperature })))
        .toEqual({ write: 'schedule', nothingToHold: true });
    }
  );

  test.each([300])('%s, on the edge of the range, counts', (temperature) => {
    expect(decide('heat', [], room('schedule', { comfortTemp: temperature }))).toEqual(hold(temperature));
  });

  test('the minimum does not count, whether overridden, kept or comfort', () => {
    expect(decide('heat', [], room('override', { overrideTemp: 50, chosenTemp: 220 }))).toEqual(hold(220));
    expect(decide('heat', [], room('schedule', { chosenTemp: 50 }))).toEqual(hold(200));
    expect(decide('heat', [], room('schedule', { comfortTemp: 50 })))
      .toEqual({ write: 'schedule', nothingToHold: true });
  });

  test.each([
    { name: 'no range at all', overrides: { minTemp: undefined, maxTemp: undefined } },
    { name: 'no minimum', overrides: { minTemp: null } },
    { name: 'an inverted range', overrides: { minTemp: 300, maxTemp: 50 } }
  ])('with $name, nothing the room reports counts', ({ overrides }) => {
    expect(decide('heat', [], room('off', { chosenTemp: 220, ...overrides })))
      .toEqual({ write: 'schedule', nothingToHold: true });
  });

  test('a room with no thermostat, or with nothing known about it, does not throw', () => {
    expect(decide('heat', [], { hasThermostat: false, runMode: 'schedule', minTemp: 50, maxTemp: 300 }))
      .toEqual({ write: 'schedule', nothingToHold: true });
    expect(decide('heat', [], {})).toEqual({ write: 'schedule', nothingToHold: true });
    expect(decide(null, [210], {})).toEqual(hold(210));
  });
});

describe('the minimum temperature in an Off room', () => {
  test.each(OFF_MODES)('alone in %s mode, is neither sent nor kept', (runMode) => {
    expect(decide(null, [50], room(runMode))).toEqual(NOTHING);
  });

  test.each(OFF_MODES)('with Heat in %s mode, counts as Heat alone', (runMode) => {
    expect(decide('heat', [50], room(runMode, { chosenTemp: 220 }))).toEqual(hold(220));
    expect(decide('heat', [50], room(runMode))).toEqual(hold(200));
  });

  test('leaves an earlier temperature asked for in place', () => {
    expect(decide('heat', [210, 50], room('off', { chosenTemp: 220 }))).toEqual(hold(210));
  });

  test.each([
    { runMode: 'schedule', withHeat: hold(200) },
    { runMode: 'override', withHeat: hold(200) },
    { runMode: 'fixed', withHeat: NOTHING }
  ])('in $runMode mode, is held on its own and dropped with Heat', ({ runMode, withHeat }) => {
    expect(decide(null, [50], room(runMode))).toEqual(hold(50));
    expect(decide('heat', [50], room(runMode))).toEqual(withHeat);
  });
});
