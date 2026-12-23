'use strict';

// A stand-in for the Warmup cloud. A test drives the real client against it with
// only `fetch` replaced, and can then check what was sent and how the rooms
// ended. Time comes from `Date.now()` and `setTimeout`, so Jest's fake timers
// control it.
//
// What a write does to a room follows what a real account was seen to do where
// that is known. The rest is assumed, not observed: what a room reads under Frost
// Protection, what it returns to when a Vacation is cancelled, and that a write
// with no room id reaches every room (which the schema says of an optional one).

const { makeResponse, stubFetch, REST_URL, GRAPHQL_URL } = require('./helpers');

const LOCATION_ID = 12345;

function newRoom(fields) {
  return {
    roomName: `Room ${fields.id}`,
    runMode: 'schedule',
    roomMode: 'program',
    targetTemp: 190,
    currentTemp: 210,
    scheduleTemp: 190,      // what the schedule asks for; not on the wire
    fixedTemp: 200,
    overrideTemp: 0,
    overrideDur: 0,
    comfortTemp: 200,
    minTemp: 50,
    maxTemp: 300,
    lock: 0,
    brightness: 10,         // screen brightness while in use; not on the wire
    brightnessStdby: 7,     // standby screen brightness, 0 to 10
    hasThermostat: true,
    ...fields
  };
}

// An override that has run out: back to what lies underneath.
function asOfNow(state) {
  if (state.runMode !== 'override' || !state.overrideEnds || Date.now() < state.overrideEnds) return state;
  const held = state.roomMode === 'fixed';
  return {
    ...state,
    runMode: held ? 'fixed' : 'schedule',
    targetTemp: held ? state.fixedTemp : state.scheduleTemp,
    overrideTemp: 0,
    overrideDur: 0
  };
}

// What each write does to one room.
const WRITES = {
  deviceFixed: (state, { temperature }) => ({
    runMode: 'fixed', roomMode: 'fixed', fixedTemp: temperature, targetTemp: temperature, overrideDur: 0
  }),
  deviceProgram: (state) => ({
    runMode: 'schedule', roomMode: 'program', targetTemp: state.scheduleTemp, overrideDur: 0
  }),
  deviceOff: () => ({ runMode: 'off', targetTemp: 0, overrideDur: 0 }),
  deviceOverride: (state, { temperature, minutes }) => ({
    runMode: 'override',
    targetTemp: temperature,
    overrideTemp: temperature,
    overrideDur: minutes,
    overrideEnds: Date.now() + minutes * 60000
  }),
  deviceFrost: (state) => ({ runMode: 'anti_frost', targetTemp: state.minTemp }),
  deviceHoliday: (state, { temperature }) => ({
    runMode: 'holiday', targetTemp: temperature, beforeHoliday: state.beforeHoliday || { ...state }
  }),
  cancelHoliday: (state) => (state.beforeHoliday ? { ...state.beforeHoliday, beforeHoliday: undefined } : {}),
  // One mutation for the lock and both screen brightnesses. The two levels both
  // send `value`: the document says which of them it is for.
  deviceAdvanced: (state, { lock, value }, argument) => {
    if (value === undefined) return { lock: lock ? 1 : 0 };
    return argument === 'brightness' ? { brightness: value } : { brightnessStdby: value };
  }
};

// A short name for each write, for `sent()`.
const NAMES = {
  deviceFixed: (v) => `hold ${v.temperature / 10}`,
  deviceProgram: () => 'schedule',
  deviceOff: () => 'off',
  deviceOverride: (v) => `override ${v.temperature / 10}`,
  deviceFrost: () => 'frost',
  deviceHoliday: (v) => `holiday ${v.temperature / 10}`,
  cancelHoliday: () => 'cancel holiday',
  deviceAdvanced: (v, argument) => {
    if (v.value !== undefined) return `${argument === 'brightness' ? 'in use' : 'screen'} ${v.value}`;
    return v.lock ? 'lock' : 'unlock';
  }
};

const graphqlError = (message) => ({ data: null, errors: [{ message }] });
const pause = (ms) => (ms ? new Promise((resolve) => setTimeout(resolve, ms)) : undefined);
// What `AbortSignal.timeout` leaves the client with.
const timedOut = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });

