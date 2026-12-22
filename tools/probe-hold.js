#!/usr/bin/env node
'use strict';

// Maintainer-only hardware check for the 4.0 "permanent hold" work.
//
// The published schema says what the Warmup API *accepts*, not what a real
// thermostat *does* (see CLAUDE.md working rule 2), so this asks real hardware
// before any plugin code depends on the answer.
//
//   node probe-hold.js                       read-only: setback, schedule, display
//   node probe-hold.js --write --room "Hall" also test one room, then restore it
//
// The write test:
//   1. deviceFixed    — does a permanent hold take, with no expiry?
//   2. brightness     — active + standby; is it readable back, does the panel change?
//   3. lock mutation  — the shipped query omits the sub-selection the schema
//                       demands; re-sends the CURRENT lock value both ways.
// The hold temperature is picked below the room's current reading so the test
// does not call for heat. Everything is put back at the end, including after
// an error or Ctrl-C, and the restore is read back rather than assumed.
//
// Credentials: WARMUP_USERNAME / WARMUP_PASSWORD, else the "warmup4ie" block
// of Homebridge's config.json (--config PATH to name one). They are sent only
// to Warmup's login endpoint and never printed. Output contains room names,
// temperatures and schedules, but no serial numbers, tokens or email address.
//
// Single file, no dependencies, so it can be copied to a Homebridge host.

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const REST_URL = 'https://api.warmup.com/apps/app/v1';
const GRAPHQL_URL = 'https://apil.warmup.com/graphql';
const APP_TOKEN = 'M=;He<Xtg"$}4N%5k{$:PD+WA"]D<;#PriteY|VTuA>_iyhs+vA"4lic{6-LqNM:';
const HEADERS = {
  'user-agent': 'WARMUP_APP', 'accept-encoding': 'br, gzip, deflate', 'accept': '*/*',
  'connection': 'close', 'content-type': 'application/json', 'app-token': APP_TOKEN,
  'app-version': '1.8.1', 'accept-language': 'en-gb', 'x-request-type': 'GraphQL'
};

// Read-only groups, each queried alone so one rejected field can't mask the rest.
const READ_GROUPS = [
  ['Mode and temperatures', 'runMode roomMode targetTemp currentTemp fixedTemp overrideTemp overrideDur comfortTemp sleepTemp awayTemp isSleepActive', ''],
  ['Device', '', 'type appFw timezone minTemp maxTemp lastPoll heatingTarget'],
  ['Setback', '', 'parameters { setbackTemp progMin progMax }'],
  ['Device-side mode', '', 'parameters { runMode fixedTemp overrideTemp overrideDur targetTemp localTime }'],
  ['Sleep', '', 'sleep { temperature isActive json }'],
  ['Schedule (room)', 'schedule', ''],
  ['Schedule (device)', '', 'parameters { schedule }'],
  ['Display', '', 'homeBG homeStyle parameters { brightness brightnessStdby audio }'],
  ['Lock and pending changes', '', 'parameters { lock changes sync }']
];

const Q_STATE = `query { user { owned { id rooms { id roomName runMode roomMode targetTemp currentTemp fixedTemp overrideTemp overrideDur
  thermostat4ies { minTemp maxTemp lastPoll parameters { brightness brightnessStdby lock } } } } } }`;

const M_FIXED = 'mutation($lid: Int!, $rid: Int, $temperature: Int!) { deviceFixed(lid: $lid, rid: $rid, temperature: $temperature) }';
const M_PROGRAM = 'mutation($lid: Int!, $rid: Int) { deviceProgram(lid: $lid, rid: $rid) }';
const M_OFF = 'mutation($lid: Int!, $rid: Int) { deviceOff(lid: $lid, rid: $rid) }';
const M_OVERRIDE = 'mutation($lid: Int!, $rid: Int, $temperature: Int!, $minutes: Int!) { deviceOverride(lid: $lid, rid: $rid, temperature: $temperature, minutes: $minutes) }';
const M_BRIGHTNESS = 'mutation($lid: Int!, $rid: Int, $value: Int!) { deviceAdvanced(lid: $lid, rid: $rid, brightness: $value) { id } }';
const M_BRIGHTNESS_STANDBY = 'mutation($lid: Int!, $rid: Int, $value: Int!) { deviceAdvanced(lid: $lid, rid: $rid, brightnessStandby: $value) { id } }';
const M_LOCK_SHIPPED = 'mutation($lid: Int!, $rid: Int!, $lock: Boolean!) { deviceAdvanced(lid: $lid, rid: $rid, lock: $lock) }';
const M_LOCK_SELECTED = 'mutation($lid: Int!, $rid: Int!, $lock: Boolean!) { deviceAdvanced(lid: $lid, rid: $rid, lock: $lock) { id } }';

