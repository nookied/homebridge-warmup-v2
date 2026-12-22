'use strict';

// tools/probe-hold.js writes to somebody's real heating, so what matters here
// is that it always puts the room back — and says so when it can't.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { connect, report, writeTest, pickHoldTemp, parseArgs, findCredentials } = require('../../tools/probe-hold');

// Minimal stateful stand-in for the Warmup cloud.
function fakeWarmup(initial = {}, { reject = () => null } = {}) {
  const room = {
    id: 7, roomName: 'Hall', runMode: 'schedule', roomMode: 'program', targetTemp: 50, currentTemp: 215,
    fixedTemp: 200, overrideTemp: 0, overrideDur: 0, brightness: 4, brightnessStdby: 2, lock: 0, ...initial
  };
  const writes = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    const reply = (json) => ({ ok: true, status: 200, text: async () => JSON.stringify(json) });
    if (body.request) return reply({ status: { result: 'success' }, response: { token: 'secret-token' } });
    const { query, variables: v } = body;
    if (query.startsWith('query')) {
      const { brightness, brightnessStdby, lock, ...rest } = room;
      const device = { deviceSN: 'SN-123', minTemp: 50, maxTemp: 300, lastPoll: 1, parameters: { brightness, brightnessStdby, lock } };
      return reply({ data: { user: { owned: [{ id: 1, rooms: [{ ...rest, thermostat4ies: [device] }] }] } } });
    }
    const name = /\{ (device\w+)\(/.exec(query)[1];
    const message = reject(name, v, writes);
    if (message) return reply({ errors: [{ message }] });
    writes.push([name, v]);
    if (name === 'deviceFixed') Object.assign(room, { runMode: 'fixed', roomMode: 'fixed', fixedTemp: v.temperature, targetTemp: v.temperature });
    if (name === 'deviceProgram') Object.assign(room, { runMode: 'schedule', roomMode: 'program', targetTemp: 50 });
    if (name === 'deviceOff') Object.assign(room, { runMode: 'off', targetTemp: 50 });
    if (name === 'deviceOverride') Object.assign(room, { runMode: 'override', roomMode: 'program', overrideTemp: v.temperature, targetTemp: v.temperature, overrideDur: v.minutes });
    if (query.includes('brightness:')) room.brightness = v.value;
    if (query.includes('brightnessStandby:')) room.brightnessStdby = v.value;
    return reply({ data: { [name]: true } });
  };
  return { room, writes, fetchImpl };
}

async function run(cloud, overrides = {}) {
  const lines = [];
  const gql = await connect({ username: 'me@example.com', password: 'hunter2', fetchImpl: cloud.fetchImpl });
  const ctx = {
    gql, log: (l) => lines.push(l), ask: async () => '', sleep: async () => {},
    signal: { aborted: false }, timeoutMs: 0, intervalMs: 0, ...overrides
  };
  return { ...(await writeTest(ctx, 'hall')), lines };
}

describe('probe-hold write test', () => {
  test.each([
    ['schedule', {}],
    ['fixed', { runMode: 'fixed', roomMode: 'fixed', targetTemp: 200 }],
    ['override', { runMode: 'override', targetTemp: 230, overrideTemp: 230, overrideDur: 42 }],
    ['off over a schedule', { runMode: 'off' }],
    ['off over a fixed temperature', { runMode: 'off', roomMode: 'fixed' }]
  ])('restores a room that started in %s', async (_name, initial) => {
    const cloud = fakeWarmup(initial);
    const before = { ...cloud.room };
    const { results, restored } = await run(cloud);
    expect(results.filter(([, outcome]) => outcome.startsWith('WORKS'))).toHaveLength(3);
    expect(restored).toBe(true);
    expect(cloud.room).toEqual(before);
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
    expect(cloud.room).toEqual(before);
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
