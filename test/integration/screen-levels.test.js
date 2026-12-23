// The two screen brightness levels of config.json, in use and standby: each is
// sent to every room once when it is set or changed. Run with the real client
// against the simulated Warmup.

const util = require('util');
const { Warmup4IE } = require('../../src/lib/warmup4ie');
const { SimulatedWarmup } = require('../simulated-warmup');
const { runPlugin, Service, Characteristic } = require('../simulated-homebridge');
const { stubGraphQLClient } = require('../helpers');

const FIRST = 100001;
const SECOND = 100002;
const OFF = 0;
const HEAT = 1;
const IN_USE = 'screenLevelInUse';
const STANDBY = 'screenLevelStandby';
const BOTH = { screenLevelInUse: 6, screenLevelStandby: 3 };
const LIGHT = { enableScreenBrightness: true };
const STANDBY_WITH_LIGHT = { ...LIGHT, screenLevelStandby: 3 };

// The room query in full, as it was before these settings.
const roomQuery = (parameters) => `
  query OwnedAndRooms {
    user {
      owned {
        id
        name
        rooms {
          id
          roomName
          runMode
          roomMode
          targetTemp
          currentTemp
          mainTemp
          mainLabel
          secondaryTemp
          secondaryLabel
          overrideDur
          overrideTemp
          fixedTemp
          comfortTemp
          energy
          cost
          total
          thermostat4ies {
            deviceSN
            heatingTarget
            appFw
            wifiFw
            airTemp
            floor1Temp
            floor2Temp
            minTemp
            maxTemp
            lastPoll
            isFaultAir
            isFaultFloor1
            isFaultFloor2
            parameters { ${parameters} }
          }
        }
      }
    }
  }
`.trim();

describe('the write of the level in use', () => {
  const DOCUMENT = 'mutation DeviceAdvancedInUse($lid: Int!, $rid: Int!, $value: Int!) '
    + '{ deviceAdvanced(lid: $lid, rid: $rid, brightness: $value) { id } }';

  test('is a document of its own, with the room id required', async () => {
    const { client, captured } = stubGraphQLClient(Warmup4IE);

    await client.setRoomInUseBrightness(123, 7);

    expect(captured).toEqual([{ query: DOCUMENT, variables: { lid: 12345, rid: 123, value: 7 } }]);
  });

  test.each([undefined, null, NaN, 0, -1, 1.5, '100001'])('with room id %p sends nothing and rejects', async (roomId) => {
    const { client, captured } = stubGraphQLClient(Warmup4IE);

    await expect(client.setRoomInUseBrightness(roomId, 7)).rejects.toThrow(/no room id/);

    expect(captured).toEqual([]);
  });
});

