// The time left on an override, as HomeKit is given it. Run with the real client
// against the simulated Warmup, whose `overrideDur` stays at the length of the
// override, as in the write test of a real account.

const { SimulatedWarmup } = require('../simulated-warmup');
const { loadPlugin, runPlugin, Service, Characteristic } = require('../simulated-homebridge');

const FIRST = 100001;
const MINUTE = 60000;
const FAILED = -70402;

describe('the countdown of an override', () => {
  let warmup;
  let restoreFetch;
  let plugin;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    plugin.platform.shutdown();
    restoreFetch();
    jest.useRealTimers();
  });

  // `before` runs against Warmup before the plugin starts.
  async function start(rooms = [{}], config = {}, before = () => {}) {
    warmup = new SimulatedWarmup(rooms.map((room, index) => ({ id: FIRST + index, ...room })));
    restoreFetch = warmup.install();
    before();
    plugin = await runPlugin(config);
  }

  const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
  const remaining = (roomId = FIRST) => plugin.thermostat(roomId, Characteristic.RemainingDuration).value;
  const appOverride = (temperature = 230, minutes = 60) =>
    warmup.apply('deviceOverride', { rid: FIRST, temperature, minutes });

  // A temperature from HomeKit, past its 300 ms wait.
  async function set(value) {
    const written = plugin.temperature(FIRST, value);
    await advance(600);
    return written;
  }

  test('an override started in the app counts down, from the first reading that shows it', async () => {
    await start([{}], {}, appOverride);
    expect(remaining()).toBe(60 * 60);

    await advance(5 * MINUTE);
    expect(remaining()).toBe(55 * 60);
    await advance(5 * MINUTE);
    expect(remaining()).toBe(50 * 60);
    expect(warmup.room(FIRST).overrideDur).toBe(60);      // Warmup's number did not move
  });

  test('a room not on an override reads 0, whatever minutes Warmup gives', async () => {
    await start([
      { runMode: 'fixed', roomMode: 'fixed', overrideDur: 60 },
      { runMode: 'schedule', overrideDur: 60 },
      { runMode: 'off', targetTemp: 0, overrideDur: 60 },
      { runMode: 'anti_frost', overrideDur: 60 }
    ]);

    expect([0, 1, 2, 3].map((index) => remaining(FIRST + index))).toEqual([0, 0, 0, 0]);
  });

  test.each([
    { what: 'another temperature', change: () => appOverride(240), then: 60 },
    { what: 'more minutes', change: () => appOverride(230, 90), then: 90 }
  ])('a new override in the app, with $what, starts again', async ({ change, then }) => {
    await start([{}], {}, appOverride);
    await advance(10 * MINUTE);
    expect(remaining()).toBe(50 * 60);

    change();
    await advance(MINUTE);

    expect(remaining()).toBe(then * 60);
  });

  test('an identical override after a reading that showed none starts again', async () => {
    await start([{}], {}, appOverride);
    await advance(10 * MINUTE);
    expect(remaining()).toBe(50 * 60);

    warmup.apply('deviceOff', { rid: FIRST });
    await advance(MINUTE);
    expect(remaining()).toBe(0);
    appOverride();
    await advance(MINUTE);

    expect(remaining()).toBe(60 * 60);
  });

  test('timed: the count starts when Warmup accepts the override, not at the first reading', async () => {
    await start([{}], { holdMode: 'timed' });
    await expect(set(23)).resolves.toBe('success');

    warmup.always('query', { drop: true });
    await advance(5 * MINUTE);
    warmup.always('query', null);
    await advance(MINUTE);

    // Six minutes after it was accepted, and the first reading to show it.
    expect(remaining()).toBe(54 * 60);
  });

  test('timed: the same temperature sent again starts again', async () => {
    await start([{}], { holdMode: 'timed' });
    await set(23);
    await advance(10 * MINUTE);
    expect(remaining()).toBe(50 * 60);

    await set(23);
    await advance(2000);                                  // the read-back

    expect(remaining()).toBe(60 * 60 - 2);
  });

  test.each([
    { answer: 'refused', behaviour: { refuse: true }, told: FAILED },
    { answer: 'answered false', behaviour: { ignore: true, answer: false }, told: 'success' }
  ])('timed: an override $answer does not start it again', async ({ behaviour, told }) => {
    await start([{}], { holdMode: 'timed' });
    await set(23);
    await advance(10 * MINUTE);
    expect(remaining()).toBe(50 * 60);

    warmup.next('deviceOverride', behaviour);
    await expect(set(23)).resolves.toBe(told);
    await advance(2000);

    expect(remaining()).toBe(50 * 60 - 3);
  });

  test('a restart half way does not begin the count again', async () => {
    await start([{}], {}, appOverride);
    await advance(30 * MINUTE);
    expect(remaining()).toBe(30 * 60);

    // Homebridge saves a tile's context as it stops, and restores it at the next
    // start.
    const saved = JSON.stringify(plugin.tile(FIRST).context);
    plugin.platform.shutdown();
    await advance(MINUTE);

    const api = loadPlugin();
    const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
    const platform = new api.Platform(log, { username: 'u', password: 'p', disableHistory: true }, api);
    plugin = { platform };                                // for the teardown
    const cached = api.cachedRoom(FIRST);
    cached.context = JSON.parse(saved);
    platform.configureAccessory(cached);
    api.emit('didFinishLaunching');
    await advance(0);

    expect(cached.getService(Service.Thermostat).getCharacteristic(Characteristic.RemainingDuration).value)
      .toBe(29 * 60);
  });
});
