// What the plugin knows about a room when it acts on it, and what Heat holds.
// Run with the real client against the simulated Warmup.

const { SimulatedWarmup } = require('../simulated-warmup');
const { runPlugin, Characteristic } = require('../simulated-homebridge');

const FIRST = 100001;
const SECOND = 100002;
const OFF = 0;
const HEAT = 1;
const AUTO = 3;
const ORDERS = ['mode first', 'temperature first'];
const TIMED_OUT = -70408;
const FAILED = -70402;
// Past the 15 s for which the plugin goes by its own last write.
const LATER = 20000;
const OFF_ROOM = { runMode: 'off', targetTemp: 0 };

describe('a change to a room', () => {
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
  async function start(rooms = [{}], config = {}) {
    warmup = new SimulatedWarmup(rooms.map((room, index) => ({ id: FIRST + index, ...room })));
    restoreFetch = warmup.install();
    plugin = await runPlugin(config);
  }

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  // Past a temperature's 300 ms wait.
  const settle = () => advance(600);
  const readings = () => warmup.count('query');
  const shownMode = () => plugin.thermostat(FIRST, Characteristic.TargetHeatingCoolingState).value;

  async function set(value, roomId = FIRST) {
    const written = plugin.temperature(roomId, value);
    await settle();
    return written;
  }

  // The two writes of one HomeKit request.
  function both(order, mode, temperature) {
    const modeWrite = () => plugin.mode(FIRST, mode);
    const temperatureWrite = () => plugin.temperature(FIRST, temperature);
    return order === 'mode first'
      ? [modeWrite(), temperatureWrite()]
      : [temperatureWrite(), modeWrite()];
  }

  describe('the faults the review ran', () => {
    test('a temperature alone leaves a room turned off in the app as it is, and is kept', async () => {
      await start();
      warmup.apply('deviceOff', { rid: FIRST });

      await expect(set(22)).resolves.toBe('success');
      expect(warmup.sent()).toEqual([]);
      expect(warmup.room(FIRST).runMode).toBe('off');
      // The reading taken for the decision does not move the tile; the read-back does.
      expect(shownMode()).toBe(AUTO);
      await advance(2000);
      expect(shownMode()).toBe(OFF);

      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`]);
    });

    test('Heat leaves a room held in the app as it is, and remembers that temperature', async () => {
      await start();
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });

      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');
      expect(warmup.sent()).toEqual([]);

      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);
      expect(warmup.sent()).toEqual([`off ${FIRST}`, `hold 23 ${FIRST}`]);
    });

    test.each([
      { holdMode: 'permanent', room: { runMode: 'fixed', targetTemp: 210 }, then: `hold 21 ${FIRST}` },
      {
        holdMode: 'timed',
        room: { runMode: 'override', overrideTemp: 240, overrideDur: 60 },
        then: `schedule ${FIRST}`
      }
    ])('$holdMode: Heat is sent after an Off that seemed to fail and took effect', async ({ holdMode, room, then }) => {
      await start([room], { holdMode });
      warmup.next('deviceOff', { lose: true });
      await expect(plugin.mode(FIRST, OFF)).resolves.toBe(TIMED_OUT);

      const heat = plugin.mode(FIRST, HEAT);
      await advance(1500);

      await expect(heat).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`off ${FIRST}`, then]);
      expect(warmup.room(FIRST).runMode).not.toBe('off');
    });

    test('a temperature is sent after a Heat that seemed to fail and took effect', async () => {
      await start([OFF_ROOM]);
      warmup.next('deviceFixed', { lose: true });
      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe(TIMED_OUT);

      const written = plugin.temperature(FIRST, 22);
      await advance(1500);

      await expect(written).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`hold 20 ${FIRST}`, `hold 22 ${FIRST}`]);
    });

    test('an Off that Warmup shows late is not undone by the read-back', async () => {
      await start();
      warmup.next('deviceOff', { showAfter: 3000 });
      await plugin.mode(FIRST, OFF);
      await advance(2000);                              // still shows the schedule

      await expect(set(22)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`off ${FIRST}`]);
      expect(warmup.room(FIRST).runMode).toBe('off');
    });

    test('with no mode reported, a temperature alone is refused and Heat holds', async () => {
      await start([{ runMode: null }]);

      await expect(set(22)).resolves.toBe(FAILED);
      expect(warmup.sent()).toEqual([]);
      expect(plugin.log.error).toHaveBeenCalledWith(
        expect.stringContaining('TargetTemperature'), `Room ${FIRST}`, expect.stringContaining('no mode')
      );

      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`hold 20 ${FIRST}`]);
    });

    test('timed: with no mode reported, Heat resumes the schedule', async () => {
      await start([{ runMode: null }], { holdMode: 'timed' });

      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`schedule ${FIRST}`]);
    });

    test.each(ORDERS)('Heat sent with the minimum (%s) does not hold the minimum', async (order) => {
      await start();

      const written = Promise.all(both(order, HEAT, 5));
      await settle();

      await expect(written).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`hold 20 ${FIRST}`]);
    });

    test.each(ORDERS)('Heat sent with 5° after the minimum was raised to 7° (%s) holds the chosen one', async (order) => {
      await start();
      await set(22);
      await plugin.mode(FIRST, OFF);
      warmup.change(FIRST, { minTemp: 70 });
      await advance(60000);                             // a poll shows the new minimum

      const results = Promise.all(both(order, HEAT, 5));
      await settle();

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `off ${FIRST}`, `hold 22 ${FIRST}`]);
    });

    test.each([
      { name: 'the minimum', minTemp: 50 },
      { name: 'a minimum raised since', minTemp: 70 }
    ])('Heat with only $name leaves a hold made in the app since the last poll', async ({ minTemp }) => {
      await start();
      warmup.change(FIRST, { minTemp });
      await advance(60000);
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });

      const results = Promise.all(both('mode first', HEAT, 5));
      await settle();

      await expect(results).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([]);
      expect(warmup.room(FIRST)).toMatchObject({ runMode: 'fixed', targetTemp: 230 });
    });

    test('the minimum set alone is held, and is not what a later Heat holds', async () => {
      await start();
      await set(22);
      await set(5);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `hold 5 ${FIRST}`]);

      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);

      expect(warmup.sent().at(-1)).toBe(`hold 22 ${FIRST}`);
    });

    test('a hold at the minimum made in the app is not what a later Heat holds', async () => {
      await start();
      await set(22);
      await advance(LATER);
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 50 });
      await advance(60000);                             // a poll shows it

      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);

      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `off ${FIRST}`, `hold 22 ${FIRST}`]);
    });

    test('a minimum raised since, sent alone to an Off room, leaves the kept temperature', async () => {
      await start([OFF_ROOM]);
      await set(22);                                    // kept, and the room stays Off
      warmup.change(FIRST, { minTemp: 70 });
      await advance(60000);                             // a poll shows the new minimum

      await expect(set(5)).resolves.toBe('success');
      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`]);
    });

    test('Heat holds what was asked for by a hold that seemed to fail', async () => {
      await start();
      warmup.next('deviceFixed', { lose: true });
      await expect(set(22)).resolves.toBe(TIMED_OUT);

      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);

      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `off ${FIRST}`, `hold 22 ${FIRST}`]);
    });

    test('a change Warmup answers false is a success in Home, a warning, and unknown', async () => {
      await start();
      warmup.next('deviceOff', { ignore: true, answer: false });

      await expect(plugin.mode(FIRST, OFF)).resolves.toBe('success');
      expect(plugin.log.warn).toHaveBeenCalledWith(expect.stringContaining('answered false'), `Room ${FIRST}`);
      await advance(300);                               // past the Off's own request

      const written = plugin.temperature(FIRST, 22);
      await advance(1500);
      await expect(written).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`off ${FIRST}`, `hold 22 ${FIRST}`]);
    });
  });

  describe('what it goes by', () => {
    test.each([
      { since: 14999, rule: 'goes by the write', sent: [`off ${FIRST}`] },
      { since: 15000, rule: 'reads the room', sent: [`off ${FIRST}`, `hold 22 ${FIRST}`] }
    ])('$since ms after an accepted write, it $rule', async ({ since, sent }) => {
      await start();
      await plugin.mode(FIRST, OFF);
      warmup.apply('deviceProgram', { rid: FIRST });    // put back on schedule in the app
      await advance(since - 300);

      const written = plugin.temperature(FIRST, 22);
      await advance(300);

      await expect(written).resolves.toBe('success');
      expect(warmup.sent()).toEqual(sent);
    });

    test('a second temperature within 15 s of the first needs no reading', async () => {
      await start();
      await advance(1000);

      let before = readings();
      const first = plugin.temperature(FIRST, 22);
      await advance(300);
      expect(readings() - before).toBe(1);
      await advance(4000);

      before = readings();
      const second = plugin.temperature(FIRST, 23);
      await advance(300);
      expect(readings() - before).toBe(0);

      await expect(Promise.all([first, second])).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `hold 23 ${FIRST}`]);
    });

    test('after a change that failed, the room is read 1.5 s later and not before', async () => {
      await start();
      warmup.next('deviceOff', { refuse: true });
      await expect(plugin.mode(FIRST, OFF)).resolves.toBe(FAILED);
      const before = readings();

      const heat = plugin.mode(FIRST, HEAT);
      await advance(1499);
      expect(readings()).toBe(before);
      expect(warmup.sent()).toEqual([`off ${FIRST}`]);
      await advance(1);
      expect(readings()).toBe(before + 1);

      await expect(heat).resolves.toBe('success');
      expect(warmup.sent()).toEqual([`off ${FIRST}`, `hold 20 ${FIRST}`]);
    });
  });

  describe('decisions made together share a reading', () => {
    test('six rooms changed at once cost one reading', async () => {
      await start([{}, {}, {}, {}, {}, {}]);
      const rooms = [0, 1, 2, 3, 4, 5].map((index) => FIRST + index);
      rooms.forEach((rid) => warmup.apply('deviceOff', { rid }));

      let before = readings();
      const temperatures = Promise.all(rooms.map((roomId) => plugin.temperature(roomId, 22)));
      await settle();
      expect(readings() - before).toBe(1);
      await expect(temperatures).resolves.toEqual(rooms.map(() => 'success'));
      expect(warmup.sent()).toEqual([]);

      await advance(LATER);
      before = readings();
      const heats = Promise.all(rooms.map((roomId) => plugin.mode(roomId, HEAT)));
      await expect(heats).resolves.toEqual(rooms.map(() => 'success'));
      expect(readings() - before).toBe(1);
      expect(warmup.sent()).toEqual(rooms.map((roomId) => `hold 22 ${roomId}`));
    });

    test.each([
      { gap: 1500, result: 'is shared', more: 0 },
      { gap: 2500, result: 'is taken again', more: 1 }
    ])('a reading $gap ms old $result', async ({ gap, more }) => {
      await start([OFF_ROOM, OFF_ROOM]);
      const first = plugin.temperature(FIRST, 22);
      await advance(gap);
      const second = plugin.temperature(SECOND, 22);
      await advance(299);
      const before = readings();
      await advance(1);

      expect(readings() - before).toBe(more);
      await expect(Promise.all([first, second])).resolves.toEqual(['success', 'success']);
    });

    test('a room is not given a reading taken too soon after its own change', async () => {
      await start([{}, {}]);
      warmup.next('deviceOff', { refuse: true });
      await expect(plugin.mode(FIRST, OFF)).resolves.toBe(FAILED);
      await advance(100);
      const before = readings();

      const heats = Promise.all([plugin.mode(FIRST, HEAT), plugin.mode(SECOND, HEAT)]);
      await advance(0);
      expect(readings() - before).toBe(1);              // the second room reads at once
      await advance(1400);
      expect(readings() - before).toBe(2);              // the first one 1.5 s after its change
      await expect(heats).resolves.toEqual(['success', 'success']);
    });
  });

  describe('a reading that cannot be used', () => {
    const FAILURES = [
      { name: 'fails', arrange: () => warmup.next('query', { http: 500 }), status: FAILED },
      { name: 'times out', arrange: () => warmup.next('query', { drop: true }), status: TIMED_OUT },
      { name: 'no longer has the room', arrange: () => warmup.remove(FIRST), status: FAILED }
    ];

    test.each(FAILURES)('a temperature alone, when the reading $name: an error, and nothing sent', async (failure) => {
      await start([{}, {}]);
      failure.arrange();

      await expect(set(22)).resolves.toBe(failure.status);

      expect(warmup.sent()).toEqual([]);
      expect(plugin.log.error).toHaveBeenCalled();
    });

    test.each(FAILURES)('Heat, when the reading $name: an error, and nothing sent', async (failure) => {
      await start([{}, {}]);
      failure.arrange();

      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe(failure.status);

      expect(warmup.sent()).toEqual([]);
      expect(plugin.log.error).toHaveBeenCalled();
    });

    test('a reading that failed is not shared with the next decision', async () => {
      await start([{}, {}]);
      warmup.next('query', { http: 500 });
      await expect(set(22)).resolves.toBe(FAILED);

      await expect(set(23, SECOND)).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`hold 23 ${SECOND}`]);
    });
  });

  describe('a temperature whose room is being read', () => {
    async function waitingOnTheReading(value = 22) {
      await start();
      const held = warmup.hold('query');
      const written = plugin.temperature(FIRST, value);
      await settle();
      return { held, written };
    }

    test('Off drops it, and does not wait for the reading', async () => {
      const { held, written } = await waitingOnTheReading();

      const off = plugin.mode(FIRST, OFF);
      await advance(0);
      expect(warmup.sent()).toEqual([`off ${FIRST}`]);
      await expect(Promise.all([written, off])).resolves.toEqual(['success', 'success']);

      held.release();
      await advance(2000);
      expect(warmup.sent()).toEqual([`off ${FIRST}`]);
    });

    test('Heat takes it, and does not wait for the reading', async () => {
      const { held, written } = await waitingOnTheReading();

      const heat = plugin.mode(FIRST, HEAT);
      await advance(0);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`]);
      await expect(Promise.all([written, heat])).resolves.toEqual(['success', 'success']);

      held.release();
      await advance(2000);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`]);
    });

    test('shutdown() rejects it, and nothing is sent', async () => {
      const { held, written } = await waitingOnTheReading();

      plugin.platform.shutdown();
      await expect(written).resolves.toBe(FAILED);

      held.release();
      await advance(LATER);
      expect(warmup.sent()).toEqual([]);
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe('Heat takes a temperature replaced in the same request', () => {
    test.each(ORDERS)('an Off room, 21 waiting, then the minimum and Heat (%s): 21 is held', async (order) => {
      await start([OFF_ROOM]);
      const waiting = plugin.temperature(FIRST, 21);
      await advance(100);

      const written = Promise.all([waiting, ...both(order, HEAT, 5)]);
      await settle();

      await expect(written).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`hold 21 ${FIRST}`]);
    });

    test('a value replaced by an earlier request stays gone', async () => {
      await start([OFF_ROOM]);
      const first = plugin.temperature(FIRST, 21);
      await advance(100);
      const second = plugin.temperature(FIRST, 5);
      await advance(100);

      await expect(Promise.all([first, second, plugin.mode(FIRST, HEAT)]))
        .resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`hold 20 ${FIRST}`]);
    });
  });

  describe('when Homebridge stops', () => {
    test('Heat queued behind a slow Off is sent without reading, and nothing overtakes them', async () => {
      await start();
      const held = warmup.hold('deviceOff');
      const off = plugin.mode(FIRST, OFF);
      const heat = plugin.mode(FIRST, HEAT);
      await advance(0);

      plugin.platform.shutdown();
      const before = readings();
      const auto = plugin.mode(FIRST, AUTO);
      await advance(0);
      expect(warmup.sent()).toEqual([`off ${FIRST}`]);

      held.release();
      await advance(LATER);
      await expect(Promise.all([off, heat, auto])).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`off ${FIRST}`, `hold 20 ${FIRST}`, `schedule ${FIRST}`]);
      expect(readings()).toBe(before);
      expect(jest.getTimerCount()).toBe(0);
    });

    test('a Heat waiting to read its room is sent at once, without reading', async () => {
      await start();
      warmup.next('deviceOff', { refuse: true });
      await expect(plugin.mode(FIRST, OFF)).resolves.toBe(FAILED);
      const before = readings();
      const heat = plugin.mode(FIRST, HEAT);
      await advance(100);

      plugin.platform.shutdown();
      await advance(0);

      expect(warmup.sent()).toEqual([`off ${FIRST}`, `hold 20 ${FIRST}`]);
      await expect(heat).resolves.toBe('success');
      expect(readings()).toBe(before);
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  test('a slider moved several times within 1.2 s sends one hold', async () => {
    await start();
    const written = [];
    for (const value of [20, 21, 22, 23, 24, 25]) {
      written.push(plugin.temperature(FIRST, value));
      await advance(200);
    }
    await settle();

    await expect(Promise.all(written)).resolves.toEqual(written.map(() => 'success'));
    expect(warmup.sent()).toEqual([`hold 25 ${FIRST}`]);
  });
});
