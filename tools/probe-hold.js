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
// The write test, on one room:
//   1. deviceFixed    — does a permanent hold take, with no expiry?
//   2. brightness     — active + standby; is it readable back, does the panel change?
//   3. lock mutation  — the shipped query omits the sub-selection the schema
//                       demands; re-sends the CURRENT lock value both ways.
//   4. deviceProgram  — releases the hold; what does fixedTemp read afterwards?
//   5. deviceOverride — two minutes, watched until it runs out; what does the
//                       room return to?
// It takes three to four minutes plus the time spent answering its questions, and
// longer if Warmup is slow or the override does not end (watched for up to seven
// minutes). Test temperatures are picked below the room's current reading so they
// do not call for heat, but the room is on its schedule after steps 4 and 5, and
// that may.
//
// The room is put back at the end, including after an error or Ctrl-C:
//   - The restore counts only once the room has read as it was for a while (25 s,
//     or twice the longest delay seen in the run), because Warmup can report the
//     state from before a write. It retries, and gives up after about ten minutes.
//   - A room that started on an override gets only the time that override had left.
//     If that has run out, the room goes to what lay underneath.
//   - A room whose starting state could not be put back is refused before any write.
//   - Not put back: the stored "last override" temperature, which the script cannot
//     write, and the stored fixed temperature where Warmup changes it by itself (it
//     seems to follow the target). Either is named at the end if it differs.
//
// Credentials: WARMUP_USERNAME / WARMUP_PASSWORD, else the "warmup4ie" block
// of Homebridge's config.json (--config PATH to name one). They are sent only
// to Warmup's login endpoint and never printed. Output contains room names,
// temperatures and schedules, but no serial numbers, location or room ids,
// tokens or email address. API responses are never printed whole: named fields are
// shown when the value looks like a temperature, time, mode or level, anything else
// is "[hidden]", and error messages have ids and embedded payloads masked.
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

// The room id is optional in the schema, and a write without one reaches every
// room, so the hold requires it. The other three match what the plugin ships.
const M_FIXED = 'mutation($lid: Int!, $rid: Int!, $temperature: Int!) { deviceFixed(lid: $lid, rid: $rid, temperature: $temperature) }';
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

const OVERRIDE_MINUTES = 2;
const WATCH_MINUTES = OVERRIDE_MINUTES + 5; // room for a slow or rounded-up end
const WATCH_EVERY_MS = 10000;
const QUICK_READS_FOR_MS = 10000;

const RESTORE_STAYS_MS = 25000;      // least time a restored room must keep reading as it was
const RESTORE_CHECK_EVERY_MS = 5000;
const RESTORE_RETRY_EVERY_MS = 15000;
const RESTORE_FOR_MS = 5 * 60000;      // no new attempt after this…
const RESTORE_SECOND_BY_MS = 8 * 60000; // …except a second one, when the first was slow
const RESTORE_AT_MOST_MS = 10 * 60000; // all waiting ends here, whatever it was for
const LONGEST_STEP_MS = 60000;         // a longer gap between two requests is a computer that slept

class Aborted extends Error {}

const celsius = (tenths) => (tenths === null || tenths === undefined ? 'n/a' : `${Number(tenths) / 10}°C`);
const isTenths = (v) => typeof v === 'number' && Number.isFinite(v);
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const minutesAndSeconds = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

// Free-form Json fields can hold anything, so this shows only what is known to be
// harmless: a scalar under a key listed here, in the shape of a small number, a
// time, a version or a plain word. The rest is hidden, and so is a key that is not
// a plain word, since an id can be a key.
const SHOWN_KEYS = new Set(`runMode roomMode mode progMode type appFw timezone localTime lastPoll heatingTarget
  targetTemp currentTemp fixedTemp overrideTemp overrideDur comfortTemp sleepTemp awayTemp minTemp maxTemp setbackTemp
  temp temperature target setback comfort progMin progMax isSleepActive isActive active enabled
  day days weekday start end from to time startTime endTime hour minute hours minutes duration
  brightness brightnessStdby brightnessStandby homeBG homeStyle audio lock`.toLowerCase().split(/\s+/));