// Modes we know how to put back. Holiday and frost are location-wide, so a
// single-room test would not be able to restore them faithfully.
const RESTORABLE = ['schedule', 'gradual', 'fixed', 'override', 'off'];

class Aborted extends Error {}

const celsius = (tenths) => (tenths === null || tenths === undefined ? 'n/a' : `${Number(tenths) / 10}°C`);
const isTenths = (v) => typeof v === 'number' && Number.isFinite(v);

// Belt and braces: drop anything identifying from the free-form Json fields.
// Wrapped in an object so a top-level field is matched by name too.
function showField(name, value) {
  const hide = (key, v) => (/serial|deviceSN|token|email|password|geo|city|address/i.test(key) ? '[hidden]' : v);
  return `${name}=${JSON.stringify(JSON.parse(JSON.stringify({ [name]: value }, hide))[name])}`;
}

// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------

async function post(fetchImpl, url, body, extraHeaders = {}) {
  const res = await fetchImpl(url, {
    method: 'POST', headers: { ...HEADERS, ...extraHeaders },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`response was not JSON: ${text.slice(0, 100)}`);
  }
}

async function connect({ username, password, fetchImpl }) {
  const login = await post(fetchImpl, REST_URL, {
    request: { email: username, password, method: 'userLogin', appId: 'WARMUP-APP-V001' }
  });
  const token = login.response && login.response.token;
  if (!token) throw new Error(`login failed: ${JSON.stringify(login.status || 'no token returned')}`);

  return async function gql(query, variables = {}) {
    const json = await post(fetchImpl, GRAPHQL_URL, { query, variables }, { 'warmup-authorization': token });
    if (json.errors && json.errors.length) throw new Error(json.errors.map((e) => e.message).join('; '));
    return json.data;
  };
}

async function readRooms(gql) {
  const owned = (await gql(Q_STATE)).user.owned || [];
  return owned.flatMap((loc) => (loc.rooms || []).map((r) => {
    const t = (r.thermostat4ies || [])[0] || {};
    const p = t.parameters || {};
    return {
      ...r, thermostat4ies: undefined, lid: loc.id, minTemp: t.minTemp, maxTemp: t.maxTemp,
      lastPoll: t.lastPoll, brightness: p.brightness, brightnessStdby: p.brightnessStdby, lock: p.lock
    };
  }));
}

// ---------------------------------------------------------------------------
// Read-only report
// ---------------------------------------------------------------------------

async function report(gql, log) {
  for (const [label, roomFields, thermoFields] of READ_GROUPS) {
    const thermo = thermoFields ? `thermostat4ies { ${thermoFields} }` : '';
    let owned;
    try {
      owned = (await gql(`query { user { owned { id rooms { id roomName ${roomFields} ${thermo} } } } }`)).user.owned || [];
    } catch (err) {
      log(`\n[rejected] ${label}: ${err.message}`);
      continue;
    }
    log(`\n[ok] ${label}`);
    owned.flatMap((loc) => loc.rooms || []).forEach((r) => {
      const { thermostat4ies, ...fields } = r;
      const { parameters, ...device } = (thermostat4ies || [])[0] || {};
      const bits = Object.entries({ ...fields, ...device, ...parameters })
        .filter(([k]) => k !== 'id' && k !== 'roomName')
        .map(([k, v]) => showField(k, v));
      log(`  ${r.roomName}: ${bits.join('  ') || '(no thermostat paired)'}`);
    });
  }
}

// ---------------------------------------------------------------------------
// Write test
// ---------------------------------------------------------------------------

// A hold that is distinguishable from what the room is doing now, inside the
// device's range, and below the current reading so nothing starts heating.
function pickHoldTemp(room) {
  const min = isTenths(room.minTemp) ? room.minTemp : 50;
  if (!isTenths(room.currentTemp)) return null;
  const taken = [room.targetTemp, room.fixedTemp, room.overrideTemp];
  const max = isTenths(room.maxTemp) ? room.maxTemp : 300;
  let t = Math.min(max, Math.floor((room.currentTemp - 20) / 5) * 5);
  while (t >= min && taken.includes(t)) t -= 5;
  return t >= min ? t : null;
}