function parse(url, body) {
  if (url === REST_URL && body.request && body.request.method === 'userLogin') {
    return { op: 'login', variables: {} };
  }
  if (url !== GRAPHQL_URL) throw new Error(`simulated Warmup: unexpected request to ${url}`);
  const { query, variables } = body;
  if (query.startsWith('query')) return { op: 'query', variables, query };
  const op = /\{\s*(\w+)\s*\(/.exec(query)[1];
  if (!WRITES[op]) throw new Error(`simulated Warmup: unknown mutation ${op}`);
  // Which argument of the document takes `$value`, where one does.
  const argument = /(\w+):\s*\$value\b/.exec(query)?.[1];
  return { op, variables, query, argument };
}

// The first variable the document declares as required (`$rid: Int!`) and the
// request leaves out.
function missingVariable({ query, variables }) {
  for (const [, name, type] of query.matchAll(/\$(\w+):\s*(\w+)!/g)) {
    if (variables[name] === undefined || variables[name] === null) {
      return `Variable "$${name}" of required type "${type}!" was not provided.`;
    }
  }
  return null;
}

// Behaviour of a request, when it is not to be the ordinary one. All optional:
//
//   gate         a promise the request waits for before it reaches Warmup
//   arriveAfter  milliseconds before it reaches Warmup
//   drop         it never reaches Warmup: the client times out
//   http         answered with this HTTP status, and nothing done
//   refuse       an error answer, and nothing done. For a login `true` or the
//                REST errorCode (101 is a wrong email or password); otherwise
//                `true` or the GraphQL message
//   ignore       accepted, but nothing changes
//   showAfter    milliseconds before readings show the change
//   answer       what a write answers instead of `true`
//   answerAfter  milliseconds between Warmup acting and the answer
//   lose         Warmup acts, but the answer never arrives: the client times out
class SimulatedWarmup {
  constructor(rooms = [{ id: 100001 }]) {
    this.locationId = LOCATION_ID;
    this.noLocation = false;
    // Every request, in the order sent: { op, variables, at }.
    this.requests = [];
    this._rooms = new Map();
    this._once = new Map();
    this._standing = new Map();
    this._logins = 0;
    rooms.forEach((room) => this.add(room));
    this.fetch = this.fetch.bind(this);
  }

  // Replaces `fetch`; returns the function that puts it back.
  install() {
    return stubFetch(this.fetch);
  }

  // ---- what a test arranges -------------------------------------------------

  // For the next request of this kind: 'login', 'query', a mutation's name, or
  // '*' for any. Calls queue up.
  next(op, behaviour) {
    const queue = this._once.get(op) || [];
    queue.push(behaviour);
    this._once.set(op, queue);
  }

  // For every request of this kind until changed; `null` ends it. A function is
  // asked each time, with { op, variables }.
  always(op, behaviour) {
    if (behaviour) this._standing.set(op, behaviour);
    else this._standing.delete(op);
  }

  // The next request of this kind waits until `release()`.
  hold(op, behaviour = {}) {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    this.next(op, { ...behaviour, gate });
    return { release };
  }

  // ---- changes made elsewhere, in the app or on the wall --------------------

  // The same writes, without a request: apply('deviceOff', { rid }). With no
  // `rid` the write reaches every room.
  apply(op, variables = {}, { showAfter, argument } = {}) {
    const ids = variables.rid === undefined || variables.rid === null ? [...this._rooms.keys()] : [variables.rid];
    ids.forEach((id) => {
      const room = this._rooms.get(id);
      this.change(id, WRITES[op](asOfNow(room.state), variables, argument), { showAfter });
    });
  }

  // Any field of a room, as it is. `showAfter` delays what readings show.
  change(id, fields, { showAfter = 0 } = {}) {
    const room = this._rooms.get(id);
    room.state = { ...asOfNow(room.state), ...fields };
    room.shown.push({ from: Date.now() + showAfter, state: room.state });
  }

  add(fields) {
    const state = newRoom(fields);
    this._rooms.set(state.id, { state, shown: [{ from: -Infinity, state }] });
  }

  remove(id) {
    this._rooms.delete(id);
  }

  // ---- what a test looks at -------------------------------------------------

  // The room as it now is in Warmup, whether or not a reading shows it yet.
  room(id) {
    return { ...asOfNow(this._rooms.get(id).state) };
  }

  // Every write sent, in order, as "hold 22 100001" or "frost house".
  sent() {
    return this.requests
      .filter(({ op }) => WRITES[op])
      .map(({ op, variables, argument }) => `${NAMES[op](variables, argument)} ${variables.rid ?? 'house'}`);
  }

  count(op) {
    return this.requests.filter((request) => request.op === op).length;
  }

  // ---- the transport --------------------------------------------------------

  async fetch(url, init) {
    const request = parse(url, JSON.parse(init.body));
    this.requests.push({
      op: request.op, variables: request.variables, argument: request.argument, at: Date.now()
    });
    const rule = this._ruleFor(request);
    if (rule.gate) await rule.gate;
    await pause(rule.arriveAfter);
    if (rule.drop) throw timedOut();
    const response = rule.http
      ? makeResponse({}, { ok: false, status: rule.http })
      : makeResponse(this._act(request, rule));
    await pause(rule.answerAfter);
    if (rule.lose) throw timedOut();
    return response;
  }

  _ruleFor({ op, variables }) {
    for (const key of [op, '*']) {
      const queue = this._once.get(key);
      if (queue && queue.length) return queue.shift();
    }
    const standing = this._standing.get(op) || this._standing.get('*');
    if (typeof standing === 'function') return standing({ op, variables }) || {};
    return standing || {};
  }

  _act(request, rule) {
    const { op, variables } = request;
    if (op === 'login') {
      if (rule.refuse) {
        const errorCode = rule.refuse === true ? 101 : rule.refuse;
        return { status: { result: 'error' }, response: { errorCode } };
      }
      return { status: { result: 'success' }, response: { token: `token-${++this._logins}` } };
    }
    if (rule.refuse) return graphqlError(rule.refuse === true ? 'Operation failed' : rule.refuse);
    if (op === 'query') return this._reading();

    const missing = missingVariable(request);
    if (missing) return graphqlError(missing);
    if (variables.rid !== undefined && variables.rid !== null && !this._rooms.has(variables.rid)) {
      return graphqlError(`Room ${variables.rid} not found`);
    }
    if (!rule.ignore) this.apply(op, variables, { showAfter: rule.showAfter, argument: request.argument });
    if (op === 'deviceAdvanced') return { data: { [op]: { id: variables.rid } } };
    return { data: { [op]: rule.answer === undefined ? true : rule.answer } };
  }

  _reading() {
    const rooms = [...this._rooms.values()].map(({ shown }) => {
      const now = Date.now();
      return wireRoom(asOfNow(shown.findLast((entry) => entry.from <= now).state));
    });
    const owned = this.noLocation ? [] : [{ id: this.locationId, name: 'Home', rooms }];
    return { data: { user: { owned } } };
  }
}

// A room as `OwnedAndRooms` returns it: an air-probe thermostat.
function wireRoom(state) {
  const thermostat = {
    heatingTarget: 'air',
    airTemp: String(state.currentTemp),
    minTemp: state.minTemp,
    maxTemp: state.maxTemp,
    lastPoll: 1,
    isFaultAir: false,
    isFaultFloor1: false,
    isFaultFloor2: false,
    parameters: { outputStatus: 0, lock: state.lock, brightnessStdby: state.brightnessStdby }
  };
  return {
    id: state.id,
    roomName: state.roomName,
    runMode: state.runMode,
    roomMode: state.roomMode,
    targetTemp: state.targetTemp,
    currentTemp: state.currentTemp,
    mainTemp: state.currentTemp,
    mainLabel: 'air',
    secondaryTemp: 900,
    secondaryLabel: 'floor',
    overrideDur: state.overrideDur,
    overrideTemp: state.overrideTemp,
    fixedTemp: state.fixedTemp,
    comfortTemp: state.comfortTemp,
    energy: '0.00',
    cost: '0.00',
    total: 0,
    thermostat4ies: state.hasThermostat ? [thermostat] : []
  };
}

module.exports = { SimulatedWarmup, LOCATION_ID };