// Our own fields that hold something free-form: a number or word there could be an id.
const FREE_FORM_KEYS = new Set(['schedule', 'json', 'changes', 'sync']);
const SAFE_NUMBER = /^-?\d{1,4}(\.\d{1,3})?$/;
const SAFE_VERSION = /^\d{1,3}(\.\d{1,3}){1,3}$/;
const SAFE_TIME = /^(\d{4}-\d\d-\d\d[T ])?\d{1,2}:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:?\d\d)?$/;
const SAFE_WORDS = /^[A-Za-z]{1,20}([ _/-][A-Za-z]{1,20}){0,4}$/; // schedule, anti_frost, Europe/Lisbon

function showField(name, value) {
  const safe = (key, v) => {
    const k = key.toLowerCase();
    if (Array.isArray(v)) return v.map((item) => safe(key, item));
    if (v && typeof v === 'object') {
      let hidden = 0;
      return Object.fromEntries(Object.entries(v).map(([inner, item]) =>
        [/^[A-Za-z]{1,20}(_[A-Za-z]{1,20})*$/.test(inner) ? inner : `[hidden ${++hidden}]`, safe(inner, item)]));
    }
    if (v === null || v === undefined || typeof v === 'boolean') return v;
    if (typeof v === 'string' && /^\s*[{[]/.test(v)) {
      try {
        return safe(key, JSON.parse(v));
      } catch {
        return '[hidden: broken JSON]';
      }
    }
    const text = String(v);
    const named = SHOWN_KEYS.has(k);
    if ((named || FREE_FORM_KEYS.has(k)) && (/^[01]?$/.test(text) || SAFE_TIME.test(text))) return v;
    if (named && (SAFE_NUMBER.test(text) || SAFE_WORDS.test(text))) return v;
    if (k === 'appfw' && SAFE_VERSION.test(text)) return v;
    return '[hidden]';
  };
  return `${name}=${JSON.stringify(safe(name, value))}`;
}

// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------

// Responses carry location and room ids, so none is ever printed. A server's
// error message can quote them, or a whole payload, so that is masked too.
function clean(message) {
  return String(message)
    .replace(/[{[]+\s*"[\s\S]*$/, '[payload hidden]')
    .replace(/\S+@\S+/g, '[hidden]')
    .replace(/[\w-]{24,}/g, '[hidden]')
    .replace(/\d+/g, '#')
    .slice(0, 200);
}

function serverMessages(text) {
  try {
    const messages = JSON.parse(text).errors.map((e) => e.message).filter((m) => typeof m === 'string');
    return messages.length ? `: ${clean(messages.join('; '))}` : '';
  } catch {
    return '';
  }
}

async function post(fetchImpl, url, body, extraHeaders = {}) {
  const res = await fetchImpl(url, {
    method: 'POST', headers: { ...HEADERS, ...extraHeaders },
    body: JSON.stringify(body), signal: AbortSignal.timeout(20000)
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}${serverMessages(text)}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`response was not JSON (HTTP ${res.status}, ${text.length} characters)`);
  }
}

async function connect({ username, password, fetchImpl }) {
  const login = await post(fetchImpl, REST_URL, {
    request: { email: username, password, method: 'userLogin', appId: 'WARMUP-APP-V001' }
  });
  const token = login.response && login.response.token;
  if (!token) {
    const result = clean((login.status && login.status.result) || 'unknown');
    const code = login.response && login.response.errorCode;
    throw new Error(`login failed (result: ${result}, error code: ${Number.isInteger(code) ? code : 'none'})`);
  }

  return async function gql(query, variables = {}) {
    const json = await post(fetchImpl, GRAPHQL_URL, { query, variables }, { 'warmup-authorization': token });
    if (json.errors && json.errors.length) throw new Error(clean(json.errors.map((e) => e.message).join('; ')));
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
function pickHoldTemp(room, avoid = []) {
  const min = isTenths(room.minTemp) ? room.minTemp : 50;
  if (!isTenths(room.currentTemp)) return null;
  const taken = [room.targetTemp, room.fixedTemp, room.overrideTemp, ...avoid];
  const max = isTenths(room.maxTemp) ? room.maxTemp : 300;
  let t = Math.min(max, Math.floor((room.currentTemp - 20) / 5) * 5);
  while (t >= min && taken.includes(t)) t -= 5;
  return t >= min ? t : null;
}

const isScheduled = (mode) => mode === 'schedule' || mode === 'gradual';
const inRange = (room, t) => isTenths(t) && t >= (room.minTemp ?? 50) && t <= (room.maxTemp ?? 300);

// Why a room in this state could not be put back, or null if it can.
// `off` and `override` sit on top of an underlying mode (roomMode) that
// deviceFixed also changes, so that has to be known and writable as well.
function cannotRestore(room) {
  const { runMode, roomMode, targetTemp, fixedTemp, overrideDur } = room;
  if (!RESTORABLE.includes(runMode)) return `Room is in "${runMode}" mode, which this script can't put back afterwards.`;
  const expected = isScheduled(runMode) ? ['program'] : runMode === 'fixed' ? ['fixed'] : ['program', 'fixed'];
  if (!expected.includes(roomMode)) return `Room is in "${runMode}" mode over "${roomMode}", which this script can't put back afterwards.`;
  if (runMode === 'fixed' && !inRange(room, targetTemp)) {
    return `Room is held at ${celsius(targetTemp)}, outside its own range, so the hold can't be put back afterwards.`;
  }
  if (runMode === 'fixed' && fixedTemp !== targetTemp) {
    return `Room is held at ${celsius(targetTemp)} but its fixed temperature reads ${celsius(fixedTemp)}, so the hold can't be put back afterwards.`;
  }
  if (runMode !== 'fixed' && roomMode === 'fixed' && !inRange(room, fixedTemp)) {
    return `Room is in "${runMode}" mode over a permanent hold whose temperature reads ${celsius(fixedTemp)}, so the hold can't be put back afterwards.`;
  }
  if (runMode === 'override') {
    if (!inRange(room, targetTemp)) return `Room is overridden to ${celsius(targetTemp)}, outside its own range, so that can't be put back afterwards.`;
    if (!Number.isInteger(overrideDur) || overrideDur < 1) {
      return `Room is on an override that reads ${overrideDur} minutes left, so its end can't be put back afterwards.`;
    }
    // fixedTemp seems to follow the target, so an equal value may not be the hold's.
    if (roomMode === 'fixed' && fixedTemp === targetTemp) {
      return 'Room is on an override over a permanent hold, and the temperature of that hold can\'t be told from the override\'s, so it can\'t be put back afterwards.';
    }
  }
  return null;
}

const STORED_FIXED = 'stored fixed temperature';

// The writes that return a room to `before`, in order, each with the part of
// `touched` it puts back and, for a mode, what the room reads once it has taken.
// `leftMs` is what remains of an override the room started on; its minutes are
// worked out when it is sent.
function restorePlan(before, touched, leftMs = 0) {
  const plan = [];
  const add = (part, label, mutation, vars, shows) => plan.push({ part, label, mutation, vars, shows });
  const fix = (label, temperature) => add('mode', label, M_FIXED, { temperature }, (r) => r.runMode === 'fixed' && r.targetTemp === temperature);
  if (touched.mode) {
    if (before.runMode === 'fixed') fix('fixed temperature', before.targetTemp);
    else if (before.roomMode === 'fixed') fix('underlying fixed temperature', before.fixedTemp);
    else {
      // The test overwrote the room's stored fixed temperature; put that back
      // before returning to the original mode.
      if (inRange(before, before.fixedTemp)) fix(STORED_FIXED, before.fixedTemp);
      add('mode', 'schedule', M_PROGRAM, {}, (r) => isScheduled(r.runMode) && r.roomMode === 'program');
    }
    if (before.runMode === 'off') add('mode', 'off', M_OFF, {}, (r) => r.runMode === 'off');
    if (before.runMode === 'override' && leftMs > 0) {
      add('mode', 'override', M_OVERRIDE, { temperature: before.targetTemp }, (r) => r.runMode === 'override');
    }
  }
  if (touched.brightness) add('brightness', 'brightness', M_BRIGHTNESS, { value: before.brightness });
  if (touched.brightnessStdby) add('brightnessStdby', 'standby brightness', M_BRIGHTNESS_STANDBY, { value: before.brightnessStdby });
  return plan;
}

const wholeMinutes = (ms) => Math.max(1, Math.round(ms / 60000));

// What an override gives way to when it ends.
const underneath = (room) => (room.roomMode === 'fixed'
  ? { ...room, runMode: 'fixed', targetTemp: room.fixedTemp, overrideDur: 0 }
  : { ...room, runMode: 'schedule', targetTemp: null, overrideDur: 0 });

// fixedTemp counts only where a hold is what is being restored. Elsewhere it seems
// to follow the target on real hardware, so it is reported rather than required.
function isRestored(before, now, touched, leftMs = 0) {
  if (touched.mode) {
    const goals = before.runMode !== 'override' ? [before] : [
      ...(leftMs > 0 ? [before] : []),
      ...(leftMs < 60000 ? [underneath(before)] : []) // whole minutes only, so it may end early
    ];
    const matches = (goal) => now.roomMode === goal.roomMode &&
      (isScheduled(goal.runMode) ? isScheduled(now.runMode) : now.runMode === goal.runMode) &&
      (goal.roomMode !== 'fixed' || now.fixedTemp === goal.fixedTemp) &&
      (!['fixed', 'override'].includes(goal.runMode) || now.targetTemp === goal.targetTemp);
    if (!goals.some(matches)) return false;
  }
  if (touched.brightness && now.brightness !== before.brightness) return false;
  if (touched.brightnessStdby && now.brightnessStdby !== before.brightnessStdby) return false;
  return true;
}

function modeLine(r) {
  return `mode=${r.runMode}/${r.roomMode} target=${celsius(r.targetTemp)} fixed=${celsius(r.fixedTemp)} ` +
    `override=${celsius(r.overrideTemp)} overrideMinutes=${r.overrideDur}`;
}

function describe(r) {
  return `${modeLine(r)} brightness=${r.brightness} standby=${r.brightnessStdby} lock=${r.lock}`;
}

// `ctx`: { gql, log, ask, sleep, signal: { aborted }, clock, timeoutMs, intervalMs }
async function writeTest(ctx, roomRef) {
  const { gql, log, ask, sleep, signal, clock = Date.now, timeoutMs = 90000, intervalMs = 5000 } = ctx;
  const readAt = clock();
  const rooms = await readRooms(gql);
  const wanted = String(roomRef).trim().toLowerCase();
  const matches = rooms.filter((r) => String(r.id) === wanted || String(r.roomName).trim().toLowerCase() === wanted);
  if (matches.length !== 1) {
    throw new Error(`${matches.length ? 'More than one' : 'No'} room matches "${roomRef}". Rooms: ` +
      rooms.map((r) => r.roomName).join(', ') + (matches.length ? '. Rename one in the MyHeating app first.' : ''));
  }
  const before = matches[0];
  if (!Number.isInteger(before.lid) || !Number.isInteger(before.id)) {
    throw new Error('Warmup gave no usable id for this room, and a write without one reaches every room. Nothing was changed.');
  }
  const ids = { lid: before.lid, rid: before.id };
  log(`\nTesting "${before.roomName}"\n  before: ${describe(before)}`);
  const refusal = cannotRestore(before);
  if (refusal) throw new Error(`${refusal} Nothing was changed.`);
  const overrideLeft = () => (before.runMode === 'override' ? readAt + before.overrideDur * 60000 - clock() : 0);

  const touched = {};
  const results = [];
  const record = (name, outcome) => { results.push([name, outcome]); log(`  => ${name}: ${outcome}`); };
  const check = () => { if (signal.aborted) throw new Aborted('Interrupted'); };
  // Time spent, not counting a computer that slept through part of it.
  let spentMs = 0;
  let lastTick = clock();
  const spent = () => {
    const t = clock();
    spentMs += Math.min(t - lastTick, LONGEST_STEP_MS);
    lastTick = t;
    return spentMs;
  };
  const readBack = async () => {
    spent();
    return (await readRooms(gql)).find((r) => r.id === before.id && r.lid === before.lid) || {};
  };
  let slowest = 0; // longest a write has taken to show, or was waited for in vain
  const waitFor = async (predicate, { abortable = true, limitMs = timeoutMs } = {}) => {
    const started = clock();
    const since = () => clock() - started;
    let now = {};
    let missedAt = null; // when the last request that did not show it was sent
    for (;;) {
      if (abortable && signal.aborted) slowest = Math.max(slowest, since());
      if (abortable) check();
      const sentAt = since();
      let lastError = null;
      try {
        now = await readBack();
        if (predicate(now)) {
          slowest = Math.max(slowest, since());
          return { ok: true, now, started, sentAt, missedAt, tookMs: since() };
        }
        missedAt = sentAt;
      } catch (err) { lastError = err; }
      if (since() >= limitMs) {
        slowest = Math.max(slowest, since());
        if (lastError) log(`  read-back failed: ${lastError.message}`);
        return { ok: false, unread: Boolean(lastError) || !now.runMode, now, started, tookMs: since() };
      }
      // Short gaps at first: the times that matter to the plugin are a few seconds.
      await sleep(since() < QUICK_READS_FOR_MS ? Math.min(intervalMs, 1000) : intervalMs);
    }
  };
  const logTiming = ({ ok, tookMs, sentAt, missedAt }) => log(ok
    ? `  read back after ${seconds(tookMs)}: the request sent ${seconds(sentAt)} after the write was accepted showed it` +
      (missedAt === null ? '' : `, the one sent ${seconds(missedAt)} after did not`)
    : `  not read back within ${seconds(tookMs)}`);
  const notApplied = ({ unread }) => (unread ? 'UNKNOWN — accepted, but the room could not be read back' : 'ACCEPTED BUT NOT APPLIED');

  // The mode can change before the temperatures follow, so look once more.
  const settle = async (first) => {
    await sleep(WATCH_EVERY_MS);
    check();
    let later = {};
    try { later = await readBack(); } catch (err) { log(`  read-back failed: ${err.message}`); }
    if (!later.runMode) return first;
    if (describe(later) !== describe(first)) log(`  ${seconds(WATCH_EVERY_MS)} later: ${describe(later)}`);
    return later;
  };

  // Follows the override until Warmup stops reporting it, printing each change.
  const watchRunOut = async ({ now: first, started }) => {
    const since = () => clock() - started;
    let seen = first;
    let printedAt = since();
    let lastReadAt = printedAt;
    let lastFailed = false;
    log(`  during: ${describe(first)}`);
    while (since() < WATCH_MINUTES * 60000) {
      await sleep(WATCH_EVERY_MS);
      check();
      let read;
      lastFailed = true;
      try {
        read = await readBack();
      } catch (err) {
        log(`  +${minutesAndSeconds(since())} read-back failed: ${err.message}`);
        continue;
      }
      if (!read.runMode) continue;
      lastFailed = false;
      lastReadAt = since();
      if (read.runMode !== 'override') {
        const at = minutesAndSeconds(since());
        log(`  +${at} ran out: ${describe(read)}`);
        const end = await settle(read);
        record('Override running out', `ENDED after ${at} — ${modeLine(end)}`);
        return;
      }
      if (describe(read) !== describe(seen) || since() - printedAt >= 60000) {
        log(`  +${minutesAndSeconds(since())} still overridden: ${describe(read)}`);
        seen = read;
        printedAt = since();
      }
    }
    if (lastFailed) {
      record('Override running out', `UNKNOWN after ${WATCH_MINUTES} minutes — no read has worked since ` +
        `+${minutesAndSeconds(lastReadAt)}, when it was still running`);
      return;
    }
    record('Override running out', `STILL RUNNING after ${WATCH_MINUTES} minutes, overrideMinutes=${seen.overrideDur}`);
  };

  let restored;
  try {
    // 1. Permanent hold
    const hold = pickHoldTemp(before);
    let held = false;
    if (hold === null) {
      record('Permanent hold', 'SKIPPED — room is too cold to pick a safe test temperature');
    } else {
      check();
      log(`\n1. Holding at ${celsius(hold)} (below the room's ${celsius(before.currentTemp)}, so it should not heat)`);
      touched.mode = true; // before sending: a timed-out request may still land
      try {
        await gql(M_FIXED, { ...ids, temperature: hold });
        const change = await waitFor((r) => r.runMode === 'fixed' && r.targetTemp === hold);
        const { ok, now } = change;
        held = ok;
        logTiming(change);
        log(`  after: ${describe(now)}`);
        record('Permanent hold', ok ? `WORKS — fixed at ${celsius(now.targetTemp)}, override minutes ${now.overrideDur}` : notApplied(change));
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
        const change = await waitFor((r) => r[field] === value);
        const { ok, now } = change;
        logTiming(change);
        record(label, ok ? `WORKS — reads back ${now[field]}` : notApplied(change) + (change.unread ? '' : ` — still reads ${now[field]}`));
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

    // 4. Release the hold. The restore writes the old fixed temperature back
    // before anything else, so only this step shows what a release leaves.
    check();
    if (!held) {
      record('Hold released', 'SKIPPED — no hold took, so there is nothing to release');
    } else {
      log('\n4. Releasing the hold (back to the schedule)');
      try {
        await gql(M_PROGRAM, ids);
        const change = await waitFor((r) => ['schedule', 'gradual'].includes(r.runMode) && r.roomMode === 'program');
        logTiming(change);
        log(`  after: ${describe(change.now)}`);
        if (!change.ok) {
          record('Hold released', notApplied(change));
        } else {
          const { fixedTemp } = await settle(change.now);
          record('Hold released', `RELEASED — fixed temperature now reads ${celsius(fixedTemp)} (the hold was ${celsius(hold)})`);
        }
      } catch (err) {
        if (err instanceof Aborted) throw err;
        record('Hold released', `REJECTED — ${err.message}`);
      }
    }

    // 5. An override running out
    check();
    log('\n5. Override running out');
    try {
      const current = await readBack();
      const temp = pickHoldTemp(current, [hold]);
      if (temp === null) {
        record('Override running out', 'SKIPPED — no safe test temperature below the room reading');
      } else {
        log(`  before: ${describe(current)}`);
        log(`  Overriding to ${celsius(temp)} for ${OVERRIDE_MINUTES} minutes, then watching for up to ` +
          `${WATCH_MINUTES} minutes. Ctrl-C stops and restores.`);
        touched.mode = true;
        await gql(M_OVERRIDE, { ...ids, temperature: temp, minutes: OVERRIDE_MINUTES });
        const change = await waitFor((r) => r.runMode === 'override' && r.targetTemp === temp);
        logTiming(change);
        if (change.ok) {
          await watchRunOut(change);
        } else {
          log(`  after: ${describe(change.now)}`);
          record('Override running out', notApplied(change));
        }
      }
    } catch (err) {
      if (err instanceof Aborted) throw err;
      record('Override running out', `FAILED — ${err.message}`);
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
    signal.restoring = true;
    log('\nRestoring… (about a minute; up to about ten if Warmup is slow or does not answer)');
    const startedAt = spent();
    const restoringFor = () => spent() - startedAt;
    const done = new Set(); // labels of the accepted steps that still stand
    let saidRanOut = false;
    let ok = false;

    for (let attempt = 1; ; attempt++) {
      const left = overrideLeft();
      if (touched.mode && before.runMode === 'override' && left <= 0) sayRanOut();
      const plan = restorePlan(before, touched, left);
      await send(plan, attempt);
      const allAccepted = plan.every((step) => done.has(step.label));

      let now;
      if (allAccepted) {
        const change = await staysRestored();
        if (change.ok) {
          log(`  read back as it was after ${seconds(change.firstMs)}, and still so ${seconds(change.stayedMs)} later`);
          log(`  restored: ${describe(change.now)}`);
          noteDifferences(change.now);
          ok = true;
          break;
        }
        now = change.now;
        log(`  ${now ? `accepted, but the room was not seen to stay as it was: ${describe(now)}` : 'accepted, but the room could not be read back'}`);
      }
      const soFar = restoringFor();
      if (soFar >= (attempt === 1 ? RESTORE_SECOND_BY_MS : RESTORE_FOR_MS)) break;
      log(`  Not restored yet; trying again (${minutesAndSeconds(soFar)} so far, gives up after about ${minutesAndSeconds(RESTORE_AT_MOST_MS)} at most).`);
      if (!allAccepted) {
        await sleep(RESTORE_RETRY_EVERY_MS);
        now = await readBack().catch(() => null);
      }
      // Send again whatever did not stick, but leave alone what reads right: an
      // Off room should not be switched on and off while another step is retried.
      if (now && now.runMode) {
        for (const { part, label } of plan) {
          if (label !== STORED_FIXED && !isRestored(before, now, { [part]: true }, overrideLeft())) done.delete(label);
        }
      }
    }

    if (!ok) {
      const goal = before.runMode === 'override' && overrideLeft() <= 0 ? underneath(before) : before;
      log(`  !! COULD NOT CONFIRM THE RESTORE. Please check "${before.roomName}" in the MyHeating app.\n  !! It should be: ${describe(goal)}`);
      try {
        log(`  !! It reads now: ${describe(await readBack())}`);
      } catch (err) {
        log(`  !! It could not be read: ${err.message}`);
      }
    }
    return ok;

    function sayRanOut() {
      if (saidRanOut) return;
      saidRanOut = true;
      log(`  The override the room started on has run out since, so the room goes back to what lay underneath: ${modeLine(underneath(before))}`);
    }

    // A failed step does not hold the later ones back, so a room that was Off
    // still gets Off. Later steps depend on earlier ones, so once an earlier one
    // is accepted they are sent again, in order.
    async function send(plan, attempt) {
      for (const [i, { part, label, mutation, vars, shows }] of plan.entries()) {
        if (done.has(label)) continue;
        spent();
        const values = { ...ids, ...vars };
        if (label === 'override') {
          // Worked out only now: the steps before it may have waited.
          const left = overrideLeft();
          if (left <= 0) {
            sayRanOut();
            done.add(label);
            continue;
          }
          values.minutes = wholeMinutes(left);
          log(`  The room started on an override with ${before.overrideDur} minutes left. About ${values.minutes} remain, ` +
            'so it is set for that long and ends when it would have.');
        }
        try {
          await gql(mutation, values);
        } catch (err) {
          log(`  ${label} failed (attempt ${attempt}): ${err.message}`);
          continue;
        }
        done.add(label);
        const later = plan.slice(i + 1).filter((step) => step.part === part);
        later.forEach((step) => done.delete(step.label));
        // Let each mode show before sending the next: were this one to land last,
        // it would undo the rest.
        if (later.length) {
          const limitMs = Math.min(timeoutMs, Math.max(15000, 2 * slowest), RESTORE_AT_MOST_MS - restoringFor());
          await waitFor(shows, { abortable: false, limitMs });
        }
      }
    }

    // One matching read proves little: it can be the state from before the
    // restore, with a write still to land. So the room must match, and still
    // match after longer than any write in this run has taken to show.
    async function staysRestored() {
      const sentAt = clock();
      const stayMs = Math.max(RESTORE_STAYS_MS, 2 * slowest);
      const patienceMs = Math.max(stayMs, timeoutMs);
      let matchedAt = null;
      let now = null;
      let lastError = '';
      for (;;) {
        const askedAt = clock();
        try {
          const read = await readBack();
          if (read.runMode) {
            now = read;
            if (!isRestored(before, read, touched, overrideLeft())) matchedAt = null;
            else if (matchedAt === null) matchedAt = clock();
            else if (askedAt - matchedAt >= stayMs) return { ok: true, now, firstMs: matchedAt - sentAt, stayedMs: askedAt - matchedAt };
          }
        } catch (err) {
          if (err.message !== lastError) log(`  read-back failed: ${err.message}`);
          lastError = err.message;
        }
        const waited = clock() - sentAt;
        if (waited >= patienceMs + (matchedAt === null ? 0 : stayMs) || restoringFor() >= RESTORE_AT_MOST_MS) return { ok: false, now };
        await sleep(RESTORE_CHECK_EVERY_MS);
      }
    }

    function noteDifferences(now) {
      const goal = before.runMode === 'override' && now.runMode !== 'override' ? underneath(before) : before;
      if (now.overrideTemp !== before.overrideTemp) {
        log(`  Note: the last override temperature now reads ${celsius(now.overrideTemp)} ` +
          `(it was ${celsius(before.overrideTemp)}); this script cannot set it back.`);
      }
      if (now.fixedTemp !== before.fixedTemp) {
        log(`  Note: the stored fixed temperature now reads ${celsius(now.fixedTemp)} ` +
          `(it was ${celsius(before.fixedTemp)}); ` + (now.fixedTemp === now.targetTemp ? 'it reads the same as the target.'
          : inRange(before, before.fixedTemp) ? 'the write to put it back did not take.' : 'this script cannot set it back to that.'));
      }
      if (now.runMode !== goal.runMode) log(`  Note: the mode now reads ${now.runMode} (it was ${goal.runMode}); both follow the schedule.`);
      if (goal.targetTemp !== null && now.targetTemp !== goal.targetTemp) {
        log(`  Note: the target now reads ${celsius(now.targetTemp)} (it was ${celsius(goal.targetTemp)})` +
          `${isScheduled(goal.runMode) ? '; the schedule may have moved on.' : '.'}`);
      }
    }
  }
}

// Ctrl-C ends the test, never the restore: before it, an interrupt cuts the
// current wait short; during it, it only gets an answer.
function interruptible(log) {
  const signal = { aborted: false, restoring: false };
  const state = {
    signal,
    wake: () => {},
    interrupt() {
      if (signal.restoring) {
        log('\nStill restoring — please wait. It stops by itself, after about ten minutes at most.');
        return;
      }
      log(signal.aborted ? '\nStill stopping — please wait.' : '\nStopping…');
      signal.aborted = true;
      state.wake();
    },
    sleep: (ms) => new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      state.wake = () => { clearTimeout(timer); resolve(); };
    })
  };
  return state;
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

  const stopper = interruptible(log);
  const { signal, interrupt, sleep } = stopper;
  // Closing the terminal breaks stdout; that must not kill the restore.
  process.stdout.on('error', () => {});
  process.stderr.on('error', () => {});
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  process.on('SIGHUP', interrupt);

  const ask = (question) => {
    if (!process.stdin.isTTY || signal.aborted) return Promise.resolve('');
    return new Promise((resolve) => {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const done = (answer) => { clearTimeout(timer); resolve(answer.trim()); rl.close(); };
      // Unattended, the room must not sit in its test state forever.
      const timer = setTimeout(() => done(''), 5 * 60 * 1000);
      rl.on('SIGINT', () => { interrupt(); done(''); });
      rl.on('close', () => done(''));
      stopper.wake = () => done('');
      rl.question(question, done);
    });
  };

  const { results, restored } = await writeTest({ gql, log, ask, sleep, signal }, opts.room);
  log('\nSummary');
  results.forEach(([name, outcome]) => log(`  ${name}: ${outcome}`));
  log(`  Room restored: ${restored ? 'yes' : 'NOT CONFIRMED — check the MyHeating app'}`);
  if (!restored) process.exitCode = 1;
}

module.exports = { connect, report, writeTest, pickHoldTemp, interruptible, parseArgs, findCredentials };

if (require.main === module) {
  main().catch((err) => {
    console.error(`FAILED: ${err.message}`);
    process.exitCode = 1;
  });
}
