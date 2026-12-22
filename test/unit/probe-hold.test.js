'use strict';

// tools/probe-hold.js writes to somebody's real heating, so what matters here
// is that it always puts the room back — and says so when it can't.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { connect, report, writeTest, pickHoldTemp, interruptible, parseArgs, findCredentials } = require('../../tools/probe-hold');

// Minimal stateful stand-in for the Warmup cloud. Time is fake: `sleep` moves
// `clock.t`, so overrides run out without anyone waiting for them.
//
// Whether a later mode write clears the stored override temperature is not known
// for real hardware. By default it does not, since old values were read on rooms
// that were Off; `keepsOverrideTemp: false` covers the other case. An Off room reads
// target 0 and, unless a hold lies underneath, fixed 0, as real ones do.
//
// `ignores` accepts a write and never applies it.
function fakeWarmup(initial = {}, {
  reject = () => null, raw = () => null, appliesAfter = {}, keepsOverrideTemp = true, ignores = () => false,
  overrideNeverEnds = false, fixedFollowsTarget = false, offClearsFixed = true, targetLagsMode = false,
  requestTakes = () => 0
} = {}) {
  const room = {
    id: 7, roomName: 'Hall', runMode: 'schedule', roomMode: 'program', targetTemp: 50, currentTemp: 215,
    fixedTemp: 200, overrideTemp: 0, overrideDur: 0, brightness: 4, brightnessStdby: 2, lock: 0, ...initial
  };
  const clock = { t: 0 };
  const writes = [];
  const queries = [];
  let overrideEnds = room.runMode === 'override' && room.overrideDur ? room.overrideDur * 60000 : Infinity;
  let delayed = [];

  // Whatever has become true since the last read.
  const advance = () => {
    delayed = delayed.filter(([at, change]) => (clock.t < at ? true : (change(), false)));
    if (room.runMode !== 'override' || overrideEnds === Infinity) return;
    if (clock.t < overrideEnds) {
      room.overrideDur = Math.ceil((overrideEnds - clock.t) / 60000);
      return;
    }
    const held = room.roomMode === 'fixed';
    const targetTemp = held ? room.fixedTemp : 50;
    Object.assign(room, { runMode: held ? 'fixed' : 'schedule', overrideDur: 0 });
    if (targetLagsMode) delayed.push([clock.t + 5000, () => { room.targetTemp = targetTemp; }]);
    else room.targetTemp = targetTemp;
  };
  const endOverride = () => {
    overrideEnds = Infinity;
    room.overrideDur = 0;
    if (!keepsOverrideTemp) room.overrideTemp = 0;
  };

  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    const reply = (json) => ({ ok: true, status: 200, text: async () => JSON.stringify(json) });
    const { query, variables: v } = body;
    const name = body.request ? 'login' : query.startsWith('query') ? 'query' : /\{ (device\w+)\(/.exec(query)[1];
    clock.t += requestTakes(name, writes);
    const canned = raw({ name, query, room, writes, t: clock.t });
    if (canned) return { ok: canned.status < 300, status: canned.status, text: async () => canned.text };
    if (body.request) return reply({ status: { result: 'success' }, response: { token: 'secret-token' } });
    queries.push(query);
    if (name === 'query') {
      advance();
      const { brightness, brightnessStdby, lock, ...rest } = room;
      const device = { deviceSN: 'SN-123', minTemp: 50, maxTemp: 300, lastPoll: 1, parameters: { brightness, brightnessStdby, lock } };
      return reply({ data: { user: { owned: [{ id: 1, rooms: [{ ...rest, thermostat4ies: [device] }] }] } } });
    }
    const message = reject(name, v, writes);
    if (message) return reply({ errors: [{ message }] });
    writes.push([name, v]);
    const apply = () => {
      if (name === 'deviceFixed') {
        endOverride();
        Object.assign(room, { runMode: 'fixed', roomMode: 'fixed', fixedTemp: v.temperature, targetTemp: v.temperature });
      }
      if (name === 'deviceProgram') {
        endOverride();
        Object.assign(room, { runMode: 'schedule', roomMode: 'program', targetTemp: 50 });
        if (fixedFollowsTarget) room.fixedTemp = 50;
      }
      if (name === 'deviceOff') {
        endOverride();
        Object.assign(room, { runMode: 'off', targetTemp: 0 });
        if (offClearsFixed && room.roomMode === 'program') room.fixedTemp = 0;
      }
      if (name === 'deviceOverride') {
        overrideEnds = overrideNeverEnds ? Infinity : clock.t + v.minutes * 60000;
        Object.assign(room, { runMode: 'override', overrideTemp: v.temperature, targetTemp: v.temperature, overrideDur: v.minutes });
      }
      if (query.includes('brightness:')) room.brightness = v.value;
      if (query.includes('brightnessStandby:')) room.brightnessStdby = v.value;
    };
    if (ignores(name, v, writes, clock.t)) return reply({ data: { [name]: true } });
    if (appliesAfter[name]) delayed.push([clock.t + appliesAfter[name], apply]);
    else apply();
    return reply({ data: { [name]: true } });
  };
  return { room, writes, queries, clock, fetchImpl, advance, overrideEnds: () => overrideEnds };
}

async function run(cloud, overrides = {}) {
  const lines = [];
  const gql = await connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl });
  const ctx = {
    gql, log: (l) => lines.push(l), ask: async () => '',
    clock: () => cloud.clock.t, sleep: async (ms) => { cloud.clock.t += ms; },
    signal: { aborted: false }, timeoutMs: 0, intervalMs: 0, ...overrides
  };
  return { ...(await writeTest(ctx, 'hall')), lines };
}

