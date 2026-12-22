// The Frost Protection and Vacation switches: their order among the changes to
// rooms, what they leave the plugin believing, and when Frost Protection off is
// sent at all. Run with the real client against the simulated Warmup.

const { SimulatedWarmup } = require('../simulated-warmup');
const { runPlugin, Characteristic } = require('../simulated-homebridge');

const FIRST = 100001;
const SECOND = 100002;
const OFF = 0;
const HEAT = 1;
const AUTO = 3;
const TIMED_OUT = -70408;
const FAILED = -70402;
// Past the 15 s for which the plugin goes by its own last write.
const LATER = 20000;
const FROST = { runMode: 'anti_frost', targetTemp: 50 };
const LISTED = ['switch listed first', 'switch listed last'];

describe('the Frost Protection and Vacation switches', () => {
  let warmup;
  let restoreFetch;
  let plugin;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    plugin.platform.shutdown();
    restoreFetch();
    jest.useRealTimers();
  });

  // Rooms are numbered from FIRST, and are on their schedule unless said.
  async function start(rooms = [{}, {}], config = {}) {
    warmup = new SimulatedWarmup(rooms.map((room, index) => ({ id: FIRST + index, ...room })));
    restoreFetch = warmup.install();
    plugin = await runPlugin(config);
  }

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  const readings = () => warmup.count('query');
  const modes = () => [FIRST, SECOND].map((id) => warmup.room(id).runMode);
  const tileOf = (kind) => plugin.switchOf(kind).value;

  // A temperature past its 300 ms wait, and past the 1.5 s before a room that
  // was just written may be read.
  async function set(value, roomId = FIRST) {
    const written = plugin.temperature(roomId, value);
    await advance(2000);
    return written;
  }

  // The writes of one HomeKit request, made in one step.
  function request(order, switchWrite, ...roomWrites) {
    const writes = order === 'switch listed last' ? [...roomWrites, switchWrite] : [switchWrite, ...roomWrites];
    return Promise.all(writes.map((write) => write()));
  }

  describe('with changes to rooms in the same request', () => {
    test.each(LISTED)('Frost off and a room Off (%s): the room ends Off', async (order) => {
      await start([FROST, FROST]);

      const results = request(order, () => plugin.flip('frost', false), () => plugin.mode(FIRST, OFF));
      await advance(100);

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual(['schedule house', `off ${FIRST}`]);
      expect(modes()).toEqual(['off', 'schedule']);
    });

    test.each(LISTED)('Frost on and every room Off (%s): the house stays in frost', async (order) => {
      await start();

      const results = request(order, () => plugin.flip('frost', true),
        () => plugin.mode(FIRST, OFF), () => plugin.mode(SECOND, OFF));
      await advance(100);

      await expect(results).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual(['frost house']);
      expect(modes()).toEqual(['anti_frost', 'anti_frost']);
    });

    test.each(LISTED)('Vacation on and a room Off (%s): no Off is sent', async (order) => {
      await start();

      const results = request(order, () => plugin.flip('vacation', true), () => plugin.mode(FIRST, OFF));
      await advance(100);

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual(['holiday 5 house']);
      expect(modes()).toEqual(['holiday', 'holiday']);
    });

    test.each(LISTED)('Frost on and a room Heat (%s): the room gets it', async (order) => {
      await start();

      const results = request(order, () => plugin.flip('frost', true), () => plugin.mode(FIRST, HEAT));
      await advance(100);

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual(['frost house', `hold 20 ${FIRST}`]);
      expect(modes()).toEqual(['fixed', 'anti_frost']);
    });

    test.each(LISTED)('Frost on and a room Auto (%s): the room gets it', async (order) => {
      await start();

      const results = request(order, () => plugin.flip('frost', true), () => plugin.mode(FIRST, AUTO));
      await advance(100);

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual(['frost house', `schedule ${FIRST}`]);
      expect(modes()).toEqual(['schedule', 'anti_frost']);
    });

    test.each(LISTED)('a switch that fails: the room Off is sent after it (%s)', async (order) => {
      await start();
      warmup.next('deviceFrost', { refuse: true });

      const results = request(order, () => plugin.flip('frost', true), () => plugin.mode(FIRST, OFF));
      await advance(100);

      await expect(results).resolves.toEqual(order === 'switch listed last'
        ? ['success', FAILED] : [FAILED, 'success']);
      expect(warmup.sent()).toEqual(['frost house', `off ${FIRST}`]);
      expect(modes()).toEqual(['off', 'schedule']);
    });

    test('a switch Warmup answers false: the Off is sent, and the log warns', async () => {
      await start();
      warmup.next('deviceFrost', { ignore: true, answer: false });

      const results = request('switch listed last', () => plugin.flip('frost', true),
        () => plugin.mode(FIRST, OFF));
      await advance(100);

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual(['frost house', `off ${FIRST}`]);
      expect(plugin.log.warn).toHaveBeenCalledWith(expect.stringContaining('answered false'), 'Frost Protection');
    });

    test.each(['Vacation listed first', 'Frost listed first'])(
      'Vacation off and Frost on together (%s): the one going off goes first', async (order) => {
        await start();
        warmup.apply('deviceHoliday', { temperature: 50 });
        const writes = [() => plugin.flip('vacation', false), () => plugin.flip('frost', true)];
        if (order === 'Frost listed first') writes.reverse();

        const results = Promise.all(writes.map((write) => write()));
        await advance(100);

        await expect(results).resolves.toEqual(['success', 'success']);
        expect(warmup.sent()).toEqual(['cancel holiday house', 'frost house']);
        expect(modes()).toEqual(['anti_frost', 'anti_frost']);
      }
    );

    test.each(['Vacation listed first', 'Frost listed first'])(
      'Vacation on and Frost off together (%s): the one going off goes first', async (order) => {
        await start([FROST, FROST]);
        const writes = [() => plugin.flip('vacation', true), () => plugin.flip('frost', false)];
        if (order === 'Frost listed first') writes.reverse();

        const results = Promise.all(writes.map((write) => write()));
        await advance(100);

        await expect(results).resolves.toEqual(['success', 'success']);
        expect(warmup.sent()).toEqual(['schedule house', 'holiday 5 house']);
        expect(modes()).toEqual(['holiday', 'holiday']);
      }
    );
  });

  describe('its turn', () => {
    test('waits for the changes already made to rooms, and later changes wait for it', async () => {
      await start();
      const slowRoom = warmup.hold('deviceProgram');
      const slowSwitch = warmup.hold('deviceFrost');
      const auto = plugin.mode(FIRST, AUTO);
      await advance(0);
      const frost = plugin.flip('frost', true);
      await advance(0);
      const off = plugin.mode(SECOND, OFF);
      await advance(1000);
      expect(warmup.sent()).toEqual([`schedule ${FIRST}`]);

      slowRoom.release();
      await advance(0);
      expect(warmup.sent()).toEqual([`schedule ${FIRST}`, 'frost house']);
      slowSwitch.release();
      await advance(0);

      await expect(Promise.all([auto, frost, off])).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`schedule ${FIRST}`, 'frost house', `off ${SECOND}`]);
      expect(modes()).toEqual(['anti_frost', 'off']);
    });

    test('is still taken after a change that fails', async () => {
      await start();
      warmup.next('deviceProgram', { refuse: true });

      const auto = plugin.mode(FIRST, AUTO);
      await advance(0);                                 // a later request
      const frost = plugin.flip('frost', true);
      await advance(100);

      await expect(Promise.all([auto, frost])).resolves.toEqual([FAILED, 'success']);
      expect(warmup.sent()).toEqual([`schedule ${FIRST}`, 'frost house']);
    });

    test('a switch that fails lets the changes of the rooms go on', async () => {
      await start();
      warmup.next('deviceFrost', { drop: true });

      const frost = plugin.flip('frost', true);
      await advance(0);
      const off = plugin.mode(FIRST, OFF);
      await advance(100);

      await expect(Promise.all([frost, off])).resolves.toEqual([TIMED_OUT, 'success']);
      expect(warmup.sent()).toEqual(['frost house', `off ${FIRST}`]);
      expect(plugin.log.error).toHaveBeenCalled();
    });

    test.each([
      { house: 'the house in frost', rooms: [FROST, FROST], sent: [`off ${FIRST}`, 'schedule house'] },
      { house: 'no room in frost', rooms: [{}, {}], sent: [`off ${FIRST}`] }
    ])('is taken after Homebridge stops, in order: $house', async ({ rooms, sent }) => {
      await start(rooms);
      const held = warmup.hold('deviceOff');
      const off = plugin.mode(FIRST, OFF);
      await advance(0);
      const frost = plugin.flip('frost', false);
      await advance(0);
      const before = readings();

      plugin.platform.shutdown();
      held.release();
      await advance(LATER);

      await expect(Promise.all([off, frost])).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual(sent);
      expect(readings()).toBe(before);
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  // A temperature on its own shows what the plugin takes a room to be: kept in a
  // room it takes to be in frost or on holiday, held otherwise.
  describe('what it leaves the rooms as', () => {
    test.each([
      { kind: 'frost', name: 'Frost on' },
      { kind: 'vacation', name: 'Vacation on' }
    ])('$name: not on schedule, so a temperature is kept, without a reading', async ({ kind }) => {
      await start();
      await plugin.mode(FIRST, AUTO);                   // the plugin last saw its schedule
      await plugin.flip(kind, true);
      await advance(500);
      const before = readings();

      const written = plugin.temperature(FIRST, 22);
      await advance(300);

      expect(readings()).toBe(before);
      await expect(written).resolves.toBe('success');
      expect(warmup.sent()).toHaveLength(2);
      expect(warmup.room(FIRST).runMode).not.toBe('fixed');
    });

    test('Frost off: on schedule, so a temperature is held, without a reading', async () => {
      await start([FROST, FROST]);
      await plugin.flip('frost', false);
      await advance(500);
      const before = readings();

      const written = plugin.temperature(FIRST, 22);
      await advance(300);

      expect(readings()).toBe(before);
      await expect(written).resolves.toBe('success');
      expect(warmup.sent()).toEqual(['schedule house', `hold 22 ${FIRST}`]);
    });

    test('Vacation off: unknown, so the room is read', async () => {
      await start();
      await plugin.flip('vacation', true);
      await plugin.flip('vacation', false);
      const before = readings();

      await expect(set(22)).resolves.toBe('success');

      expect(readings() - before).toBeGreaterThanOrEqual(1);
      expect(warmup.sent()).toEqual(['holiday 5 house', 'cancel holiday house', `hold 22 ${FIRST}`]);
    });

    test('a switch that fails: unknown, so the room is read', async () => {
      await start();
      await plugin.mode(FIRST, AUTO);                   // the plugin last saw its schedule
      await advance(500);                               // past the Auto's own request
      warmup.next('deviceFrost', { lose: true });       // made, but not answered
      await expect(plugin.flip('frost', true)).resolves.toBe(TIMED_OUT);

      await expect(set(22)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`schedule ${FIRST}`, 'frost house']);
      expect(warmup.room(FIRST).runMode).toBe('anti_frost');
    });

    test('a switch Warmup refuses is not taken as made: a temperature alone is held', async () => {
      await start();
      warmup.next('deviceFrost', { refuse: true });
      await expect(plugin.flip('frost', true)).resolves.toBe(FAILED);

      await expect(set(22)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['frost house', `hold 22 ${FIRST}`]);
    });
  });

  describe('Frost Protection off', () => {
    test('with no room in frost sends nothing, and reports success', async () => {
      await start([{ runMode: 'fixed', targetTemp: 230 }, { runMode: 'off', targetTemp: 0 }]);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([]);
      expect(modes()).toEqual(['fixed', 'off']);
    });

    test('with one room in frost is sent for the whole house', async () => {
      await start([{}, FROST]);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['schedule house']);
    });

    test('straight after it was turned on is sent, without a reading', async () => {
      await start();
      await plugin.flip('frost', true);
      const before = readings();

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['frost house', 'schedule house']);
      expect(readings()).toBe(before);
    });

    test('after changes under 15 s old to every room, none to frost, sends nothing without a reading', async () => {
      await start();
      await plugin.mode(FIRST, OFF);
      await plugin.mode(SECOND, AUTO);
      const before = readings();

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(readings()).toBe(before);
      expect(warmup.sent()).toEqual([`off ${FIRST}`, `schedule ${SECOND}`]);
    });

    test('after it was turned off in the app since the last poll, sends nothing', async () => {
      await start([FROST, FROST]);
      warmup.apply('deviceProgram', {});

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([]);
    });

    test('with a reading that fails: an error, and nothing sent', async () => {
      await start([FROST, FROST]);
      warmup.next('query', { http: 500 });

      await expect(plugin.flip('frost', false)).resolves.toBe(FAILED);

      expect(warmup.sent()).toEqual([]);
    });

    test('with a reading that lists no room: an error, and nothing sent', async () => {
      await start([FROST, FROST]);
      warmup.noLocation = true;

      await expect(plugin.flip('frost', false)).resolves.toBe(FAILED);

      expect(warmup.sent()).toEqual([]);
    });

    test('with a location that lists no rooms: an error, and nothing sent', async () => {
      await start([FROST, FROST]);
      warmup.remove(FIRST);
      warmup.remove(SECOND);

      await expect(plugin.flip('frost', false)).resolves.toBe(FAILED);

      expect(warmup.sent()).toEqual([]);
    });

    test('a room with no mode, next to one with a mode, is no reason to send it', async () => {
      await start([{}, { runMode: null }]);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([]);
    });

    test('with no room reporting a mode, it is sent', async () => {
      await start([{ runMode: null }, { runMode: null }]);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['schedule house']);
    });

    // `anti_frost` comes from Warmup's schema and has not been seen on a real
    // account, so these two cover its being right and its being wrong.
    test('under a name the plugin does not know, is sent after an accepted on until another write', async () => {
      await start();
      await expect(plugin.flip('frost', true)).resolves.toBe('success');
      // Before the read-back, Warmup reports the rooms under another name.
      [FIRST, SECOND].forEach((id) => warmup.change(id, { runMode: 'frost_by_another_name' }));
      await advance(60000);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');
      expect(warmup.sent()).toEqual(['frost house', 'schedule house']);

      await expect(set(22)).resolves.toBe('success');
      await advance(LATER);
      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['frost house', 'schedule house', `hold 22 ${FIRST}`]);
    });

    test('under such a name, one room still at the on is enough, with another changed since', async () => {
      await start();
      await expect(plugin.flip('frost', true)).resolves.toBe('success');
      [FIRST, SECOND].forEach((id) => warmup.change(id, { runMode: 'frost_by_another_name' }));
      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');
      await advance(60000);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['frost house', `hold 20 ${FIRST}`, 'schedule house']);
    });

    test.each([
      { on: 'accepted', behaviour: {}, told: 'success' },
      { on: 'refused', behaviour: { refuse: true }, told: FAILED }
    ])('under its own name, an on that was $on is no reason to send it later', async ({ behaviour, told }) => {
      await start([{}]);
      warmup.next('deviceFrost', behaviour);
      await expect(plugin.flip('frost', true)).resolves.toBe(told);
      await advance(60000);                             // read back, and past the 15 s
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });    // held in the app

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['frost house']);
      expect(warmup.room(FIRST).runMode).toBe('fixed');
    });

    test.each([
      { shown: 'only at startup', room: FROST, arrange: async () => {} },
      {
        shown: 'only to a decision',
        room: {},
        arrange: async () => {
          warmup.apply('deviceFrost', {});              // turned on in the app
          await set(22);
          warmup.apply('deviceProgram', {});            // and off, before a read-back
        }
      }
    ])('a name shown $shown counts as seen', async ({ room, arrange }) => {
      await start([room]);
      await arrange();
      await plugin.flip('frost', true);
      warmup.apply('deviceProgram', {});                // ended in the app before the read-back
      await advance(LATER);

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual(['frost house']);
    });

    test('after a change that failed, the rooms are read 1.5 s later and not before', async () => {
      await start([FROST, FROST]);
      warmup.next('deviceProgram', { refuse: true });
      await expect(plugin.mode(FIRST, AUTO)).resolves.toBe(FAILED);
      const before = readings();

      const off = plugin.flip('frost', false);
      await advance(1499);
      expect(readings()).toBe(before);
      await advance(1);

      expect(readings()).toBe(before + 1);
      await expect(off).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`schedule ${FIRST}`, 'schedule house']);
    });

    test('a change under 15 s old counts over a reading that does not show it yet', async () => {
      await start([FROST, {}]);
      warmup.next('deviceProgram', { showAfter: 10000 });
      await expect(plugin.mode(FIRST, AUTO)).resolves.toBe('success');

      const off = plugin.flip('frost', false);
      await advance(2000);

      await expect(off).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`schedule ${FIRST}`]);
    });

    test('a hold seen while looking is remembered for the next Heat', async () => {
      await start();
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });
      await plugin.flip('frost', false);

      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);

      expect(warmup.sent()).toEqual([`off ${FIRST}`, `hold 23 ${FIRST}`]);
    });

    test('timed: the same', async () => {
      await start([{}, {}], { holdMode: 'timed' });

      await expect(plugin.flip('frost', false)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([]);
    });
  });

  describe('readings around it', () => {
    test('a poll requested before the switch does not turn its tile back', async () => {
      await start();
      warmup.next('query', { answerAfter: 5000 });      // shows the house before the switch
      await advance(60000);
      await expect(plugin.flip('frost', true)).resolves.toBe('success');
      expect(tileOf('frost')).toBe(true);

      await advance(1000);
      warmup.next('query', { drop: true });             // the read-back says nothing
      await advance(5000);

      expect(tileOf('frost')).toBe(true);
    });

    test('a poll requested before a switch and answered after it is not shown on the rooms', async () => {
      await start();
      await advance(59000);
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });    // just before the poll
      warmup.next('query', { answerAfter: 5000 });
      await advance(1000);
      await expect(plugin.flip('frost', true)).resolves.toBe('success');

      await advance(1000);
      warmup.next('query', { drop: true });             // the read-back says nothing
      await advance(5000);

      expect(plugin.thermostat(FIRST, Characteristic.TargetHeatingCoolingState).value).toBe(AUTO);
    });

    test('it is read back twice, as a change to a room is', async () => {
      await start();
      await plugin.flip('frost', true);
      const before = readings();

      await advance(2000);
      expect(readings() - before).toBe(1);
      expect(tileOf('frost')).toBe(true);
      expect(plugin.thermostat(FIRST, Characteristic.TargetHeatingCoolingState).value).toBe(OFF);
      await advance(13000);
      expect(readings() - before).toBe(2);
    });

    test('a room being changed does not freeze the switch tiles', async () => {
      await start();
      warmup.apply('deviceFrost', {});                  // turned on in the app
      warmup.hold('deviceOff');
      plugin.mode(FIRST, OFF);

      await advance(60000);

      expect(tileOf('frost')).toBe(true);
    });

    test('nor does a temperature slider being dragged', async () => {
      await start();
      await advance(59000);
      warmup.apply('deviceFrost', {});                  // just before the poll
      for (let value = 20; value < 30; value++) {
        plugin.temperature(FIRST, value);
        await advance(200);
      }

      expect(tileOf('frost')).toBe(true);
    });
  });
});