// The writes that return a room to `before`, in order.
function restorePlan(before, touched) {
  const plan = [];
  if (touched.mode) {
    const fixedOk = isTenths(before.fixedTemp) && before.fixedTemp >= (before.minTemp ?? 50) && before.fixedTemp <= (before.maxTemp ?? 300);
    if (before.runMode === 'fixed') {
      plan.push(['fixed temperature', M_FIXED, { temperature: fixedOk ? before.fixedTemp : before.targetTemp }]);
    } else {
      // The test overwrote the room's stored fixed temperature; put that back
      // before returning to the original mode.
      if (fixedOk) plan.push(['stored fixed temperature', M_FIXED, { temperature: before.fixedTemp }]);
      // `off` and `override` sit on top of an underlying mode (roomMode) that
      // deviceFixed also changed. Without this, a room that was Off over a
      // schedule would come back as Off over a permanent hold.
      if (before.roomMode !== 'fixed') plan.push(['schedule', M_PROGRAM, {}]);
      if (before.runMode === 'off') plan.push(['off', M_OFF, {}]);
      else if (before.runMode === 'override') {
        plan.push(['override', M_OVERRIDE, { temperature: before.overrideTemp || before.targetTemp, minutes: Math.max(1, before.overrideDur || 1) }]);
      } else if (before.roomMode === 'fixed') plan.push(['schedule', M_PROGRAM, {}]);
    }
  }
  if (touched.brightness) plan.push(['brightness', M_BRIGHTNESS, { value: before.brightness }]);
  if (touched.brightnessStdby) plan.push(['standby brightness', M_BRIGHTNESS_STANDBY, { value: before.brightnessStdby }]);
  return plan;
}

function isRestored(before, now, touched) {
  if (touched.mode) {
    const scheduled = ['schedule', 'gradual'];
    const sameMode = scheduled.includes(before.runMode) ? scheduled.includes(now.runMode) : now.runMode === before.runMode;
    if (!sameMode || now.roomMode !== before.roomMode) return false;
    if (['fixed', 'override'].includes(before.runMode) && now.targetTemp !== before.targetTemp) return false;
  }
  if (touched.brightness && now.brightness !== before.brightness) return false;
  if (touched.brightnessStdby && now.brightnessStdby !== before.brightnessStdby) return false;
  return true;
}

function describe(r) {
  return `mode=${r.runMode}/${r.roomMode} target=${celsius(r.targetTemp)} fixed=${celsius(r.fixedTemp)} ` +
    `overrideMinutes=${r.overrideDur} brightness=${r.brightness} standby=${r.brightnessStdby} lock=${r.lock}`;
}