// What Off rooms really read.
const OFF = { runMode: 'off', targetTemp: 0, fixedTemp: 0 };

const START_STATES = [
  ['schedule', {}],
  ['fixed', { runMode: 'fixed', roomMode: 'fixed', targetTemp: 200 }],
  ['override', { runMode: 'override', targetTemp: 230, overrideTemp: 230, overrideDur: 42 }],
  ['off over a schedule', { ...OFF }],
  ['off over a fixed temperature', { ...OFF, roomMode: 'fixed', fixedTemp: 200 }]
];

// A room that started on an override gets back what is left of it, not all of it.
function expectAsBefore(cloud, before, changes = {}) {
  const expected = { ...before, ...changes };
  if (before.runMode === 'override') {
    expect(Math.abs(cloud.overrideEnds() - before.overrideDur * 60000)).toBeLessThanOrEqual(30000);
    expected.overrideDur = Math.ceil((cloud.overrideEnds() - cloud.clock.t) / 60000);
    expect(expected.overrideDur).toBeLessThan(before.overrideDur);
  }
  expect(cloud.room).toEqual(expected);
}

describe('probe-hold write test', () => {
  test.each(START_STATES)('restores a room that started in %s', async (_name, initial) => {
    const cloud = fakeWarmup(initial, { keepsOverrideTemp: false });
    const before = { ...cloud.room };
    const { results, restored } = await run(cloud);
    expect(results.filter(([, outcome]) => outcome.startsWith('WORKS'))).toHaveLength(3);
    expect(restored).toBe(true);
    expectAsBefore(cloud, before);
  });

  test('Ctrl-C mid-test still restores, and skips the remaining tests', async () => {
    const cloud = fakeWarmup();
    const before = { ...cloud.room };
    const signal = { aborted: false };
    const { results, restored } = await run(cloud, { signal, ask: async () => { signal.aborted = true; return ''; } });
    expect(results).toHaveLength(1);
    expect(restored).toBe(true);
    expect(cloud.room).toEqual(before);
  });

  test('a transient failure while restoring is retried', async () => {
    let failures = 0;
    const cloud = fakeWarmup({}, { reject: (name) => (name === 'deviceProgram' && failures++ < 2 ? 'busy' : null) });
    const before = { ...cloud.room };
    expect((await run(cloud)).restored).toBe(true);
    expect(cloud.room).toEqual({ ...before, overrideTemp: 190 });
  });

  test('a restore that never succeeds is reported, not hidden', async () => {
    const cloud = fakeWarmup({}, { reject: (name) => (name === 'deviceProgram' ? 'down' : null) });
    const { restored, lines } = await run(cloud);
    expect(restored).toBe(false);
    expect(lines.join('\n')).toMatch(/COULD NOT CONFIRM THE RESTORE/);
  });

  test('refuses a mode it could not put back, without writing anything', async () => {
    const cloud = fakeWarmup({ runMode: 'holiday' });
    await expect(run(cloud)).rejects.toThrow(/Nothing was changed/);
    expect(cloud.writes).toEqual([]);
  });

  test('leaves brightness alone when the current value is unknown', async () => {
    const cloud = fakeWarmup({ brightness: null, brightnessStdby: null });
    await run(cloud);
    expect(cloud.writes.some(([, v]) => 'value' in v)).toBe(false);
  });
});

test('hold temperature stays below the room reading, inside the range, and is distinguishable', () => {
  const base = { minTemp: 50, maxTemp: 300, targetTemp: 50, fixedTemp: 200, overrideTemp: 0 };
  expect(pickHoldTemp({ ...base, currentTemp: 215 })).toBe(195);
  expect(pickHoldTemp({ ...base, currentTemp: 223 })).toBe(195); // 200 is taken by fixedTemp
  expect(pickHoldTemp({ ...base, currentTemp: 60 })).toBeNull();
  expect(pickHoldTemp({ ...base, currentTemp: null })).toBeNull();
});

test('the read-only report sends no mutations and leaks nothing identifying', async () => {
  const cloud = fakeWarmup();
  const lines = [];
  await report(await connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl }), (l) => lines.push(l));
  expect(cloud.writes).toEqual([]);
  expect(lines.join('\n')).toMatch(/Hall/);
  expect(lines.join('\n')).not.toMatch(/SN-123|secret-token|hunter2|me@example/);
});

test('writing needs both --write and --room', () => {
  expect(() => parseArgs(['--write'])).toThrow();
  expect(() => parseArgs(['--room', 'Hall'])).toThrow();
  expect(parseArgs(['--write', '--room', 'Hall'])).toMatchObject({ write: true, room: 'Hall' });
});

