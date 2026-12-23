// Random runs from fixed seeds: the real client against the simulated Warmup,
// with changes from HomeKit (to rooms and to the two switches), changes made
// elsewhere and requests that go wrong, in any order. A run that breaks a rule is
// reported with its steps.
//
// RANDOM_RUNS sets how many runs, RANDOM_SEED runs one of them alone.

const { SimulatedWarmup } = require('../simulated-warmup');
const { runPlugin, Characteristic } = require('../simulated-homebridge');

const RUNS = Number(process.env.RANDOM_RUNS) || 1000;
const FIRST = 100001;
const OFF_MODES = ['off', 'holiday', 'anti_frost'];
const PER_ROOM = ['deviceOff', 'deviceProgram', 'deviceOverride', 'deviceFixed', 'deviceAdvanced'];
const WRITES = [...PER_ROOM, 'deviceFrost', 'deviceHoliday', 'cancelHoliday'];
const MODES = { off: 0, heat: 1, auto: 3 };

// A small seeded generator (mulberry32).
function generator(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function run(seed) {
  const random = generator(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  const holdMode = pick(['permanent', 'permanent', 'timed']);
  const rooms = Array.from({ length: pick([1, 2, 3]) }, (_, index) => ({
    id: FIRST + index,
    ...pick([
      { runMode: 'schedule' },
      { runMode: 'fixed', roomMode: 'fixed', targetTemp: 230, fixedTemp: 230 },
      { runMode: 'off', targetTemp: 0 },
      { runMode: 'override', targetTemp: 240, overrideTemp: 240, overrideDur: 600 }
    ])
  }));
  const ids = rooms.map((room) => room.id);

  const warmup = new SimulatedWarmup(rooms);
  // Every fourth run starts with both screen levels set, and in most of those the
  // first one sent is slow, refused or not answered. The seed alone decides, so no
  // other draw changes.
  const levels = seed % 4 === 0 ? { screenLevelInUse: 6, screenLevelStandby: 3 } : null;
  if (levels) {
    const firstSend = [null, { answerAfter: 3000 }, { refuse: true }, { lose: true }][(seed / 4) % 4];
    if (firstSend) warmup.next('deviceAdvanced', firstSend);
  }
  const steps = [`holdMode ${holdMode}; rooms ${rooms.map((room) => `${room.id} ${room.runMode}`).join(', ')}`
    + `${levels ? '; screen levels set' : ''}`];
  const problems = [];
  const started = Date.now();
  const say = (step) => steps.push(`${String(Date.now() - started).padStart(7)} ms  ${step}`);
  const short = (id) => `room ${id - FIRST + 1}`;

  // Since when each room has been Off, and who turned it off.
  const offSince = new Map();
  const answered = new Map();             // when the plugin last heard "done"
  // Temperatures asked on their own, by "room:tenths". `alone` holds when, and
  // loses a room's entries to a Heat for it, which may take them into its hold.
  const alone = new Map();
  const everAlone = new Set();
  const note = (by) => ids.forEach((id) => {
    const off = OFF_MODES.includes(warmup.room(id).runMode);
    if (!off) offSince.delete(id);
    else if (!offSince.has(id)) offSince.set(id, { at: Date.now(), by });
  });
  note('start');

  const apply = warmup.apply.bind(warmup);
  let outside = false;
  warmup.apply = (op, variables, options) => {
    const { rid, temperature } = variables;
    if (!outside && (op === 'deviceFixed' || op === 'deviceOverride')) {
      const asked = alone.get(`${rid}:${temperature}`);
      const off = offSince.get(rid);
      // In permanent mode a temperature on its own must not turn on a room that
      // was Off when it was asked (in timed mode it is an override, as in 3.x).
      // A room turned off elsewhere counts only once a reading had time to show
      // it, and the plugin was not still going by its own write.
      if (holdMode === 'permanent' && asked !== undefined && off && OFF_MODES.includes(warmup.room(rid).runMode)) {
        const known = off.by === 'plugin'
          ? off.at <= asked
          : off.at + 3500 <= asked && asked - (answered.get(rid) ?? -Infinity) >= 15000;
        if (known) problems.push(`${temperature / 10}° on its own turned on ${short(rid)}, Off since ${off.at - started} ms`);
      }
      // Heat never holds the minimum: only a temperature on its own can.
      if (op === 'deviceFixed' && temperature === 50 && !everAlone.has(`${rid}:50`)) {
        problems.push(`the minimum was held in ${short(rid)} without being asked for on its own`);
      }
    }
    apply(op, variables, options);
    note(outside ? 'outside' : 'plugin');
  };

  const send = warmup.fetch;
  warmup.fetch = async (url, init) => {
    const before = warmup.requests.length;
    const promise = send(url, init);
    const { op, variables } = warmup.requests[before];
    // A document for one room declares its id; the two for the whole house do not.
    const oneRoom = PER_ROOM.includes(op) && String(JSON.parse(init.body).query).includes('$rid');
    if (WRITES.includes(op)) {
      say(`  sent ${warmup.sent().at(-1)}`);
      if (oneRoom && !(Number.isInteger(variables.rid) && variables.rid > 0)) {
        problems.push(`${op} without a room id`);
      }
      if (holdMode === 'timed' && op === 'deviceFixed') problems.push('timed mode sent a hold');
      if (holdMode === 'permanent' && op === 'deviceOverride') problems.push('permanent mode sent an override');
    }
    const response = await promise;
    const text = await response.text();
    // A screen level says nothing of what a room is doing.
    if (WRITES.includes(op) && response.ok && variables.value === undefined) {
      const { data } = JSON.parse(text);
      if (data && data[op] !== false) {
        (oneRoom ? [variables.rid] : ids).forEach((id) => answered.set(id, Date.now()));
      }
    }
    return { ok: response.ok, status: response.status, text: async () => text };
  };
  const restoreFetch = warmup.install();
  const plugin = await runPlugin({ holdMode, ...levels }, { fresh: false });

  let written = 0;
  let settled = 0;
  const call = (step, promise) => {
    say(step);
    written++;
    promise.then((result) => { settled++; say(`  told ${result}: ${step}`); });
  };
  let next = 60;
  const temperature = () => {
    if (random() < 0.12) return 5;
    next += 1;
    return next / 10;
  };
  const askAlone = (id, value) => {
    alone.set(`${id}:${Math.round(value * 10)}`, Date.now());
    everAlone.add(`${id}:${Math.round(value * 10)}`);
  };
  const askMode = (id, name) => {
    if (name !== 'heat') return;
    [...alone.keys()].filter((key) => key.startsWith(`${id}:`)).forEach((key) => alone.delete(key));
  };

  const actions = {
    temperature: () => {
      const id = pick(ids);
      const value = temperature();
      askAlone(id, value);
      call(`${short(id)}: ${value}°`, plugin.temperature(id, value));
    },
    mode: () => {
      const id = pick(ids);
      const name = pick(Object.keys(MODES));
      askMode(id, name);
      call(`${short(id)}: ${name}`, plugin.mode(id, MODES[name]));
    },
    together: () => {
      const id = pick(ids);
      const name = pick(Object.keys(MODES));
      const value = temperature();
      const first = pick(['mode', 'temperature']);
      const step = `${short(id)}: ${name} and ${value}° in one request, ${first} first`;
      const writes = [() => plugin.mode(id, MODES[name]), () => plugin.temperature(id, value)];
      if (first === 'temperature') writes.reverse();
      askMode(id, name);
      writes.forEach((write) => call(step, write()));
    },
    lock: () => {
      const id = pick(ids);
      call(`${short(id)}: lock`, plugin.lock(id, pick([0, 1])));
    },
    switch: () => {
      const kind = pick(['frost', 'vacation']);
      const on = pick([true, false]);
      call(`${kind} ${on ? 'on' : 'off'}`, plugin.flip(kind, on));
    },
    scene: () => {
      const kind = pick(['frost', 'vacation']);
      const on = pick([true, false]);
      const changes = ids.filter(() => random() < 0.6).map((id) => [id, pick(Object.keys(MODES))]);
      const writes = changes.map(([id, name]) => () => plugin.mode(id, MODES[name]));
      const listed = pick(['first', 'last']);
      writes[listed === 'first' ? 'unshift' : 'push'](() => plugin.flip(kind, on));
      const step = `${kind} ${on ? 'on' : 'off'}, listed ${listed}, with `
        + `${changes.map(([id, name]) => `${short(id)} ${name}`).join(', ') || 'no room'} in one request`;
      changes.forEach(([id, name]) => askMode(id, name));
      writes.forEach((write) => call(step, write()));
    },
    outside: () => {
      const rid = pick(ids);
      const op = pick(['deviceOff', 'deviceProgram', 'deviceFixed', 'deviceFrost', 'deviceHoliday', 'cancelHoliday']);
      const house = ['deviceFrost', 'deviceHoliday', 'cancelHoliday'].includes(op);
      const showAfter = pick([0, 0, 1400]);
      say(`outside: ${op} on ${house ? 'the house' : short(rid)}, shown after ${showAfter} ms`);
      outside = true;
      warmup.apply(op, house ? { temperature: 50 } : { rid, temperature: 170 }, { showAfter });
      outside = false;
    },
    trouble: () => {
      const [name, op, behaviour] = pick([
        ['the next change times out', '*write', { drop: true }],
        ['the next change is made but not answered', '*write', { lose: true }],
        ['the next change is refused', '*write', { refuse: true }],
        ['the next change is answered false', '*write', { ignore: true, answer: false }],
        ['the next change is slow', '*write', { answerAfter: 3000 }],
        ['the next change shows late', '*write', { showAfter: 1400 }],
        ['the next reading times out', 'query', { drop: true }],
        ['the next reading fails', 'query', { http: 500 }],
        ['the next reading is slow', 'query', { answerAfter: 2500 }]
      ]);
      say(name);
      if (op === 'query') warmup.next('query', behaviour);
      else trouble.push(behaviour);
    },
    wait: () => {
      const ms = pick([0, 100, 299, 300, 600, 1500, 2500, 6000, 15000, 40000]);
      say(`wait ${ms} ms`);
      return advance(ms);
    }
  };
  // Behaviour queued for the next change of any kind.
  const trouble = [];
  warmup.always('*', ({ op }) => (WRITES.includes(op) ? trouble.shift() : undefined));

  const weighted = [
    'temperature', 'temperature', 'temperature', 'mode', 'mode', 'mode', 'together', 'together',
    'switch', 'switch', 'scene', 'scene',
    'lock', 'outside', 'outside', 'outside', 'trouble', 'trouble', 'wait', 'wait', 'wait', 'wait', 'wait', 'wait'
  ];
  const count = 8 + Math.floor(random() * 10);
  for (let step = 0; step < count; step++) await actions[pick(weighted)]();
  await advance(200000);

  // In permanent mode the tile of an Off room shows what Heat would hold. Nothing
  // queued may go wrong now, and a poll goes by first, as a tile is as old as the
  // last reading. Then each such room is asked for Heat.
  const offRooms = () => (holdMode === 'permanent' ? ids.filter((id) => warmup.room(id).runMode === 'off') : []);
  if (offRooms().length) {
    trouble.length = 0;
    warmup._once.clear();
    await advance(60000);
    const tiles = offRooms().map((id) => [id, plugin.thermostat(id, Characteristic.TargetTemperature).value]);
    tiles.forEach(([id, shown]) => {
      askMode(id, 'heat');
      call(`${short(id)}: heat, its tile showing ${shown}°`, plugin.mode(id, MODES.heat));
    });
    await advance(20000);
    tiles.forEach(([id, shown]) => {
      const { runMode, fixedTemp } = warmup.room(id);
      if (runMode !== 'fixed' || fixedTemp !== Math.round(shown * 10)) {
        problems.push(`the tile of ${short(id)} showed ${shown}°, and Heat left it ${runMode} at ${fixedTemp / 10}°`);
      }
    });
  }

  if (settled !== written) problems.push(`${written - settled} callers were never answered`);
  const { platform } = plugin;
  if (platform._unsentTemperatures.size) problems.push('a temperature was left waiting');
  if ([...platform._roomWrites.values()].some((writes) => writes.pending)) problems.push('a queue was left busy');
  if (platform._step) problems.push('a change was left out of the queues');
  if (levels) {
    // Once each, whatever came of it: no poll sends a level.
    ids.flatMap((id) => [`in use 6 ${id}`, `screen 3 ${id}`]).forEach((level) => {
      const times = warmup.sent().filter((write) => write === level).length;
      if (times !== 1) problems.push(`"${level}" was sent ${times} times`);
    });
  }

  platform.shutdown();
  restoreFetch();
  jest.clearAllTimers();
  return problems.length ? `seed ${seed}: ${[...new Set(problems)].join('; ')}\n${steps.join('\n')}` : null;
}

describe('random runs', () => {
  beforeAll(() => jest.useFakeTimers());
  afterAll(() => jest.useRealTimers());

  test('no rule is broken', async () => {
    const seeds = process.env.RANDOM_SEED
      ? [Number(process.env.RANDOM_SEED)]
      : Array.from({ length: RUNS }, (_, index) => index + 1);
    const flagged = [];
    for (const seed of seeds) {
      const report = await run(seed);
      if (report) flagged.push(report);
    }

    const report = flagged.length
      ? `${flagged.length} of ${seeds.length} runs flagged:\n\n${flagged.join('\n\n')}`
      : '';
    expect(report).toBe('');
  }, 300000);       // about 40 s; slower machines need the room
});
