// The optional Screen light: the standby brightness of a thermostat's screen.
// Run with the real client against the simulated Warmup.

const { SimulatedWarmup } = require('../simulated-warmup');
const { runPlugin, loadPlugin, Service, Characteristic } = require('../simulated-homebridge');

const FIRST = 100001;
const SECOND = 100002;
const OFF = 0;
const HEAT = 1;
const FAILED = -70402;
const ON = { enableScreenBrightness: true };

describe('the Screen light', () => {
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

  // Rooms are numbered from FIRST, with a standby level of 7 unless said.
  async function start(rooms = [{}], config = ON) {
    warmup = new SimulatedWarmup(rooms.map((room, index) => ({ id: FIRST + index, ...room })));
    restoreFetch = warmup.install();
    plugin = await runPlugin(config);
  }

  // Homebridge stops and starts again, restoring the tiles from its cache.
  async function restart(config) {
    const cached = [...plugin.platform.accessories.values()];
    plugin.platform.shutdown();
    plugin = await runPlugin(config, { cached });
  }

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  // Past a change's 300 ms wait.
  const settle = () => advance(600);
  const poll = () => advance(plugin.platform.refresh * 1000);

  const light = (roomId = FIRST) => plugin.tile(roomId).getService(Service.Lightbulb);
  const onOf = (roomId) => light(roomId).getCharacteristic(Characteristic.On);
  const brightnessOf = (roomId) => light(roomId).getCharacteristic(Characteristic.Brightness);
  const shown = (roomId) => [onOf(roomId).value, brightnessOf(roomId).value];
  const told = (written) => written.then(() => 'success', (err) => err.status);
  const turn = (value, roomId) => told(onOf(roomId).write(value));
  const dim = (percent, roomId) => told(brightnessOf(roomId).write(percent));

  // A change past its wait, with what HomeKit was told.
  async function after(written) {
    await settle();
    return written;
  }

  describe('which tiles have one', () => {
    test('a light in ten steps, named for the screen and not linked to the thermostat', async () => {
      await start();

      expect(light().name).toBe(`Room ${FIRST} Screen`);
      expect(light().subtype).toBe('screen');
      expect(brightnessOf().props).toMatchObject({ minStep: 10 });
      expect(shown()).toEqual([true, 70]);
      const thermostat = plugin.tile(FIRST).getService(Service.Thermostat);
      expect(thermostat.linkedServices).not.toContain(light());
    });

    test.each([null, undefined])('a room whose level is %p gets no light, unlike its neighbour', async (level) => {
      await start([{}, { brightnessStdby: level }]);

      expect(light(FIRST)).toBeDefined();
      expect(light(SECOND)).toBeUndefined();
    });

    test.each([255, -1, 4.5])('a room whose level is %p at the start gets no light either', async (level) => {
      await start([{}, { brightnessStdby: level }]);

      expect(light(FIRST)).toBeDefined();
      expect(light(SECOND)).toBeUndefined();
    });

    test.each([null, 255])('a light already there stays when a restart reads %p', async (level) => {
      await start();
      warmup.change(FIRST, { brightnessStdby: level });

      await restart(ON);

      expect(light().name).toBe(`Room ${FIRST} Screen`);
    });

    // The simulated Warmup returns the level whatever is asked for, so this looks
    // at the query itself.
    test.each([[{}, false], [ON, true]])('with %o the room query asks for the level: %p', async (config, asked) => {
      await start([{}], config);

      const queries = globalThis.fetch.mock.calls.map(([, init]) => JSON.parse(init.body).query).filter(Boolean);
      expect(queries.map((query) => query.includes('brightnessStdby'))).toEqual([asked]);
    });

    test('the setting off, then on, then off again', async () => {
      await start([{}], {});
      expect(light()).toBeUndefined();

      await restart(ON);
      expect(light().name).toBe(`Room ${FIRST} Screen`);
      await expect(after(dim(40))).resolves.toBe('success');

      await restart({});
      expect(light()).toBeUndefined();
      expect(plugin.tile(FIRST).getService(Service.Thermostat)).toBeDefined();
      expect(plugin.tile(FIRST).getService(Service.LockMechanism)).toBeDefined();
      expect(warmup.sent()).toEqual([`screen 4 ${FIRST}`]);
    });

    test('a room added while running gets its light at that poll', async () => {
      await start();
      warmup.add({ id: SECOND, brightnessStdby: 2 });

      await poll();

      expect(light(SECOND).name).toBe(`Room ${SECOND} Screen`);
      expect(shown(SECOND)).toEqual([true, 20]);
    });
  });

  describe('a change from HomeKit', () => {
    test('70 % is sent as 7, without reading the room first', async () => {
      await start([{ brightnessStdby: 3 }]);
      const readings = warmup.count('query');

      await expect(after(dim(70))).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`screen 7 ${FIRST}`]);
      expect(warmup.room(FIRST).brightnessStdby).toBe(7);
      expect(warmup.count('query')).toBe(readings);
    });

    test.each([[0, 0], [1, 1], [4, 1], [5, 1]])('%i %% is sent as level %i', async (percent, level) => {
      await start();

      await expect(after(dim(percent))).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`screen ${level} ${FIRST}`]);
    });

    test('a drag sends once, with the last value, and answers every caller', async () => {
      await start();

      const written = [dim(20)];
      await advance(200);
      written.push(dim(40));
      await advance(200);
      written.push(dim(90));
      await advance(299);
      expect(warmup.sent()).toEqual([]);
      await advance(1);

      await expect(Promise.all(written)).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`screen 9 ${FIRST}`]);
    });

    test('Off sends 0, and On returns to the last level above 0', async () => {
      await start();

      await expect(after(turn(false))).resolves.toBe('success');
      await advance(2000);
      // Off, still showing the level On brings back.
      expect(shown()).toEqual([false, 70]);
      await expect(after(turn(true))).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`, `screen 7 ${FIRST}`]);
    });

    test('a brightness of 0 sends 0, and On returns from that too', async () => {
      await start();

      await after(dim(0));
      await after(turn(true));

      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`, `screen 7 ${FIRST}`]);
    });

    test('with no level above 0 known, On sends 5', async () => {
      await start([{ brightnessStdby: 0 }]);
      expect(shown()).toEqual([false, 50]);

      await expect(after(turn(true))).resolves.toBe('success');

      expect(warmup.sent()).toEqual([`screen 5 ${FIRST}`]);
    });

    test('On returns to a level sent from Home before any reading showed it', async () => {
      await start();

      await after(dim(40));
      await after(turn(false));
      await after(turn(true));

      expect(warmup.sent()).toEqual([`screen 4 ${FIRST}`, `screen 0 ${FIRST}`, `screen 4 ${FIRST}`]);
    });

    test('a level set on the thermostat shows after a poll, and On returns to it', async () => {
      await start();
      warmup.change(FIRST, { brightnessStdby: 3 });

      await poll();
      expect(shown()).toEqual([true, 30]);
      await after(turn(false));
      await after(turn(true));

      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`, `screen 3 ${FIRST}`]);
    });

    test('the level On returns to is kept over a restart', async () => {
      await start([{ brightnessStdby: 6 }]);
      warmup.change(FIRST, { brightnessStdby: 0 });

      await restart(ON);
      await after(turn(true));

      expect(warmup.sent()).toEqual([`screen 6 ${FIRST}`]);
    });

    test.each(['On first', 'brightness first'])('On with 40 %% in one request (%s) is one write', async (order) => {
      await start([{ brightnessStdby: 0 }]);
      const writes = [() => turn(true), () => dim(40)];
      if (order === 'brightness first') writes.reverse();

      const written = Promise.all(writes.map((write) => write()));
      await settle();

      await expect(written).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`screen 4 ${FIRST}`]);
    });

    test.each(['Off first', 'brightness first'])('Off with a brightness in one request (%s) sends 0', async (order) => {
      await start();
      const writes = [() => turn(false), () => dim(40)];
      if (order === 'brightness first') writes.reverse();

      const written = Promise.all(writes.map((write) => write()));
      await settle();

      await expect(written).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`]);
    });

    test.each(['On first', 'brightness first'])('On with 0 %% in one request (%s) sends 0', async (order) => {
      await start();
      const writes = [() => turn(true), () => dim(0)];
      if (order === 'brightness first') writes.reverse();

      const written = Promise.all(writes.map((write) => write()));
      await settle();

      await expect(written).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`]);
    });

    // Two requests, the second still within the wait of the first.
    test.each([
      { asked: 'Off, then 40 %', first: () => turn(false), then: () => dim(40), level: 4 },
      { asked: '0 %, then On', first: () => dim(0), then: () => turn(true), level: 7 }
    ])('$asked in a later request, sends $level', async ({ first, then, level }) => {
      await start();

      const written = [first()];
      await advance(100);
      written.push(then());
      await advance(299);
      expect(warmup.sent()).toEqual([]);
      await advance(1);

      await expect(Promise.all(written)).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`screen ${level} ${FIRST}`]);
    });

    test.each(['Off first', 'brightness first'])('Off, then Off with 60 %% in one later request (%s), sends 0', async (order) => {
      await start();
      const later = [() => turn(false), () => dim(60)];
      if (order === 'brightness first') later.reverse();

      const written = [turn(false)];
      await advance(100);
      written.push(...later.map((write) => write()));
      await settle();

      await expect(Promise.all(written)).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`screen 0 ${FIRST}`]);
    });

    test('40 %, then On in a later request, sends 4', async () => {
      await start();

      const written = [dim(40)];
      await advance(100);
      written.push(turn(true));
      await settle();

      await expect(Promise.all(written)).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`screen 4 ${FIRST}`]);
    });

    test('On asked while a brightness waits behind a slow write sends that level', async () => {
      await start();
      const held = warmup.hold('deviceFixed');
      const written = [plugin.temperature(FIRST, 22)];
      await settle();
      written.push(dim(40));
      await settle();                                   // queued behind the hold
      written.push(turn(true));
      await settle();

      held.release();
      await advance(0);

      await expect(Promise.all(written)).resolves.toEqual(['success', 'success', 'success']);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `screen 4 ${FIRST}`, `screen 4 ${FIRST}`]);
    });

    test('a refused change is told to HomeKit and logged, and its level is not remembered', async () => {
      await start();
      warmup.next('deviceAdvanced', { refuse: true });

      await expect(after(dim(40))).resolves.toBe(FAILED);
      expect(plugin.log.error).toHaveBeenCalledWith(
        'Set Screen for %s failed: %s', `Room ${FIRST}`, 'Warmup GraphQL: Operation failed'
      );

      await after(turn(true));
      expect(warmup.room(FIRST).brightnessStdby).toBe(7);
    });

    test('takes its turn in the room queue', async () => {
      await start();
      const held = warmup.hold('deviceFixed');
      const temperature = plugin.temperature(FIRST, 22);
      await settle();

      const written = dim(40);
      await settle();
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`]);
      held.release();
      await advance(0);

      await expect(Promise.all([temperature, written])).resolves.toEqual(['success', 'success']);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `screen 4 ${FIRST}`]);
    });

    test('shutdown() drops one still waiting', async () => {
      await start();
      const written = dim(40);
      await advance(100);

      plugin.platform.shutdown();
      await advance(1000);

      await expect(written).resolves.toBe(FAILED);
      expect(warmup.sent()).toEqual([]);
    });

    test('a tile from an earlier run refuses one before a start', async () => {
      warmup = new SimulatedWarmup([{ id: FIRST }]);
      restoreFetch = warmup.install();
      const login = warmup.hold('login');
      const api = loadPlugin();
      const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
      const platform = new api.Platform(log, { username: 'u', password: 'p', disableHistory: true, ...ON }, api);
      const tile = api.cachedRoom(FIRST);
      const cachedLight = tile.addService(Service.Lightbulb, `Room ${FIRST} Screen`, 'screen');
      platform.configureAccessory(tile);
      api.emit('didFinishLaunching');
      await advance(0);

      const written = told(cachedLight.getCharacteristic(Characteristic.On).write(false));
      await advance(1000);

      await expect(written).resolves.toBe(FAILED);
      expect(warmup.sent()).toEqual([]);
      platform.shutdown();
      login.release();
      await advance(0);
    });

    test('before a start it is refused at once, not after the wait', async () => {
      warmup = new SimulatedWarmup([{ id: FIRST }]);
      restoreFetch = warmup.install();
      const login = warmup.hold('login');
      const tile = loadPlugin().cachedRoom(FIRST);
      const cachedLight = tile.addService(Service.Lightbulb, `Room ${FIRST} Screen`, 'screen');
      plugin = await runPlugin(ON, { cached: [tile] });
      const answered = jest.fn();

      told(cachedLight.getCharacteristic(Characteristic.On).write(false)).then(answered);
      await advance(0);

      expect(answered).toHaveBeenCalledWith(FAILED);
      plugin.platform.shutdown();
      login.release();
      await advance(0);
    });
  });

  describe('what a reading shows', () => {
    test.each([11, 255, -1])('a level of %p is not shown', async (level) => {
      await start();
      warmup.change(FIRST, { brightnessStdby: level });

      await poll();

      expect(shown()).toEqual([true, 70]);
      await after(turn(true));
      expect(warmup.sent()).toEqual([`screen 7 ${FIRST}`]);
    });

    test('nor is one that is not a whole number', async () => {
      await start();
      warmup.change(FIRST, { brightnessStdby: 4.5 });

      await poll();

      expect(shown()).toEqual([true, 70]);
    });

    test('a reading asked for before a change does not turn the light back', async () => {
      await start();
      warmup.next('query', { answerAfter: 3000 });
      await poll();                                     // asked for, not yet answered
      await after(dim(40));
      const pushed = jest.spyOn(brightnessOf(), 'updateValue');

      await advance(5000);

      expect(pushed).not.toHaveBeenCalledWith(70);
      expect(brightnessOf().value).toBe(40);
    });

    test('nor does one that arrives while a change is still waiting', async () => {
      await start();
      warmup.next('query', { answerAfter: 100 });
      await poll();
      const written = dim(40);
      const pushed = jest.spyOn(brightnessOf(), 'updateValue');

      await advance(200);
      expect(pushed).not.toHaveBeenCalled();

      await expect(after(written)).resolves.toBe('success');
    });

    test('a change is read back shortly after, so one Warmup did not make does not stay on the tile', async () => {
      await start();
      warmup.next('deviceAdvanced', { ignore: true });

      await expect(after(dim(40))).resolves.toBe('success');
      await advance(2000);

      expect(shown()).toEqual([true, 70]);
    });
  });

  describe('beside the thermostat', () => {
    test('a brightness change between a hold and a Heat changes nothing about either', async () => {
      await start();
      await expect(after(plugin.temperature(FIRST, 22))).resolves.toBe('success');

      await after(dim(40));
      const readings = warmup.count('query');
      await expect(plugin.mode(FIRST, HEAT)).resolves.toBe('success');

      // The hold stands as the last mode written: no reading, and nothing to send.
      expect(warmup.count('query')).toBe(readings);
      expect(warmup.sent()).toEqual([`hold 22 ${FIRST}`, `screen 4 ${FIRST}`]);
      expect(warmup.room(FIRST)).toMatchObject({ runMode: 'fixed', targetTemp: 220 });
    });

    test('nor does it stop a hold made in the Warmup app from counting as chosen', async () => {
      await start();
      warmup.apply('deviceFixed', { rid: FIRST, temperature: 230 });

      await after(dim(40));
      await advance(2000);                              // the read-back shows the hold
      await plugin.mode(FIRST, OFF);
      await plugin.mode(FIRST, HEAT);

      expect(warmup.sent()).toEqual([`screen 4 ${FIRST}`, `off ${FIRST}`, `hold 23 ${FIRST}`]);
    });

    test('a change to the room does not keep the light from following a reading', async () => {
      await start();
      const held = warmup.hold('deviceFixed');
      const temperature = plugin.temperature(FIRST, 22);
      await settle();
      warmup.change(FIRST, { brightnessStdby: 2 });

      await poll();

      expect(shown()).toEqual([true, 20]);
      held.release();
      await advance(0);
      await expect(temperature).resolves.toBe('success');
    });
  });
});