test('credentials come from config.json, and a broken file is never quoted', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-hold-'));
  const file = path.join(dir, 'config.json');
  try {
    fs.writeFileSync(file, JSON.stringify({ platforms: [{ platform: 'warmup4ie', username: 'u', password: 'p' }] }));
    expect(findCredentials({ config: file }, {})).toMatchObject({ username: 'u', password: 'p' });
    fs.writeFileSync(file, '{"password": "hunter2" oops');
    let message = '';
    try { findCredentials({ config: file }, {}); } catch (err) { message = err.message; }
    expect(message).toMatch(/not valid JSON/);
    expect(message).not.toMatch(/hunter2/);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

const outcomeOf = (results, name) => (results.find(([n]) => n === name) || [])[1];
const sent = (cloud, name) => cloud.writes.filter(([n]) => n === name);

describe('probe-hold names the room in every hold', () => {
  test('the hold mutation requires the room id', async () => {
    const cloud = fakeWarmup();
    await run(cloud);
    const holds = cloud.queries.filter((q) => q.includes('deviceFixed('));
    expect(holds.length).toBeGreaterThan(0);
    holds.forEach((q) => expect(q).toContain('$rid: Int!'));
  });

  test('refuses a room Warmup gave no id for, without writing anything', async () => {
    const cloud = fakeWarmup({ id: null });
    await expect(run(cloud)).rejects.toThrow(/Nothing was changed/);
    expect(cloud.writes).toEqual([]);
  });
});

describe('probe-hold times the read-back', () => {
  test('says how long a change took to read back, to the second while it matters', async () => {
    const cloud = fakeWarmup({}, { appliesAfter: { deviceFixed: 3000 } });
    const { lines } = await run(cloud, { timeoutMs: 90000, intervalMs: 5000 });
    expect(lines.join('\n')).toContain(
      'read back after 3.0 s: the request sent 3.0 s after the write was accepted showed it, the one sent 2.0 s after did not'
    );
  });

  test('says how long it waited for a change that never showed', async () => {
    const cloud = fakeWarmup({}, { appliesAfter: { deviceFixed: 3600000 } });
    const { lines, results } = await run(cloud, { timeoutMs: 90000, intervalMs: 5000 });
    expect(outcomeOf(results, 'Permanent hold')).toBe('ACCEPTED BUT NOT APPLIED');
    expect(lines.join('\n')).toMatch(/not read back within 90\.0 s/);
  });
});

describe('probe-hold releases the hold before looking at fixedTemp', () => {
  test.each([
    ['keeps the held value', false, 'RELEASED — fixed temperature now reads 19.5°C (the hold was 19.5°C)'],
    ['follows the target', true, 'RELEASED — fixed temperature now reads 5°C (the hold was 19.5°C)']
  ])('reports a fixed temperature that %s', async (_name, fixedFollowsTarget, expected) => {
    const cloud = fakeWarmup({}, { fixedFollowsTarget });
    const { results } = await run(cloud);
    expect(outcomeOf(results, 'Hold released')).toBe(expected);
  });
});

describe('probe-hold lets an override run out', () => {
  test('sends a two-minute override and prints what the room returns to', async () => {
    const cloud = fakeWarmup();
    const { results, lines, restored } = await run(cloud);
    expect(sent(cloud, 'deviceOverride')).toEqual([['deviceOverride', { lid: 1, rid: 7, temperature: 190, minutes: 2 }]]);
    expect(outcomeOf(results, 'Override running out')).toBe(
      'ENDED after 2:00 — mode=schedule/program target=5°C fixed=19.5°C override=19°C overrideMinutes=0'
    );
    expect(lines.join('\n')).toMatch(/during: mode=override\/program target=19°C .*overrideMinutes=2/);
    expect(lines.join('\n')).toMatch(/\+1:00 still overridden: .*overrideMinutes=1/);
    expect(restored).toBe(true);
    expect(cloud.clock.t).toBeGreaterThanOrEqual(120000);
    expect(cloud.clock.t).toBeLessThan(180000);
  });

  test.each(START_STATES)('where Warmup keeps the override temperature, restores all else from %s and says so', async (name, initial) => {
    const cloud = fakeWarmup(initial, { keepsOverrideTemp: true });
    const before = { ...cloud.room };
    const wasTemp = before.overrideTemp;
    const { restored, lines } = await run(cloud);
    const isTemp = cloud.room.overrideTemp;
    expect(sent(cloud, 'deviceOverride').length).toBeGreaterThan(0);
    expect(restored).toBe(true);
    // Only a room that started on an override can have its own value put back.
    const own = name === 'override';
    expectAsBefore(cloud, before, own ? {} : { overrideTemp: 190 });
    expect(isTemp).toBe(own ? wasTemp : 190);
    expect(lines.filter((l) => l.includes('cannot set it back'))).toEqual(own ? [] : [
      '  Note: the last override temperature now reads 19°C (it was 0°C); this script cannot set it back.'
    ]);
  });

  test('Ctrl-C while the override is running ends it and restores', async () => {
    const cloud = fakeWarmup(OFF);
    const before = { ...cloud.room };
    const signal = { aborted: false };
    const sleep = async (ms) => {
      cloud.clock.t += ms;
      if (cloud.room.runMode === 'override' && cloud.clock.t >= 30000) signal.aborted = true;
    };
    const { results, restored, lines } = await run(cloud, { signal, sleep });
    expect(sent(cloud, 'deviceOverride')).toHaveLength(1);
    expect(outcomeOf(results, 'Override running out')).toBeUndefined();
    expect(lines.join('\n')).toMatch(/Interrupted/);
    expect(cloud.clock.t).toBeLessThan(60000);
    expect(restored).toBe(true);
    expect(cloud.room).toEqual({ ...before, overrideTemp: 190 });
  });

  test('a rejected override is reported and the room restored', async () => {
    const cloud = fakeWarmup(OFF, { reject: (name) => (name === 'deviceOverride' ? 'no' : null) });
    const before = { ...cloud.room };
    const { results, restored } = await run(cloud);
    expect(outcomeOf(results, 'Override running out')).toBe('FAILED — no');
    expect(restored).toBe(true);
    expect(cloud.room).toEqual(before);
  });

  test('a read that fails during the watch does not end it', async () => {
    const raw = ({ name, room, t }) => (name === 'query' && room.runMode === 'override' && t >= 20000 && t < 50000
      ? { status: 503, text: 'busy' } : null);
    const { results, lines } = await run(fakeWarmup({}, { raw }));
    expect(lines.join('\n')).toMatch(/\+0:20 read-back failed: HTTP 503/);
    expect(outcomeOf(results, 'Override running out')).toMatch(/^ENDED after 2:00/);
  });

  test('an override still running after seven minutes is reported, then ended by the restore', async () => {
    const cloud = fakeWarmup({}, { overrideNeverEnds: true });
    const before = { ...cloud.room };
    const { results, restored } = await run(cloud);
    expect(outcomeOf(results, 'Override running out')).toBe('STILL RUNNING after 7 minutes, overrideMinutes=2');
    expect(restored).toBe(true);
    expect(cloud.room).toEqual({ ...before, overrideTemp: 190 });
  });

  test('a restore that fails twice after the override is retried', async () => {
    let failures = 0;
    const reject = (name, v, writes) =>
      (name === 'deviceProgram' && writes.some(([n]) => n === 'deviceOverride') && failures++ < 2 ? 'busy' : null);
    const cloud = fakeWarmup({}, { reject });
    const before = { ...cloud.room };
    expect((await run(cloud)).restored).toBe(true);
    expect(failures).toBeGreaterThan(2);
    expect(cloud.room).toEqual({ ...before, overrideTemp: 190 });
  });

  test('a permanent hold that is always rejected does not leave an Off room on', async () => {
    // A stored fixed temperature under Off is not what real rooms read, but it is
    // the case with a write that can fail here.
    const cloud = fakeWarmup({ ...OFF, fixedTemp: 200 }, { reject: (name) => (name === 'deviceFixed' ? 'unsupported' : null) });
    const { restored, lines } = await run(cloud);
    expect(sent(cloud, 'deviceOverride')).toHaveLength(1);
    expect(cloud.room.runMode).toBe('off');
    expect(restored).toBe(false);
    expect(lines.join('\n')).toMatch(/COULD NOT CONFIRM THE RESTORE/);
    expect(lines.join('\n')).toMatch(/It reads now: mode=off\/program/);
  });
});

describe('probe-hold prints no raw responses', () => {
  // A location id and a room id, as a response body or an error could carry them.
  const IDS = /987654|4455667/;
  const PAYLOAD = JSON.stringify({ data: { user: { owned: [{ id: 987654, rooms: [{ id: 4455667 }] }] } } });

  const reportWith = async (raw) => {
    const lines = [];
    const cloud = fakeWarmup({}, { raw });
    await report(await connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl }), (l) => lines.push(l));
    return lines.join('\n');
  };

  test.each([
    ['an HTTP error', 409, PAYLOAD, 'HTTP 409'],
    ['a response that is not JSON', 200, '<html>location 987654 room 4455667</html>', 'response was not JSON (HTTP 200']
  ])('%s is described, not quoted', async (_name, status, text, expected) => {
    const output = await reportWith(({ name, query }) => (name === 'query' && query.includes('schedule') ? { status, text } : null));
    expect(output).toContain(`[rejected] Schedule (room): ${expected}`);
    expect(output).not.toMatch(IDS);
    expect(output).not.toMatch(/<html>|"owned"/);
  });

  test.each([200, 409])('a server error message is shown with ids and payloads masked (HTTP %i)', async (status) => {
    const text = JSON.stringify({ errors: [{ message: `Room 4455667 of location 987654 failed: ${PAYLOAD}` }] });
    const output = await reportWith(({ name, query }) => (name === 'query' && query.includes('schedule') ? { status, text } : null));
    expect(output).toMatch(/\[rejected\] Schedule \(room\): .*Room # of location # failed: \[payload hidden\]/);
    expect(output).not.toMatch(IDS);
  });

  test('no line of a write run quotes a response, even when every write fails', async () => {
    const raw = ({ name }) => (name.startsWith('device') ? { status: 409, text: PAYLOAD } : null);
    const { lines, results } = await run(fakeWarmup({}, { raw }));
    const output = [...lines, ...results.flat()].join('\n');
    expect(output).toMatch(/HTTP 409/);
    expect(output).not.toMatch(IDS);
    expect(output).not.toMatch(/"owned"/);
  });

  test('a failed login shows the result and error code only', async () => {
    const text = JSON.stringify({ status: { result: 'error', trace: 'location 987654' }, response: { errorCode: 101 } });
    const cloud = fakeWarmup({}, { raw: ({ name }) => (name === 'login' ? { status: 200, text } : null) });
    await expect(connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl }))
      .rejects.toThrow(/^login failed \(result: error, error code: 101\)$/);
  });

  test('a room that does not match is answered with names, not ids', async () => {
    const cloud = fakeWarmup({ id: 4455667, roomName: 'Kitchen' });
    const message = await run(cloud).then(() => '', (err) => err.message);
    expect(message).toMatch(/No room matches "hall"\. Rooms: Kitchen/);
    expect(message).not.toMatch(IDS);
  });

  test('ids inside a free-form field are hidden in the report', async () => {
    const cloud = fakeWarmup({ sleep: { isActive: false, json: '{"roomId":4455667,"locId":987654,"temp":"160"}' } });
    const lines = [];
    await report(await connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl }), (l) => lines.push(l));
    const output = lines.join('\n');
    expect(output).toContain('160');
    expect(output).not.toMatch(IDS);
  });
});