describe('the screen levels of config.json', () => {
  let warmup;
  let restoreFetch;
  let plugin;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    if (plugin) plugin.platform.shutdown();
    plugin = null;
    restoreFetch();
    jest.useRealTimers();
  });

  // Rooms are numbered from FIRST. `arrange` acts on the simulated Warmup before
  // the plugin starts.
  async function start(config, rooms = [{}], arrange = () => {}) {
    warmup = new SimulatedWarmup(rooms.map((room, index) => ({ id: FIRST + index, ...room })));
    arrange(warmup);
    restoreFetch = warmup.install();
    plugin = await runPlugin(config);
  }

  // Homebridge stops and starts again, restoring the tiles from its cache.
  async function restart(config) {
    const cached = [...plugin.platform.accessories.values()];
    plugin.platform.shutdown();
    plugin = await runPlugin(config, { cached });
  }

  // As after a power cut: each tile comes back with the context last saved.
  async function powerCut(config) {
    const { saved } = plugin.platform.api;
    const cached = [...plugin.platform.accessories.values()];
    plugin.platform.shutdown();
    cached.forEach((accessory) => {
      accessory.context = saved.findLast((save) => save.UUID === accessory.UUID).context;
    });
    plugin = await runPlugin(config, { cached });
  }

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  // Past a change's 300 ms wait.
  const settle = () => advance(600);
  const poll = () => advance(plugin.platform.refresh * 1000);
  // What `act` made the plugin send.
  async function sending(act) {
    const before = warmup.sent().length;
    await act();
    return warmup.sent().slice(before);
  }
  const logged = (level) => plugin.log[level].mock.calls.map((args) => util.format(...args));

  const uuidOf = (roomId) => `UUID(warmup4ie:${roomId})`;
  // The saves of a room's tile after it was registered.
  const updates = (roomId) => plugin.platform.api.saved
    .filter((save) => save.how === 'update' && save.UUID === uuidOf(roomId));

  const light = (roomId = FIRST) => plugin.tile(roomId).getService(Service.Lightbulb);
  const onOf = (roomId) => light(roomId).getCharacteristic(Characteristic.On);
  const brightnessOf = (roomId) => light(roomId).getCharacteristic(Characteristic.Brightness);
  const shown = (roomId) => [onOf(roomId).value, brightnessOf(roomId).value];
  const told = (written) => written.then(() => 'success', (err) => err.status);
  // A change from the light, past its wait.
  async function after(written) {
    await settle();
    return written;
  }
  const turn = (value) => after(told(onOf().write(value)));
  const dim = (percent) => after(told(brightnessOf().write(percent)));

  describe('when they are sent', () => {
    test.each([{}, LIGHT])('with %o, each level goes once to each room', async (config) => {
      await start({ ...BOTH, ...config }, [{}, {}]);

      expect(warmup.sent().sort()).toEqual([
        `in use 6 ${FIRST}`, `in use 6 ${SECOND}`, `screen 3 ${FIRST}`, `screen 3 ${SECOND}`
      ]);
      // Nothing is read first.
      expect(warmup.count('query')).toBe(1);
      expect(warmup.room(FIRST)).toMatchObject({ brightness: 6, brightnessStdby: 3 });
      expect(warmup.room(SECOND)).toMatchObject({ brightness: 6, brightnessStdby: 3 });
      expect(light() !== undefined).toBe(Boolean(config.enableScreenBrightness));

      await advance(10 * 60000);
      expect(warmup.sent()).toHaveLength(4);
    });

    // `writes` to each of the two rooms, in the order `sorted` gives them.
    const toBoth = (...writes) => [FIRST, SECOND].flatMap((id) => writes.map((write) => `${write} ${id}`)).sort();
    const sorted = async (act) => (await sending(act)).sort();

    test('a restart sends nothing, and a changed level is sent alone', async () => {
      await start(BOTH, [{}, {}]);

      expect(await sending(() => restart(BOTH))).toEqual([]);
      expect(await sorted(() => restart({ ...BOTH, screenLevelStandby: 4 }))).toEqual(toBoth('screen 4'));
      expect(await sorted(() => restart({ screenLevelInUse: 9, screenLevelStandby: 4 }))).toEqual(toBoth('in use 9'));
    });

    test('both emptied, then set again, sends both', async () => {
      await start(BOTH, [{}, {}]);

      expect(await sending(() => restart({}))).toEqual([]);
      expect(await sorted(() => restart(BOTH))).toEqual(toBoth('in use 6', 'screen 3'));
    });

    test('the emptied level is forgotten before the start saves the tile', async () => {
      await start(BOTH);
      await restart({});

      expect(await sending(() => powerCut(BOTH))).toEqual([`in use 6 ${FIRST}`, `screen 3 ${FIRST}`]);
    });

    test.each([undefined, null, '', '  '])('%p is empty: nothing sent, no warning, and the level forgotten', async (value) => {
      await start(BOTH);

      expect(await sending(() => restart({ screenLevelInUse: value, screenLevelStandby: value }))).toEqual([]);
      expect(logged('warn')).toEqual([]);
      expect(await sending(() => restart(BOTH))).toEqual([`in use 6 ${FIRST}`, `screen 3 ${FIRST}`]);
    });

    test('a failed start sends nothing: the levels go after the one that succeeds', async () => {
      await start(BOTH, [{}], (w) => w.next('query', { http: 500 }));
      expect(warmup.sent()).toEqual([]);

      await advance(30000);

      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`, `screen 3 ${FIRST}`]);
    });

    test('a room added while running gets both, and the others nothing', async () => {
      // The first room's level in use was refused: a poll does not try it again.
      await start(BOTH, [{}], (w) => w.next('deviceAdvanced', { refuse: true }));
      warmup.add({ id: SECOND });

      expect(await sending(poll)).toEqual([`in use 6 ${SECOND}`, `screen 3 ${SECOND}`]);
      expect(await sending(poll)).toEqual([]);
    });

    test('the light of an added room shows that poll, then the level sent', async () => {
      await start(STANDBY_WITH_LIGHT);
      await advance(20000);                             // past the start's read-backs
      warmup.add({ id: SECOND });

      await advance(40000);                             // the poll at 60 s
      expect(shown(SECOND)).toEqual([true, 70]);
      await advance(2000);
      expect(shown(SECOND)).toEqual([true, 30]);
    });

    test('a room without a thermostat gets nothing, and nothing is remembered for it', async () => {
      await start(BOTH, [{}, { hasThermostat: false }]);
      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`, `screen 3 ${FIRST}`]);
      warmup.add({ id: SECOND + 1, hasThermostat: false });
      expect(await sending(poll)).toEqual([]);

      warmup.change(SECOND, { hasThermostat: true });
      expect(await sending(poll)).toEqual([]);
      expect(await sending(() => restart(BOTH))).toEqual([`in use 6 ${SECOND}`, `screen 3 ${SECOND}`]);
    });
  });

  describe('neither set', () => {
    test.each([
      [{}, 'outputStatus lock'],
      [LIGHT, 'outputStatus lock brightnessStdby']
    ])('with %o nothing is sent or saved for it', async (config, parameters) => {
      await start(config);
      await advance(10 * 60000);

      expect(warmup.sent()).toEqual([]);
      expect(updates(FIRST)).toEqual([]);
      expect(logged('warn')).toEqual([]);
      const context = Object.keys(plugin.tile(FIRST).context).sort();
      expect(context).toEqual(config.enableScreenBrightness
        ? ['countdown', 'room', 'roomId', 'screenLevel', 'secondaryLabel']
        : ['countdown', 'room', 'roomId', 'secondaryLabel']);

      const queries = globalThis.fetch.mock.calls
        .map(([, init]) => JSON.parse(init.body).query)
        .filter((query) => query?.startsWith('query'));
      expect([...new Set(queries)]).toEqual([roomQuery(parameters)]);
    });

    test.each([
      [BOTH, 'outputStatus lock'],
      [{ ...BOTH, ...LIGHT }, 'outputStatus lock brightnessStdby']
    ])('nor does the room query change with %o', async (config, parameters) => {
      await start(config);
      await advance(10 * 60000);

      expect(warmup.sent()).toHaveLength(2);
      const queries = globalThis.fetch.mock.calls
        .map(([, init]) => JSON.parse(init.body).query)
        .filter((query) => query?.startsWith('query'));
      expect([...new Set(queries)]).toEqual([roomQuery(parameters)]);
    });
  });

  describe('a value that is no level', () => {
    test.each([
      [IN_USE, 0], [IN_USE, 11], [IN_USE, 4.5], [IN_USE, '7'], [IN_USE, true],
      [STANDBY, -1], [STANDBY, 11], [STANDBY, 4.5], [STANDBY, '7'], [STANDBY, true]
    ])('%s as %p: one warning, nothing sent and nothing forgotten', async (key, value) => {
      await start(BOTH);

      expect(await sending(() => restart({ ...BOTH, [key]: value }))).toEqual([]);
      expect(logged('warn')).toEqual([expect.stringContaining(`${key} ${JSON.stringify(value)}`)]);
      await poll();
      expect(logged('warn')).toHaveLength(1);

      expect(await sending(() => restart(BOTH))).toEqual([]);
      expect(logged('warn')).toEqual([]);
    });

    test('the other setting still works', async () => {
      await start({ screenLevelInUse: 11, screenLevelStandby: 8 });

      expect(warmup.sent()).toEqual([`screen 8 ${FIRST}`]);
      expect(logged('warn')).toEqual([expect.stringContaining(IN_USE)]);
    });

    test('0 is a level in standby', async () => {
      await start({ screenLevelStandby: 0 });

      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`]);
      expect(logged('warn')).toEqual([]);
    });
  });

  describe('a send that fails', () => {
    test.each([{ refuse: true }, { drop: true }, { lose: true }])('%o: warned about, and tried again at the next start only', async (trouble) => {
      await start(BOTH, [{}], (w) => w.next('deviceAdvanced', trouble));

      expect(logged('warn')).toEqual([
        expect.stringMatching(/^Room 100001: screenLevelInUse 6 .*tried again at the next start/)
      ]);
      await advance(10 * 60000);
      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`, `screen 3 ${FIRST}`]);

      expect(await sending(() => restart(BOTH))).toEqual([`in use 6 ${FIRST}`]);
      expect(await sending(() => restart(BOTH))).toEqual([]);
    });

    // 3 accepted, then 9 refused or its answer lost, then 3 again: nobody knows
    // what the screen has, so 3 is sent.
    describe.each([
      [IN_USE, 'in use', 'brightness'], [STANDBY, 'screen', 'brightnessStdby']
    ])('%s at 3, then 9', (key, write, field) => {
      test.each([
        [{ refuse: true }, 'restart'], [{ refuse: true }, 'power cut'],
        [{ lose: true }, 'restart'], [{ lose: true }, 'power cut']
      ])('which fails with %o: 3 set again is sent, after a %s', async (trouble, stop) => {
        const again = stop === 'restart' ? restart : powerCut;
        await start({ [key]: 3 });
        warmup.next('deviceAdvanced', trouble);
        await restart({ [key]: 9 });
        expect(logged('warn')).toEqual([expect.stringContaining(`${key} 9 failed`)]);

        expect(await sending(() => again({ [key]: 3 }))).toEqual([`${write} 3 ${FIRST}`]);
        expect(warmup.room(FIRST)[field]).toBe(3);
        expect(await sending(() => again({ [key]: 3 }))).toEqual([]);
      });
    });

    test('an accepted one is logged', async () => {
      await start(BOTH);

      expect(logged('info')).toEqual(expect.arrayContaining([
        expect.stringMatching(/^Room 100001: screenLevelInUse 6 sent/),
        expect.stringMatching(/^Room 100001: screenLevelStandby 3 sent/)
      ]));
    });
  });

  describe('what is remembered is saved at once', () => {
    const remembered = (roomId) => updates(roomId)
      .map(({ context }) => [context.acceptedLevelInUse, context.acceptedLevelStandby]);

    test('once for each accepted level, with the level in the context', async () => {
      await start(BOTH, [{}, {}]);
      await advance(10 * 60000);

      expect(remembered(FIRST)).toEqual([[6, undefined], [6, 3]]);
      expect(remembered(SECOND)).toEqual([[6, undefined], [6, 3]]);
    });

    test('so that after a power cut nothing is sent over what was set since', async () => {
      await start(BOTH);
      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`, `screen 3 ${FIRST}`]);
      warmup.change(FIRST, { brightness: 2, brightnessStdby: 8 });

      expect(await sending(() => powerCut(BOTH))).toEqual([]);
      expect(warmup.room(FIRST)).toMatchObject({ brightness: 2, brightnessStdby: 8 });
    });

    test('a tile removed while its level was on the way is not saved', async () => {
      await start(BOTH);
      await advance(20000);                             // past the start's read-backs
      warmup.add({ id: SECOND });
      warmup.next('deviceAdvanced', { answerAfter: 90000 });   // accepted, answered late
      await advance(40000);                             // the poll at 60 s
      expect(warmup.sent()).toContain(`in use 6 ${SECOND}`);
      warmup.remove(SECOND);
      await poll();
      expect(plugin.tile(SECOND)).toBeUndefined();
      const accepted = expect.stringMatching(/^Room 100002: screenLevelInUse 6 sent/);
      expect(logged('info')).not.toContainEqual(accepted);
      const saves = updates(SECOND).length;

      await advance(60000);

      expect(logged('info')).toContainEqual(accepted);
      expect(updates(SECOND)).toHaveLength(saves);
    });
  });

  describe('taking a turn', () => {
    test('a level still waiting at a stop is not sent, and is sent at the next start', async () => {
      let held;
      await start(BOTH, [{}], (w) => { held = w.hold('deviceAdvanced'); });
      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`]);

      plugin.platform.shutdown();
      held.release();
      await advance(60000);
      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`]);

      expect(await sending(() => restart(BOTH))).toEqual([`screen 3 ${FIRST}`]);
    });

    test('nor is one for a room that has gone meanwhile', async () => {
      await start(BOTH);
      warmup.add({ id: SECOND });
      const held = warmup.hold('deviceAdvanced');
      await poll();
      warmup.remove(SECOND);
      await poll();

      held.release();
      await advance(0);

      expect(warmup.sent().filter((write) => write.endsWith(` ${SECOND}`))).toEqual([`in use 6 ${SECOND}`]);
    });

    test('a hold, Heat and an Off next to the levels are unaffected', async () => {
      let held;
      await start(BOTH, [{}], (w) => { held = w.hold('deviceAdvanced'); });
      const temperature = plugin.temperature(FIRST, 22);
      await settle();
      expect(warmup.sent()).toEqual([`in use 6 ${FIRST}`]);

      held.release();
      await advance(0);
      await expect(temperature).resolves.toBe('success');
      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');
      await expect(plugin.mode(FIRST, OFF)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([
        `in use 6 ${FIRST}`, `screen 3 ${FIRST}`, `hold 22 ${FIRST}`, `off ${FIRST}`
      ]);
      expect(warmup.room(FIRST).runMode).toBe('off');
    });

    test('levels on their way hold back neither the room readings nor a hold they show', async () => {
      let held;
      await start(BOTH, [{}], (w) => { held = w.hold('deviceAdvanced'); });
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });

      await poll();
      expect(plugin.thermostat(FIRST, Characteristic.TargetTemperature).value).toBe(23);
      held.release();
      await advance(0);
      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);

      expect(warmup.sent()).toEqual([
        `in use 6 ${FIRST}`, `screen 3 ${FIRST}`, `off ${FIRST}`, `hold 23 ${FIRST}`
      ]);
    });
  });

  describe('with the Screen light on', () => {
    test('an accepted level above 0 is the one On returns to', async () => {
      await start(STANDBY_WITH_LIGHT);
      warmup.always('query', { http: 500 });             // no reading shows it

      await turn(false);
      await turn(true);

      expect(warmup.sent()).toEqual([`screen 3 ${FIRST}`, `screen 0 ${FIRST}`, `screen 3 ${FIRST}`]);
    });

    test.each([[7, 70, 7], [0, 50, 5]])(
      'from level %i, an accepted 0 shows Off and On returns to the last level above 0, or 5',
      async (before, percent, level) => {
        await start({ ...LIGHT, screenLevelStandby: 0 }, [{ brightnessStdby: before }]);
        await advance(2000);
        expect(shown()).toEqual([false, percent]);

        await turn(true);

        expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`, `screen ${level} ${FIRST}`]);
      }
    );

    test('a level in use still on its way does not hold back the level a poll shows', async () => {
      let held;
      await start({ ...LIGHT, screenLevelInUse: 6 }, [{}], (w) => { held = w.hold('deviceAdvanced'); });
      expect(shown()).toEqual([true, 70]);
      warmup.change(FIRST, { brightnessStdby: 2 });

      await poll();

      expect(logged('info')).not.toContainEqual(expect.stringContaining(`${IN_USE} 6 sent`));
      expect(shown()).toEqual([true, 20]);
      held.release();
    });

    test('a level set later from Home or elsewhere stays, also over a restart', async () => {
      await start(STANDBY_WITH_LIGHT);
      expect(warmup.sent()).toEqual([`screen 3 ${FIRST}`]);

      await dim(80);
      expect(await sending(() => restart(STANDBY_WITH_LIGHT))).toEqual([]);
      warmup.change(FIRST, { brightnessStdby: 5 });      // the thermostat, or the app
      expect(await sending(() => restart(STANDBY_WITH_LIGHT))).toEqual([]);

      expect(warmup.room(FIRST).brightnessStdby).toBe(5);
    });

    test('after a failed send, an accepted level from Home stays', async () => {
      await start(STANDBY_WITH_LIGHT, [{}], (w) => w.next('deviceAdvanced', { refuse: true }));

      await dim(40);
      expect(updates(FIRST).at(-1).context.acceptedLevelStandby).toBe(3);

      expect(await sending(() => powerCut(STANDBY_WITH_LIGHT))).toEqual([]);
      expect(warmup.room(FIRST).brightnessStdby).toBe(4);
    });

    test('a refused change from Home leaves the configured level to be sent', async () => {
      await start(STANDBY_WITH_LIGHT, [{}], (w) => w.next('deviceAdvanced', { refuse: true }));
      warmup.next('deviceAdvanced', { refuse: true });

      await dim(40);

      expect(await sending(() => restart(STANDBY_WITH_LIGHT))).toEqual([`screen 3 ${FIRST}`]);
    });

    test('a change from the light settles the standby level only', async () => {
      await start({ ...LIGHT, ...BOTH }, [{}], (w) => w.next('deviceAdvanced', { refuse: true }));

      await dim(40);

      expect(await sending(() => restart({ ...LIGHT, ...BOTH }))).toEqual([`in use 6 ${FIRST}`]);
    });

    test('the setting changed later is sent once, over what is there', async () => {
      await start(STANDBY_WITH_LIGHT);
      await dim(80);
      const changed = { ...LIGHT, screenLevelStandby: 6 };

      expect(await sending(() => restart(changed))).toEqual([`screen 6 ${FIRST}`]);
      expect(await sending(() => restart(changed))).toEqual([]);
    });

    test('a reading asked for before the level was accepted does not turn the light back', async () => {
      await start(STANDBY_WITH_LIGHT);
      await restart(LIGHT);
      warmup.change(FIRST, { brightnessStdby: 9 });
      const held = warmup.hold('deviceAdvanced');
      await restart({ ...LIGHT, screenLevelStandby: 2 });
      const pushed = jest.spyOn(brightnessOf(), 'updateValue');

      await poll();
      expect(pushed).not.toHaveBeenCalled();

      held.release();
      await advance(2000);
      expect(shown()).toEqual([true, 20]);
    });
  });
});
