// A start that fails: every change is refused until one has succeeded, and it is
// tried again. Run with the real client against the simulated Warmup.

const { SimulatedWarmup } = require('../simulated-warmup');
const { loadPlugin, Service, Characteristic } = require('../simulated-homebridge');

const FIRST = 100001;
const SECONDS = 1000;
const HOUR = 3600 * SECONDS;
const REFUSED = -70402;

describe('a start that fails', () => {
  let warmup;
  let restoreFetch;
  let api;
  let log;
  let platform;
  let tiles;

  beforeEach(() => {
    jest.useFakeTimers();
    warmup = new SimulatedWarmup([{ id: FIRST }]);
    restoreFetch = warmup.install();
    api = loadPlugin();
    log = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
    platform = null;
    // What an earlier run left in Homebridge's cache.
    tiles = { room: api.cachedRoom(FIRST), vacation: api.cachedSwitch('vacation'), frost: api.cachedSwitch('frost') };
  });
  afterEach(() => {
    if (platform) platform.shutdown();
    restoreFetch();
    jest.useRealTimers();
  });

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  const flush = () => advance(0);

  function start(config = {}, cached = Object.values(tiles)) {
    platform = new api.Platform(log, { username: 'u', password: 'p', disableHistory: true, ...config }, api);
    cached.forEach((accessory) => platform.configureAccessory(accessory));
    api.emit('didFinishLaunching');
    return platform;
  }

  const characteristicOf = (tile, service, characteristic) => tile.getService(service).getCharacteristic(characteristic);
  const mode = () => characteristicOf(tiles.room, Service.Thermostat, Characteristic.TargetHeatingCoolingState);
  const outcome = (written) => written.then(() => 'success', (err) => err.status);

  // One change of every kind the cached tiles take.
  async function changeEverything() {
    const results = Promise.all([
      mode().write(0),
      mode().write(1),
      mode().write(3),
      characteristicOf(tiles.room, Service.Thermostat, Characteristic.TargetTemperature).write(22),
      characteristicOf(tiles.room, Service.LockMechanism, Characteristic.LockTargetState).write(1),
      characteristicOf(tiles.vacation, Service.Switch, Characteristic.On).write(true),
      characteristicOf(tiles.frost, Service.Switch, Characteristic.On).write(false)
    ].map(outcome));
    await advance(1 * SECONDS);
    return results;
  }
  const EVERY_ONE_REFUSED = Array(7).fill(REFUSED);

  // Seconds from the first login to each one.
  function loginTimes() {
    const logins = warmup.requests.filter((request) => request.op === 'login');
    return logins.map((request) => (request.at - logins[0].at) / SECONDS);
  }

  test.each(['login', 'query'])('a change while the %s is under way is refused, and nothing is sent', async (op) => {
    const held = warmup.hold(op);
    start();
    await flush();

    await expect(changeEverything()).resolves.toEqual(EVERY_ONE_REFUSED);
    expect(platform.thermostats).toBeNull();
    expect(warmup.sent()).toEqual([]);

    held.release();
    await flush();
    await expect(outcome(mode().write(0))).resolves.toBe('success');
    expect(warmup.sent()).toEqual([`off ${FIRST}`]);
  });

  test('after a failed start every change is refused, and nothing is sent', async () => {
    warmup.next('login', { drop: true });
    start();
    await flush();

    await expect(changeEverything()).resolves.toEqual(EVERY_ONE_REFUSED);
    expect(warmup.sent()).toEqual([]);
  });

  test('without credentials every change is refused, and Warmup is never asked', async () => {
    start({ password: '' });
    await flush();

    await expect(changeEverything()).resolves.toEqual(EVERY_ONE_REFUSED);
    await advance(HOUR);
    expect(warmup.requests).toEqual([]);
  });

  test('two failures, then a start that works', async () => {
    warmup.next('login', { drop: true });
    warmup.next('query', { http: 500 });
    start();
    await flush();
    expect(warmup.count('login')).toBe(1);

    await advance(30 * SECONDS - 1);
    expect(warmup.count('login')).toBe(1);
    await advance(1);
    expect(warmup.count('login')).toBe(2);
    await advance(60 * SECONDS - 1);
    expect(warmup.count('login')).toBe(2);
    expect(platform._pollTimer).toBeNull();
    await advance(1);

    // A new client each time, so each attempt logs in.
    expect(warmup.count('login')).toBe(3);
    expect(platform._pollTimer).not.toBeNull();
    await expect(outcome(mode().write(0))).resolves.toBe('success');
    expect(warmup.sent()).toEqual([`off ${FIRST}`]);
    expect(warmup.room(FIRST).runMode).toBe('off');

    // And no further attempt, only the poll.
    await advance(HOUR);
    expect(warmup.count('login')).toBe(3);
  });

  test('the wait doubles from 30 seconds to 8 minutes, then stays at 15', async () => {
    warmup.always('login', { drop: true });
    start();
    await advance(3630 * SECONDS);

    expect(loginTimes()).toEqual([0, 30, 90, 210, 450, 930, 1830, 2730, 3630]);
    expect(log.error).toHaveBeenCalledWith(expect.stringContaining('Trying again'), expect.any(String), 30);
  });

  test.each([
    { name: 'no rooms', arrange: () => warmup.remove(FIRST), undo: () => warmup.add({ id: FIRST }) },
    { name: 'no location', arrange: () => { warmup.noLocation = true; }, undo: () => { warmup.noLocation = false; } }
  ])('$name is a failed start: cached tiles stay and refuse, until a later attempt finds the room', async ({ arrange, undo }) => {
    arrange();
    start();
    await flush();

    expect(platform._pollTimer).toBeNull();
    expect(api.unregistered).toEqual([]);
    expect(api.registered).toEqual([]);
    await expect(changeEverything()).resolves.toEqual(EVERY_ONE_REFUSED);
    expect(warmup.sent()).toEqual([]);

    undo();
    await advance(30 * SECONDS);
    expect(warmup.count('login')).toBe(2);
    expect(platform._pollTimer).not.toBeNull();
    await expect(outcome(mode().write(0))).resolves.toBe('success');
    expect(warmup.sent()).toEqual([`off ${FIRST}`]);
  });

  test('with nothing cached, no rooms adds no tile and no switch until there is a room', async () => {
    warmup.remove(FIRST);
    start({}, []);
    await flush();
    expect(api.registered).toEqual([]);

    warmup.add({ id: FIRST });
    await advance(30 * SECONDS);
    expect(api.registered.map((accessory) => accessory.UUID)).toEqual([
      `UUID(warmup4ie:${FIRST})`, 'UUID(warmup4ie:vacation:12345)', 'UUID(warmup4ie:frost:12345)'
    ]);
  });

  test('a refused username or password is not tried again, and the log says what to do', async () => {
    warmup.always('login', { refuse: true });
    start();
    await flush();

    await advance(24 * HOUR);
    expect(warmup.count('login')).toBe(1);
    expect(log.error).toHaveBeenCalledWith(
      expect.stringContaining('Correct them in config.json and restart Homebridge'),
      'Warmup API: invalid email or password (errorCode 101)'
    );
    await expect(changeEverything()).resolves.toEqual(EVERY_ONE_REFUSED);
    expect(warmup.sent()).toEqual([]);
  });

  test('a login refused for another reason is tried again', async () => {
    warmup.next('login', { refuse: 999 });
    start();
    await advance(30 * SECONDS);

    expect(warmup.count('login')).toBe(2);
    expect(platform._pollTimer).not.toBeNull();
  });

  test('shutdown() during the wait: no timer is left and nothing more is tried', async () => {
    warmup.next('login', { drop: true });
    start();
    await flush();
    expect(jest.getTimerCount()).toBe(1);

    api.emit('shutdown');
    expect(jest.getTimerCount()).toBe(0);
    await advance(HOUR);
    expect(warmup.count('login')).toBe(1);
  });

  test('shutdown() during an attempt that then fails: nothing is scheduled', async () => {
    const held = warmup.hold('login', { drop: true });
    start();
    await flush();

    api.emit('shutdown');
    held.release();
    await advance(HOUR);

    expect(jest.getTimerCount()).toBe(0);
    expect(warmup.count('login')).toBe(1);
  });
});