// Real waits, on the fake clock.
const REAL = { timeoutMs: 90000, intervalMs: 5000 };
const ACCEPTED_LATE = { deviceFixed: 3000, deviceProgram: 3000, deviceOff: 3000, deviceOverride: 3000 };
const restoring = (writes) => writes.some(([n]) => n === 'deviceOverride');
// What the room reads once everything still on its way has landed.
const later = (cloud, ms = 600000) => { cloud.clock.t += ms; cloud.advance(); return cloud.room; };

describe('probe-hold confirms a restore by a state that stays', () => {
  test('a restore that is accepted but never applied is not called restored', async () => {
    const cloud = fakeWarmup({}, {
      appliesAfter: ACCEPTED_LATE, ignores: (name, v, writes) => name === 'deviceProgram' && restoring(writes)
    });
    const { restored, lines } = await run(cloud, REAL);
    expect(later(cloud)).toMatchObject({ runMode: 'fixed', targetTemp: 200 });
    expect(restored).toBe(false);
    expect(lines.join('\n')).toMatch(/It reads now: mode=fixed\/fixed target=20°C/);
  });

  test('a restore whose write is lost once is sent again', async () => {
    let lost = 0;
    const cloud = fakeWarmup({}, {
      appliesAfter: ACCEPTED_LATE, ignores: (name, v, writes) => name === 'deviceProgram' && restoring(writes) && lost++ === 0
    });
    const { restored } = await run(cloud, REAL);
    expect(lost).toBeGreaterThan(1);
    expect(restored).toBe(true);
    expect(later(cloud)).toMatchObject({ runMode: 'schedule', roomMode: 'program' });
  });

  test.each(START_STATES.filter(([name]) => name !== 'override').flatMap(([name, initial]) =>
    [3000, 20000].map((ms) => [name, ms, initial])
  ))('from %s, a hold that lands %i ms late does not outlive the restore', async (_name, ms, initial) => {
    const cloud = fakeWarmup(initial, { appliesAfter: { deviceFixed: ms } });
    const before = { ...cloud.room };
    const { restored } = await run(cloud, REAL);
    expect(restored).toBe(true);
    expect(later(cloud)).toMatchObject({ runMode: before.runMode, roomMode: before.roomMode });
  });

  test.each([['a schedule', {}], ['Off', OFF]])('from %s, Ctrl-C before the hold has landed still ends without it', async (_name, initial) => {
    const cloud = fakeWarmup(initial, { appliesAfter: { deviceFixed: 12000 } });
    const before = { ...cloud.room };
    const signal = { aborted: false };
    const sleep = async (ms) => { cloud.clock.t += ms; signal.aborted = true; };
    const { restored } = await run(cloud, { ...REAL, signal, sleep });
    expect(restored).toBe(true);
    expect(later(cloud)).toMatchObject({ runMode: before.runMode, roomMode: before.roomMode });
  });

  test('waits longer when Warmup was slow earlier in the run', async () => {
    const stayed = async (ms) => {
      const { lines } = await run(fakeWarmup({}, { appliesAfter: { deviceFixed: ms } }), REAL);
      return Number(/and still so ([\d.]+) s later/.exec(lines.join('\n'))[1]);
    };
    expect(await stayed(0)).toBeGreaterThanOrEqual(25);
    expect(await stayed(40000)).toBeGreaterThanOrEqual(80);
  });
});