// `ctx`: { gql, log, ask, sleep, signal: { aborted }, timeoutMs, intervalMs }
async function writeTest(ctx, roomRef) {
  const { gql, log, ask, sleep, signal, timeoutMs = 90000, intervalMs = 5000 } = ctx;
  const rooms = await readRooms(gql);
  const wanted = String(roomRef).trim().toLowerCase();
  const matches = rooms.filter((r) => String(r.id) === wanted || String(r.roomName).trim().toLowerCase() === wanted);
  if (matches.length !== 1) {
    throw new Error(`${matches.length ? 'More than one' : 'No'} room matches "${roomRef}". Rooms: ` +
      rooms.map((r) => `${r.roomName} (${r.id})`).join(', '));
  }
  const before = matches[0];
  const ids = { lid: before.lid, rid: before.id };
  log(`\nTesting "${before.roomName}"\n  before: ${describe(before)}`);
  if (!RESTORABLE.includes(before.runMode)) {
    throw new Error(`Room is in "${before.runMode}" mode, which this script can't put back afterwards. Nothing was changed.`);
  }

  const touched = {};
  const results = [];
  const record = (name, outcome) => { results.push([name, outcome]); log(`  => ${name}: ${outcome}`); };
  const check = () => { if (signal.aborted) throw new Aborted('Interrupted'); };
  const readBack = async () => (await readRooms(gql)).find((r) => r.id === before.id && r.lid === before.lid) || {};
  const waitFor = async (predicate, { abortable = true } = {}) => {
    const started = Date.now();
    let now = {};
    for (;;) {
      if (abortable) check();
      let lastError = null;
      try {
        now = await readBack();
        if (predicate(now)) return { ok: true, now };
      } catch (err) { lastError = err; }
      if (Date.now() - started >= timeoutMs) {
        if (lastError) log(`  read-back failed: ${lastError.message}`);
        return { ok: false, now };
      }
      await sleep(intervalMs);
    }
  };

  let restored;
  try {
    // 1. Permanent hold
    const hold = pickHoldTemp(before);
    if (hold === null) {
      record('Permanent hold', 'SKIPPED — room is too cold to pick a safe test temperature');
    } else {
      check();
      log(`\n1. Holding at ${celsius(hold)} (below the room's ${celsius(before.currentTemp)}, so it should not heat)`);
      touched.mode = true; // before sending: a timed-out request may still land
      try {
        await gql(M_FIXED, { ...ids, temperature: hold });
        const { ok, now } = await waitFor((r) => r.runMode === 'fixed' && r.targetTemp === hold);
        log(`  after: ${describe(now)}`);
        record('Permanent hold', ok ? `WORKS — fixed at ${celsius(now.targetTemp)}, override minutes ${now.overrideDur}` : 'ACCEPTED BUT NOT APPLIED');
        const seen = ok && await ask(`  Does the thermostat on the wall show ${celsius(hold)}? [y/n, Enter to skip] `);
        if (seen) record('Hold visible on thermostat', seen);
      } catch (err) {
        if (err instanceof Aborted) throw err;
        record('Permanent hold', `REJECTED — ${err.message}`);
      }
    }

    // 2. Brightness, one level at a time
    for (const [field, label, mutation] of [
      ['brightness', 'Active brightness', M_BRIGHTNESS],
      ['brightnessStdby', 'Standby brightness', M_BRIGHTNESS_STANDBY]
    ]) {
      check();
      const original = before[field];
      if (!Number.isInteger(original) || original < 0 || original > 10) {
        record(label, `SKIPPED — current value is ${original}, so it could not be restored`);
        continue;
      }
      const value = original > 5 ? 2 : 9;
      log(`\n2. ${label}: ${original} -> ${value}`);
      touched[field] = true;
      try {
        await gql(mutation, { ...ids, value });
        const { ok, now } = await waitFor((r) => r[field] === value);
        record(label, ok ? `WORKS — reads back ${now[field]}` : `ACCEPTED BUT NOT APPLIED — still reads ${now[field]}`);
        const seen = ok && await ask('  Did the display itself change? Allow a minute. [y/n, Enter to skip] ');
        if (seen) record(`${label} visible on thermostat`, seen);
      } catch (err) {
        if (err instanceof Aborted) throw err;
        record(label, `REJECTED — ${err.message}`);
      }
    }

    // 3. Lock query shape. Re-sends the current value, so nothing changes.
    check();
    if (before.lock === null || before.lock === undefined) {
      record('Child lock query', 'SKIPPED — device does not report a lock state');
    } else {
      log('\n3. Child lock query shape (re-sending the current value)');
      for (const [label, query] of [['Lock query as shipped', M_LOCK_SHIPPED], ['Lock query per schema', M_LOCK_SELECTED]]) {
        check();
        try {
          await gql(query, { ...ids, lock: Boolean(before.lock) });
          record(label, 'ACCEPTED');
        } catch (err) {
          record(label, `REJECTED — ${err.message}`);
        }
      }
    }
  } catch (err) {
    if (!(err instanceof Aborted)) throw err;
    log('\nInterrupted — restoring the room before exiting.');
  } finally {
    restored = await restore();
  }
  return { results, restored };

  async function restore() {
    if (!Object.keys(touched).length) return true;
    log('\nRestoring…');
    let pending = restorePlan(before, touched);
    for (let attempt = 1; attempt <= 3 && pending.length; attempt++) {
      const failed = [];
      for (const step of pending) {
        // Later mode steps depend on earlier ones, so stop at the first failure.
        if (failed.length) { failed.push(step); continue; }
        try {
          await gql(step[1], { ...ids, ...step[2] });
        } catch (err) {
          log(`  ${step[0]} failed (attempt ${attempt} of 3): ${err.message}`);
          failed.push(step);
        }
      }
      pending = failed;
      if (pending.length && attempt < 3) await sleep(intervalMs);
    }
    const { ok, now } = pending.length ? { ok: false, now: {} } : await waitFor((r) => isRestored(before, r, touched), { abortable: false });
    if (ok) {
      log(`  restored: ${describe(now)}`);
    } else {
      log(`  !! COULD NOT CONFIRM THE RESTORE. Please check "${before.roomName}" in the MyHeating app.\n  !! It should be: ${describe(before)}`);
    }
    return ok;
  }
}

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = { write: false, room: null, config: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--write') opts.write = true;
    else if (arg === '--room' || arg === '--config') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${arg} needs a value`);
      opts[arg.slice(2)] = value;
    } else throw new Error(`Unknown option: ${arg}`);
  }
  if (opts.write !== Boolean(opts.room)) throw new Error('Use --write and --room together, e.g. --write --room "Hall"');
  return opts;
}

function findCredentials(opts, env = process.env, home = os.homedir()) {
  if (!opts.config && env.WARMUP_USERNAME && env.WARMUP_PASSWORD) {
    return { username: env.WARMUP_USERNAME, password: env.WARMUP_PASSWORD, source: 'environment' };
  }
  const candidates = opts.config ? [opts.config] : [
    env.UIX_CONFIG_PATH, '/var/lib/homebridge/config.json', path.join(home, '.homebridge', 'config.json')
  ].filter(Boolean);
  const problems = [];
  for (const file of candidates) {
    let config;
    try {
      config = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      // Not err.message: a JSON syntax error quotes the file, password included.
      problems.push(`${file}: ${err.code || 'not valid JSON'}`);
      continue;
    }
    const block = (config.platforms || []).find((p) => p.platform === 'warmup4ie' && p.username && p.password);
    if (block) return { username: block.username, password: block.password, source: file };
    problems.push(`${file}: no "warmup4ie" platform with a username and password`);
  }
  throw new Error(`No Warmup login found. Set WARMUP_USERNAME and WARMUP_PASSWORD, or use --config PATH.\n  ${problems.join('\n  ')}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const credentials = findCredentials(opts);
  const log = (line) => console.log(line);
  log(`Using the login from: ${credentials.source}`);
  const gql = await connect({ ...credentials, fetchImpl: fetch });
  log('Login OK');

  if (!opts.write) {
    await report(gql, log);
    log('\nRead-only: nothing was changed.');
    return;
  }

  const signal = { aborted: false };
  let wake = () => {};
  const interrupt = () => {
    console.log(signal.aborted ? '\nStill restoring — please wait.' : '\nStopping…');
    signal.aborted = true;
    wake();
  };
  // Closing the terminal breaks stdout; that must not kill the restore.
  process.stdout.on('error', () => {});
  process.stderr.on('error', () => {});
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  process.on('SIGHUP', interrupt);

  // An interrupt cuts the current wait short; later (restore) waits run in full.
  const sleep = (ms) => new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    wake = () => { clearTimeout(timer); resolve(); };
  });
  const ask = (question) => {
    if (!process.stdin.isTTY || signal.aborted) return Promise.resolve('');
    return new Promise((resolve) => {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const done = (answer) => { clearTimeout(timer); resolve(answer.trim()); rl.close(); };
      // Unattended, the room must not sit in its test state forever.
      const timer = setTimeout(() => done(''), 5 * 60 * 1000);
      rl.on('SIGINT', () => { interrupt(); done(''); });
      rl.on('close', () => done(''));
      wake = () => done('');
      rl.question(question, done);
    });
  };

  const { results, restored } = await writeTest({ gql, log, ask, sleep, signal }, opts.room);
  log('\nSummary');
  results.forEach(([name, outcome]) => log(`  ${name}: ${outcome}`));
  log(`  Room restored: ${restored ? 'yes' : 'NOT CONFIRMED — check the MyHeating app'}`);
  if (!restored) process.exitCode = 1;
}

module.exports = { connect, report, writeTest, pickHoldTemp, restorePlan, parseArgs, findCredentials };

if (require.main === module) {
  main().catch((err) => {
    console.error(`FAILED: ${err.message}`);
    process.exitCode = 1;
  });
}