describe('probe-hold refuses what it could not put back, before any write', () => {
  test.each([
    ['Off over a hold that reads 0', { ...OFF, roomMode: 'fixed' }],
    ['an override over a hold that reads 0', { runMode: 'override', roomMode: 'fixed', targetTemp: 230, overrideDur: 42, fixedTemp: 0 }],
    ['an override over a hold it cannot tell apart', { runMode: 'override', roomMode: 'fixed', targetTemp: 230, overrideDur: 42, fixedTemp: 230 }],
    ['an override with no minutes left', { runMode: 'override', targetTemp: 230, overrideDur: 0 }],
    ['a hold outside the range', { runMode: 'fixed', roomMode: 'fixed', targetTemp: 0, fixedTemp: 0 }],
    ['a hold whose fixed temperature reads otherwise', { runMode: 'fixed', roomMode: 'fixed', targetTemp: 200, fixedTemp: 210 }],
    ['an unknown underlying mode', { ...OFF, roomMode: 'undefined' }]
  ])('%s', async (_name, initial) => {
    const cloud = fakeWarmup(initial);
    await expect(run(cloud)).rejects.toThrow(/Nothing was changed/);
    expect(cloud.writes).toEqual([]);
  });
});

describe('probe-hold says what differs after a restore', () => {
  test.each([
    ['follows the target', {}, { fixedFollowsTarget: true }, 'now reads 5°C (it was 20°C)'],
    ['stays at the last hold', OFF, { offClearsFixed: false }, 'now reads 19.5°C (it was 0°C)']
  ])('a stored fixed temperature that %s', async (_name, initial, options, expected) => {
    const { restored, lines } = await run(fakeWarmup(initial, options));
    expect(restored).toBe(true);
    expect(lines.join('\n')).toContain(`Note: the stored fixed temperature ${expected}`);
  });

  test('an old override temperature on an Off room', async () => {
    const { restored, lines } = await run(fakeWarmup({ ...OFF, overrideTemp: 255 }));
    expect(restored).toBe(true);
    expect(lines.join('\n')).toContain('Note: the last override temperature now reads 19°C (it was 25.5°C)');
  });

  test('nothing, when nothing does', async () => {
    const { lines } = await run(fakeWarmup({}, { keepsOverrideTemp: false }));
    expect(lines.join('\n')).not.toMatch(/Note:/);
  });
});

describe('probe-hold gives an override back only the time it had left', () => {
  const OVERRIDE = { runMode: 'override', targetTemp: 230, overrideTemp: 230, overrideDur: 42 };

  test('sends the remaining minutes and says so', async () => {
    const cloud = fakeWarmup(OVERRIDE);
    const { restored, lines } = await run(cloud);
    expect(restored).toBe(true);
    expect(sent(cloud, 'deviceOverride').at(-1)[1]).toMatchObject({ temperature: 230, minutes: 40 });
    expect(lines.join('\n')).toMatch(/with 42 minutes left\. About 40 remain/);
  });

  test.each([
    ['the schedule', {}, { runMode: 'schedule', roomMode: 'program' }],
    ['a permanent hold', { roomMode: 'fixed', fixedTemp: 200 }, { runMode: 'fixed', roomMode: 'fixed', targetTemp: 200 }]
  ])('once it has run out, restores %s underneath', async (_name, initial, expected) => {
    const cloud = fakeWarmup({ ...OVERRIDE, overrideDur: 1, ...initial });
    const { restored, lines } = await run(cloud);
    expect(restored).toBe(true);
    expect(sent(cloud, 'deviceOverride')).toHaveLength(1); // the test's own
    expect(lines.join('\n')).toMatch(/has run out since/);
    expect(later(cloud)).toMatchObject(expected);
  });

  test.each([3, 4])('one of %i minutes, ending around the restore, is still confirmed', async (overrideDur) => {
    const cloud = fakeWarmup({ ...OVERRIDE, overrideDur });
    expect((await run(cloud, REAL)).restored).toBe(true);
    expect(later(cloud)).toMatchObject({ runMode: 'schedule', roomMode: 'program' });
  });
});

describe('probe-hold keeps trying to restore', () => {
  test('through three minutes without an answer, saying so', async () => {
    let downAt = null;
    const raw = ({ writes, t }) => {
      if (!restoring(writes) || t < 145000) return null;
      downAt = downAt ?? t;
      return t < downAt + 180000 ? { status: 503, text: 'down' } : null;
    };
    const cloud = fakeWarmup(OFF, { raw });
    const { restored, lines } = await run(cloud);
    expect(downAt).not.toBeNull();
    expect(restored).toBe(true);
    expect(cloud.room.runMode).toBe('off');
    expect(lines.filter((l) => /Not restored yet; trying again/.test(l)).length).toBeGreaterThan(5);
  });

  test('but not for ever', async () => {
    const raw = ({ name, writes }) => (name.startsWith('device') && restoring(writes) ? { status: 503, text: 'down' } : null);
    const cloud = fakeWarmup({}, { raw });
    expect((await run(cloud, REAL)).restored).toBe(false);
    expect(cloud.clock.t).toBeGreaterThan(5 * 60000);
    expect(cloud.clock.t).toBeLessThan(15 * 60000);
  });

  test('without switching an Off room on and off while another step fails', async () => {
    const cloud = fakeWarmup({ ...OFF, fixedTemp: 200 }, { reject: (name) => (name === 'deviceFixed' ? 'unsupported' : null) });
    await run(cloud);
    expect(sent(cloud, 'deviceOff')).toHaveLength(1);
  });

  test('Ctrl-C stops a test wait at once, but only gets an answer during the restore', async () => {
    jest.useFakeTimers();
    try {
      const lines = [];
      const { signal, interrupt, sleep } = interruptible((l) => lines.push(l));
      let woke = 0;
      const wait = () => sleep(10000).then(() => { woke++; });
      wait();
      interrupt();
      await jest.advanceTimersByTimeAsync(0);
      expect([signal.aborted, woke]).toEqual([true, 1]);
      signal.restoring = true;
      wait();
      interrupt();
      interrupt();
      await jest.advanceTimersByTimeAsync(9999);
      expect(woke).toBe(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(woke).toBe(2);
      expect(lines.filter((l) => /Still restoring/.test(l))).toHaveLength(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('probe-hold does not claim what it could not read', () => {
  const blindWhile = (mode) => ({ name, room }) => (name === 'query' && room.runMode === mode && room.targetTemp === 190
    ? { status: 503, text: 'down' } : null);

  test('an override watched without one working read is unknown, not still running', async () => {
    let reads = 0;
    const raw = (call) => (blindWhile('override')(call) && ++reads > 1 ? { status: 503, text: 'down' } : null);
    const { results } = await run(fakeWarmup({}, { raw, overrideNeverEnds: true }));
    expect(reads).toBeGreaterThan(10);
    expect(outcomeOf(results, 'Override running out')).toBe(
      'UNKNOWN after 7 minutes — no read has worked since +0:00, when it was still running'
    );
  });

  test('a write that could not be read back is unknown, not unapplied', async () => {
    const { results } = await run(fakeWarmup({}, { raw: blindWhile('override'), overrideNeverEnds: true }));
    expect(outcomeOf(results, 'Override running out')).toMatch(/^UNKNOWN/);
  });
});

test('looks again after an override ends, since the target can follow later', async () => {
  const { results, lines } = await run(fakeWarmup({}, { targetLagsMode: true }));
  expect(lines.join('\n')).toMatch(/ran out: mode=schedule\/program target=19°C/);
  expect(outcomeOf(results, 'Override running out')).toMatch(/^ENDED after 2:00 — mode=schedule\/program target=5°C/);
});

describe('probe-hold hides what could be an id or a secret', () => {
  const reportOf = async (initial, options) => {
    const cloud = fakeWarmup(initial, options);
    const lines = [];
    await report(await connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl }), (l) => lines.push(l));
    return lines.join('\n');
  };

  test.each([
    ['me@example.com', 'an email address'],
    ['abcdefghijklmnopqrstuvwxyzABCDEF', 'a long token']
  ])('%s in a server error message (%s)', async (secret) => {
    const text = JSON.stringify({ errors: [{ message: `Denied for ${secret} today` }] });
    const output = await reportOf({}, { raw: ({ name }) => (name === 'query' ? { status: 200, text } : null) });
    expect(output).toContain('Denied for [hidden] today');
    expect(output).not.toContain(secret);
  });

  test.each([
    ['a lower-case id key', { roomid: 4455667 }],
    ['a plain location', { location: 4455667 }],
    ['a list', { rooms: [4455667, '4455667'] }],
    ['a nested list', { rooms: [{ room: [[4455667]] }] }],
    ['an id as a key', { 4455667: { temp: '160' } }],
    ['an id inside a key', { room_4455667: 1, r4455667: 2 }],
    ['JSON in a string', '{"rooms":[4455667]}'],
    ['JSON in a string in JSON', { json: '{"where":"4455667"}' }],
    ['broken JSON', '{"roomid":4455667'],
    ['text', 'room 4455667'],
    ['a bare number', 4455667],
    ['a list of bare numbers', [4455667]],
    ['a known key with an impossible value', { temp: 4455667, mode: 'room 4455667', start: '4455667' }]
  ])('%s', async (_name, value) => {
    for (const field of ['schedule', 'changes', 'sleep', 'homeBG']) {
      const output = await reportOf({ [field]: value });
      expect(output).toContain(`${field}=`);
      expect(output).not.toContain('4455667');
    }
  });

  test('short ids too', async () => {
    const output = await reportOf({ schedule: { room: 77, rooms: [78], 79: true, where: 'x80' }, changes: 81 });
    expect(output).not.toMatch(/\b(77|78|79|81)\b|x80/);
  });

  test('but still shows what the probe is for', async () => {
    const schedule = [{ day: 1, periods: [{ start: '06:30', end: '09:00', temp: '215' }] }];
    const output = await reportOf({
      schedule: JSON.stringify(schedule), runMode: 'anti_frost', setbackTemp: 160, brightness: 4,
      localTime: '2026-12-22 10:15:00', appFw: '29.175', timezone: 'Europe/Lisbon', sleep: { temperature: '165', isActive: false }
    });
    expect(output).toContain(`schedule=${JSON.stringify(schedule)}`);
    for (const shown of ['runMode="anti_frost"', 'setbackTemp=160', 'brightness=4', 'localTime="2026-12-22 10:15:00"',
      'appFw="29.175"', 'timezone="Europe/Lisbon"', 'sleep={"temperature":"165","isActive":false}', 'targetTemp=50']) {
      expect(output).toContain(shown);
    }
  });
});

describe('probe-hold restores the temperature of a hold underneath', () => {
  const OVER_A_HOLD = [
    ['Off', { ...OFF, roomMode: 'fixed', fixedTemp: 200 }],
    ['an override', { runMode: 'override', roomMode: 'fixed', targetTemp: 230, overrideTemp: 230, overrideDur: 42, fixedTemp: 200 }]
  ];
  // The room is still on the test's hold when Ctrl-C comes, so only its temperature is wrong.
  const runWithLostHolds = async (initial, isLost) => {
    let restoreHolds = 0;
    const cloud = fakeWarmup(initial, { ignores: (name, v) => name === 'deviceFixed' && v.temperature === 200 && isLost(++restoreHolds) });
    const signal = { aborted: false };
    return { cloud, ...(await run(cloud, { ...REAL, signal, ask: async () => { signal.aborted = true; return ''; } })) };
  };

  test.each(OVER_A_HOLD)('under %s, a hold that is never put back is not called restored', async (_name, initial) => {
    const { cloud, restored, lines } = await runWithLostHolds(initial, () => true);
    expect(cloud.room).toMatchObject({ runMode: initial.runMode, roomMode: 'fixed', fixedTemp: 195 });
    expect(restored).toBe(false);
    expect(lines.join('\n')).not.toMatch(/Note: the stored fixed temperature/);
  });

  test.each(OVER_A_HOLD)('under %s, a hold lost once is sent again', async (_name, initial) => {
    const { cloud, restored } = await runWithLostHolds(initial, (n) => n === 1);
    expect(restored).toBe(true);
    expect(cloud.room).toMatchObject({ runMode: initial.runMode, roomMode: 'fixed', fixedTemp: 200 });
  });
});

describe('probe-hold keeps to its own limits while restoring', () => {
  test('slow writes that are ignored end within the ten minutes it promises', async () => {
    let restoreFrom = null;
    const cloud = fakeWarmup({ ...OFF, fixedTemp: 200 }, {
      ignores: () => true, requestTakes: (name) => (name === 'query' ? 5000 : 19000)
    });
    const log = (l) => { if (/Restoring/.test(l)) restoreFrom = cloud.clock.t; };
    const { restored } = await run(cloud, { ...REAL, log });
    expect(restored).toBe(true); // nothing ever changed, and it says so only after checking
    expect(restoreFrom).not.toBeNull();
    expect(cloud.clock.t - restoreFrom).toBeLessThanOrEqual(10.5 * 60000);
  });

  test('and so do slow restore writes that are ignored', async () => {
    let restoreFrom = null;
    const cloud = fakeWarmup({ ...OFF, fixedTemp: 200 }, {
      ignores: (name, v, writes) => name !== 'deviceProgram' && (name === 'deviceFixed' || restoring(writes)),
      requestTakes: (name) => (name === 'query' ? 5000 : 19000)
    });
    const log = (l) => { if (/Restoring/.test(l)) restoreFrom = cloud.clock.t; };
    const { restored } = await run(cloud, { ...REAL, log });
    expect(restored).toBe(false);
    expect(restoreFrom).not.toBeNull();
    expect(cloud.clock.t - restoreFrom).toBeLessThanOrEqual(10.5 * 60000);
  });

  test('a computer that slept for an hour still restores the room', async () => {
    let slept = false;
    const cloud = fakeWarmup(OFF, { ignores: (name) => name === 'deviceOff' && !slept });
    const sleep = async (ms) => {
      cloud.clock.t += ms;
      if (!slept && sent(cloud, 'deviceOff').length) { slept = true; cloud.clock.t += 3600000; }
    };
    expect((await run(cloud, { ...REAL, sleep })).restored).toBe(true);
    expect(cloud.room.runMode).toBe('off');
  });

  test('the minutes of a restored override are worked out after the waits before it', async () => {
    const cloud = fakeWarmup({ runMode: 'override', targetTemp: 230, overrideTemp: 230, overrideDur: 42 }, { appliesAfter: { deviceProgram: 80000 } });
    const { restored } = await run(cloud, REAL);
    expect(restored).toBe(true);
    expect(Math.abs(cloud.overrideEnds() - 42 * 60000)).toBeLessThanOrEqual(30000);
  });
});

describe('probe-hold restore confirmation', () => {
  const stayedSeconds = (lines) => Number(/and still so ([\d.]+) s later/.exec(lines.join('\n'))[1]);

  test('starts over when the room stops matching', async () => {
    const cloud = fakeWarmup();
    let since = null;
    let backAt = null;
    const lines = [];
    const log = (l) => { lines.push(l); if (/Restoring/.test(l)) since = cloud.clock.t; };
    const sleep = async (ms) => {
      cloud.clock.t += ms;
      if (since === null || backAt !== null) return;
      if (cloud.room.brightness === 7) { cloud.room.brightness = 4; backAt = cloud.clock.t; }
      else if (cloud.clock.t - since >= 15000) cloud.room.brightness = 7;
    };
    const { restored } = await run(cloud, { ...REAL, log, sleep });
    expect(restored).toBe(true);
    expect(backAt).not.toBeNull();
    expect(cloud.clock.t - backAt).toBeGreaterThanOrEqual(25000);
  });

  test('counts a wait that Ctrl-C cut short towards how long it must stay', async () => {
    let holds = 0;
    const cloud = fakeWarmup({}, { ignores: (name) => name === 'deviceFixed' && ++holds === 1 });
    const signal = { aborted: false };
    const sleep = async (ms) => { cloud.clock.t += ms; if (cloud.clock.t >= 40000) signal.aborted = true; };
    const { restored, lines } = await run(cloud, { ...REAL, signal, sleep });
    expect(restored).toBe(true);
    expect(stayedSeconds(lines)).toBeGreaterThanOrEqual(80);
  });

  test('sends the later steps again once an earlier one succeeds', async () => {
    let failures = 0;
    const reject = (name, v, writes) => (name === 'deviceFixed' && restoring(writes) && failures++ === 0 ? 'busy' : null);
    const cloud = fakeWarmup({}, { reject });
    const { restored, lines } = await run(cloud, REAL);
    expect(restored).toBe(true);
    const names = cloud.writes.map(([n]) => n).filter((n) => /Fixed|Program|Override/.test(n));
    expect(names.slice(names.indexOf('deviceOverride') + 1)).toEqual(['deviceProgram', 'deviceFixed', 'deviceProgram']);
    // At once, not after finding the room left on the hold.
    expect(lines.join('\n')).not.toMatch(/not seen to stay/);
  });

  test('is not cut short by Ctrl-C', async () => {
    const cloud = fakeWarmup(OFF);
    const lines = [];
    const log = (l) => lines.push(l);
    const { signal, interrupt } = interruptible(log);
    const sleep = async (ms) => {
      cloud.clock.t += ms;
      if (lines.some((l) => /Restoring/.test(l))) interrupt();
    };
    const { restored } = await run(cloud, { ...REAL, log, signal, sleep });
    expect(restored).toBe(true);
    expect(signal.aborted).toBe(false);
    expect(lines.filter((l) => /Still restoring/.test(l)).length).toBeGreaterThan(1);
    expect(stayedSeconds(lines)).toBeGreaterThanOrEqual(25);
    expect(cloud.room.runMode).toBe('off');
  });
});
