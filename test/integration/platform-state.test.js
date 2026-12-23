// Platform-level regressions for the dynamic-platform wiring (v3.1+):
// - Cached accessories are honoured (`configureAccessory`)
// - Live discovery registers new + unregisters stale accessories
// - Multiple platform instances don't share state (no module-level singletons)
// - Missing config / failed bootstrap don't start polling or tear out cache

class FakePlatformAccessory {
  constructor(name, accessoryUuid) {
    this.displayName = name;
    this.UUID = accessoryUuid;
    this.context = {};
    this._services = new Map();
  }
  getService(type) { return this._services.get(typeKey(type)); }
  addService(type, name) {
    const svc = makeService(type, name);
    this._services.set(typeKey(type), svc);
    return svc;
  }
  removeService(svc) {
    for (const [key, candidate] of this._services) {
      if (candidate === svc) { this._services.delete(key); return; }
    }
  }
}

function typeKey(type) {
  // The fake hap "types" we plug in are just unique sentinel strings.
  return type && type.__sentinel;
}

function makeService(type, name) {
  const characteristics = new Map();
  return {
    type,
    name,
    setCharacteristic: function (charType) {
      // Chainable; ignore values for this test.
      const c = ensureCharacteristic(characteristics, charType);
      void c;
      return this;
    },
    getCharacteristic: function (charType) {
      return ensureCharacteristic(characteristics, charType);
    },
    setPrimaryService: jest.fn(),
    isPrimaryService: false,
    // Mirrors HAP-NodeJS's Service.linkedServices array so disable-flag
    // tests can verify the unlink-before-remove path.
    linkedServices: [],
    addLinkedService: function (svc) {
      if (!this.linkedServices.includes(svc)) this.linkedServices.push(svc);
    },
    removeLinkedService: function (svc) {
      const idx = this.linkedServices.indexOf(svc);
      if (idx >= 0) this.linkedServices.splice(idx, 1);
    }
  };
}

function ensureCharacteristic(map, charType) {
  let c = map.get(charType);
  if (!c) {
    let setHandler = null;
    c = {
      setProps: jest.fn(function () { return this; }),
      onSet: jest.fn(function (handler) { setHandler = handler; return this; }),
      updateValue: jest.fn(function () { return this; }),
      // Allow tests to invoke the bound onSet handler directly.
      _invokeSet: (value) => setHandler && setHandler(value)
    };
    map.set(charType, c);
  }
  return c;
}

function fakeHomebridge() {
  const calls = { register: [], unregister: [], update: [] };
  const sentinel = (n) => ({ __sentinel: n });
  return {
    calls,
    hap: {
      Service: {
        AccessoryInformation: sentinel('AccessoryInformation'),
        Thermostat: sentinel('Thermostat'),
        TemperatureSensor: sentinel('TemperatureSensor'),
        Switch: sentinel('Switch'),
        LockMechanism: sentinel('LockMechanism')
      },
      Characteristic: {
        Manufacturer: 'Manufacturer',
        Model: 'Model',
        SerialNumber: 'SerialNumber',
        FirmwareRevision: 'FirmwareRevision',
        Name: 'Name',
        CurrentTemperature: 'CurrentTemperature',
        TargetTemperature: 'TargetTemperature',
        CurrentHeatingCoolingState: 'CurrentHeatingCoolingState',
        TargetHeatingCoolingState: 'TargetHeatingCoolingState',
        StatusActive: 'StatusActive',
        RemainingDuration: 'RemainingDuration',
        On: 'On',  // Switch service's primary characteristic
        // LockMechanism characteristics — UNSECURED=0, SECURED=1
        LockCurrentState: { name: 'LockCurrentState', UNSECURED: 0, SECURED: 1, JAMMED: 2, UNKNOWN: 3 },
        LockTargetState: { name: 'LockTargetState', UNSECURED: 0, SECURED: 1 },
        // Object form because the source reads `.NO_FAULT` / `.GENERAL_FAULT`
        // sub-properties. Map.get() uses object identity for the lookup.
        StatusFault: { name: 'StatusFault', NO_FAULT: 0, GENERAL_FAULT: 1 }
      },
      HapStatusError: class HapStatusError extends Error {
        constructor(status) { super(String(status)); this.status = status; }
      },
      HAPStatus: {
        OPERATION_TIMED_OUT: -70408,
        INSUFFICIENT_AUTHORIZATION: -70411,
        SERVICE_COMMUNICATION_FAILURE: -70402
      },
      uuid: {
        generate: (seed) => `UUID(${seed})`
      }
    },
    platformAccessory: FakePlatformAccessory,
    _events: new Map(),
    on: function (name, handler) {
      const list = this._events.get(name) || [];
      list.push(handler);
      this._events.set(name, list);
    },
    emit: function (name) {
      (this._events.get(name) || []).forEach((h) => h());
    },
    registerPlatform: (pluginName, platformName, ctor) => {
      calls.register.push({ pluginName, platformName, ctor });
    },
    registerPlatformAccessories: (pluginName, platformName, accessories) => {
      calls.register.push({ kind: 'accessories', accessories });
    },
    unregisterPlatformAccessories: (pluginName, platformName, accessories) => {
      calls.unregister.push(...accessories);
    },
    updatePlatformAccessories: (accessories) => {
      calls.update.push(...accessories);
    }
  };
}

function fakeLog() {
  return { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() };
}

// Mirrors SLIDER_DEBOUNCE_MS in src/index.js — the trailing-edge window that
// coalesces a slider drag into one API call.
const SLIDER_DEBOUNCE_MS = 300;

function room(roomId, roomName, overrides = {}) {
  return {
    roomId, roomName,
    runMode: 'schedule', roomMode: 'program',
    targetTemp: 210, currentTemp: 200, airTemp: '200',
    minTemp: 50, maxTemp: 300,
    isFaultAir: false, isFaultFloor1: false, isFaultFloor2: false,
    ...overrides
  };
}

describe('warmup4ie dynamic platform', () => {
  let PlatformCtor;
  let MockWarmup4IE;
  let MockFakeGato;
  let fakeGatoCtor;
  let clients;
  let historyServices;
  let api;
  let platforms;

  function instantiatePlugin() {
    jest.resetModules();
    clients = [];
    historyServices = [];
    platforms = [];

    jest.doMock('../../src/lib/warmup4ie', () => {
      MockWarmup4IE = jest.fn(function (options, callback) {
        this.options = options;
        this.room = [];
        this._locId = options.username === 'one@example.com' ? 12345 : 67890;
        this.getStatus = jest.fn(async () => this.room.filter(Boolean));
        this.setRoomAuto = jest.fn(async () => {});
        this.setRoomOff = jest.fn(async () => {});
        this.setTargetTemperature = jest.fn(async () => {});
        this.setRoomFixed = jest.fn(async () => {});
        // Location-wide mode mutations (M6 batch 4)
        this.setLocationFrost = jest.fn(async () => {});
        this.clearLocationFrost = jest.fn(async () => {});
        this.setLocationHoliday = jest.fn(async () => {});
        this.clearLocationHoliday = jest.fn(async () => {});
        // Per-room child lock (M6 batch 5)
        this.setRoomChildLock = jest.fn(async () => {});
        clients.push(this);

        if (options.username === 'fail@example.com') {
          queueMicrotask(() => callback(new Error('login failed')));
          return;
        }

        const id = options.username === 'one@example.com' ? 100001 : 200002;
        this.room[id] = room(id, options.username);
        queueMicrotask(() => callback(null, [this.room[id]]));
      });
      return { Warmup4IE: MockWarmup4IE };
    });

    // Mock fakegato — its real implementation touches disk and bundles
    // EveHomeKitTypes. We only care that the constructor is called and
    // addEntry runs per pushRoomState.
    fakeGatoCtor = jest.fn(function FakeGatoHistoryService(type, accessory, options) {
      this.type = type;
      this.accessory = accessory;
      this.options = options;
      this.addEntry = jest.fn();
      historyServices.push(this);
    });
    MockFakeGato = jest.fn(() => fakeGatoCtor);
    jest.doMock('../../src/vendor/fakegato-history/fakegato-history', () => MockFakeGato);

    api = fakeHomebridge();
    const plugin = require('../../src/index.js');
    plugin(api);
    // Wrap the real constructor so every platform a test builds is torn down
    // in afterEach. A failing assertion skips the test's own trailing
    // `platform.shutdown()`, and the leaked poll interval then keeps the
    // whole jest run alive until it is force-killed — turning one clear
    // assertion failure into a hung suite with no output.
    const RawPlatformCtor = api.calls.register[0].ctor;
    PlatformCtor = function (...args) {
      const platform = new RawPlatformCtor(...args);
      platforms.push(platform);
      return platform;
    };
    PlatformCtor.prototype = RawPlatformCtor.prototype;
  }

  beforeEach(() => instantiatePlugin());
  afterEach(() => {
    platforms.forEach((platform) => {
      try { platform.shutdown(); } catch { /* already shut down */ }
    });
    jest.dontMock('../../src/lib/warmup4ie');
    jest.dontMock('../../src/vendor/fakegato-history/fakegato-history');
  });

  test('missing credentials: no Warmup client, no poll timer, cached accessories preserved', () => {
    const platform = new PlatformCtor(fakeLog(), { name: 'WarmUP' }, api);
    // Pre-populate a cached accessory (Homebridge restored it from disk).
    const cached = new FakePlatformAccessory('Cached Room', 'UUID(warmup4ie:999)');
    platform.configureAccessory(cached);

    api.emit('didFinishLaunching');

    expect(MockWarmup4IE).not.toHaveBeenCalled();
    expect(platform._pollTimer).toBeNull();
    // Cache untouched — we don't rip out cached accessories on a config typo.
    expect(platform.accessories.size).toBe(1);
    expect(api.calls.unregister).toHaveLength(0);
  });

  test('failed bootstrap: cached accessories preserved, no polling started', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'fail@example.com', password: 'p' },
      api
    );
    const cached = new FakePlatformAccessory('Bedroom', 'UUID(warmup4ie:777)');
    platform.configureAccessory(cached);

    api.emit('didFinishLaunching');
    await new Promise((r) => queueMicrotask(r));

    expect(platform.thermostats).toBeNull();
    expect(platform._pollTimer).toBeNull();
    // Cache survives a failed bootstrap so HomeKit doesn't lose tiles
    // because the Warmup cloud was briefly down at boot.
    expect(platform.accessories.size).toBe(1);
    expect(api.calls.unregister).toHaveLength(0);
  });

  test('discovery: registers new accessories for live rooms not in the cache', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p' },
      api
    );

    api.emit('didFinishLaunching');
    await new Promise((r) => queueMicrotask(r));
    await new Promise((r) => queueMicrotask(r)); // second tick for the inner microtask

    // One room → one new room accessory registered. (Location-mode switches
    // are also registered separately; filter them out by context.kind.)
    const roomRegistrations = api.calls.register.filter((c) =>
      c.kind === 'accessories' && c.accessories.some((acc) => !acc.context.kind)
    );
    expect(roomRegistrations).toHaveLength(1);
    expect(roomRegistrations[0].accessories).toHaveLength(1);
    expect(roomRegistrations[0].accessories[0].displayName).toBe('one@example.com');

    platform.shutdown();
  });

  test('discovery: stale cached accessory not in live rooms is unregistered', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p' },
      api
    );
    // Cache an accessory for a room that's no longer in the Warmup account.
    const stale = new FakePlatformAccessory('Old Room', 'UUID(warmup4ie:999)');
    platform.configureAccessory(stale);

    api.emit('didFinishLaunching');
    await new Promise((r) => queueMicrotask(r));
    await new Promise((r) => queueMicrotask(r));

    expect(api.calls.unregister).toContain(stale);
    expect(platform.accessories.has('UUID(warmup4ie:999)')).toBe(false);

    platform.shutdown();
  });

  test('defensive: empty live rooms list does NOT unregister cached accessories', async () => {
    // Build a Warmup4IE mock that returns 0 rooms.
    jest.resetModules();
    jest.doMock('../../src/lib/warmup4ie', () => {
      const Mock = jest.fn(function (options, callback) {
        this.options = options;
        this.room = [];
        this.getStatus = jest.fn(async () => []);
        this.setRoomAuto = jest.fn(async () => {});
        this.setRoomOff = jest.fn(async () => {});
        this.setTargetTemperature = jest.fn(async () => {});
        queueMicrotask(() => callback(null, []));
      });
      return { Warmup4IE: Mock };
    });
    jest.doMock('../../src/vendor/fakegato-history/fakegato-history', () => MockFakeGato);
    const localApi = fakeHomebridge();
    const plugin = require('../../src/index.js');
    plugin(localApi);
    const LocalPlatformCtor = localApi.calls.register[0].ctor;

    const platform = new LocalPlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, localApi
    );
    // Pre-populate the cache as Homebridge would on restart.
    const cached = new FakePlatformAccessory('Living Room', 'UUID(warmup4ie:111)');
    platform.configureAccessory(cached);

    localApi.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // The cached accessory must still be there — no unregister calls.
    expect(localApi.calls.unregister).toHaveLength(0);
    expect(platform.accessories.has('UUID(warmup4ie:111)')).toBe(true);

    platform.shutdown();
  });

  test('discovery: cached accessory matching a live room is reused (not unregistered)', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p' },
      api
    );
    // Cache the very accessory the live discovery will return.
    const liveUuid = 'UUID(warmup4ie:100001)';
    const cached = new FakePlatformAccessory('Living Room', liveUuid);
    platform.configureAccessory(cached);

    api.emit('didFinishLaunching');
    await new Promise((r) => queueMicrotask(r));
    await new Promise((r) => queueMicrotask(r));

    expect(api.calls.unregister).not.toContain(cached);
    // No NEW *room* registration — cached one was reused. (Location-mode
    // switches do still get registered; filter them out.)
    const newRoomRegistrations = api.calls.register.filter((c) =>
      c.kind === 'accessories' && c.accessories.some((acc) => !acc.context.kind)
    );
    expect(newRoomRegistrations).toHaveLength(0);
    // It's still the same accessory in the platform map.
    expect(platform.accessories.get(liveUuid)).toBe(cached);

    platform.shutdown();
  });

  test('two platform instances keep write operations on their own Warmup clients', async () => {
    const platformOne = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    const platformTwo = new PlatformCtor(
      fakeLog(), { username: 'two@example.com', password: 'p' }, api
    );

    api.emit('didFinishLaunching');
    await new Promise((r) => queueMicrotask(r));
    await new Promise((r) => queueMicrotask(r));

    // Pull the registered accessories out so we can fire setters on them.
    const accessoryOne = platformOne.accessories.get('UUID(warmup4ie:100001)');
    const accessoryTwo = platformTwo.accessories.get('UUID(warmup4ie:200002)');
    expect(accessoryOne).toBeDefined();
    expect(accessoryTwo).toBeDefined();

    // Invoke the .onSet handler attached to TargetHeatingCoolingState directly.
    const thermoOne = accessoryOne.getService(api.hap.Service.Thermostat);
    const thermoTwo = accessoryTwo.getService(api.hap.Service.Thermostat);
    await thermoOne.getCharacteristic('TargetHeatingCoolingState')._invokeSet(0);
    await thermoTwo.getCharacteristic('TargetHeatingCoolingState')._invokeSet(3);

    expect(clients[0].setRoomOff).toHaveBeenCalledWith(100001);
    expect(clients[0].setRoomAuto).not.toHaveBeenCalled();
    expect(clients[1].setRoomOff).not.toHaveBeenCalled();
    expect(clients[1].setRoomAuto).toHaveBeenCalledWith(200002);

    platformOne.shutdown();
    platformTwo.shutdown();
  });

  test('target temperature debounce resolves every caller and sends only the latest value', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });

    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p', holdMode: 'timed' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const thermo = accessory.getService(api.hap.Service.Thermostat);
    const targetTemp = thermo.getCharacteristic('TargetTemperature');

    const first = targetTemp._invokeSet(20);
    const second = targetTemp._invokeSet(21.5);

    jest.advanceTimersByTime(300);
    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();

    expect(clients[0].setTargetTemperature).toHaveBeenCalledTimes(1);
    expect(clients[0].setTargetTemperature).toHaveBeenCalledWith(100001, 21.5);

    platform.shutdown();
    jest.useRealTimers();
  });

  test('StatusFault: NO_FAULT for a healthy room, GENERAL_FAULT when any sensor flag is set', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const thermo = accessory.getService(api.hap.Service.Thermostat);
    const statusFault = thermo.getCharacteristic(api.hap.Characteristic.StatusFault);

    // Initial healthy push from attachAccessoryServices
    expect(statusFault.updateValue).toHaveBeenCalledWith(0); // NO_FAULT

    // Simulate a faulty floor probe on the next poll by mutating the cached
    // room and calling pushRoomState path indirectly via getStatus → poll.
    platform.thermostats.room[100001].isFaultFloor1 = true;
    statusFault.updateValue.mockClear();

    // Trigger a poll cycle manually
    await platform.thermostats.getStatus();
    platform.thermostats.room.forEach((r) => {
      if (r) {
        // updateAccessoryState is module-internal; trigger via the public
        // pushRoomState path by calling the attach helper which calls it.
        // Easier: just call getStatus() and let the polling loop fire — but
        // that needs fake timers. For a unit-test view, fire the attach
        // helper to re-push state.
      }
    });
    // Real polls go through updateAccessoryState → pushRoomState. Trigger
    // the polling loop and let it pick up the mutated room.
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    platform.startPolling();
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(statusFault.updateValue).toHaveBeenCalledWith(1); // GENERAL_FAULT
    platform.shutdown();
    jest.useRealTimers();
  });

  test('fakegato history: a service is attached per accessory and addEntry fires per poll', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });

    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // One accessory → one history service constructed with type 'thermo'
    expect(historyServices).toHaveLength(1);
    expect(historyServices[0].type).toBe('thermo');
    expect(historyServices[0].options).toMatchObject({ disableTimer: true, storage: 'fs' });

    // Initial pushRoomState during attachAccessoryServices recorded one entry
    expect(historyServices[0].addEntry).toHaveBeenCalledTimes(1);
    const firstEntry = historyServices[0].addEntry.mock.calls[0][0];
    expect(firstEntry).toMatchObject({
      currentTemp: 20,    // 200/10
      setTemp: 21,        // 210/10
      valvePosition: 100  // currentTemp < targetTemp → heating, so 100
    });
    expect(typeof firstEntry.time).toBe('number');

    // Drive a poll cycle and verify another addEntry call
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(historyServices[0].addEntry).toHaveBeenCalledTimes(2);

    platform.shutdown();
    jest.useRealTimers();
  });

  test('location-mode switches: Vacation + Frost accessories created with stable per-locId UUIDs', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // UUID seeds use the locId so multi-account installs don't collide.
    const vacationUuid = 'UUID(warmup4ie:vacation:12345)';
    const frostUuid = 'UUID(warmup4ie:frost:12345)';

    expect(platform.accessories.has(vacationUuid)).toBe(true);
    expect(platform.accessories.has(frostUuid)).toBe(true);

    const vacation = platform.accessories.get(vacationUuid);
    expect(vacation.context.kind).toBe('vacation');
    expect(vacation.context.locId).toBe(12345);

    const frost = platform.accessories.get(frostUuid);
    expect(frost.context.kind).toBe('frost');

    platform.shutdown();
  });

  test('location-mode switches: tap on/off invokes the right lib method', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const vacation = platform.accessories.get('UUID(warmup4ie:vacation:12345)');
    const frost = platform.accessories.get('UUID(warmup4ie:frost:12345)');

    const vacationSwitch = vacation.getService(api.hap.Service.Switch);
    const frostSwitch = frost.getService(api.hap.Service.Switch);

    // Tap Vacation ON → setLocationHoliday
    await vacationSwitch.getCharacteristic('On')._invokeSet(true);
    expect(clients[0].setLocationHoliday).toHaveBeenCalled();
    expect(clients[0].clearLocationHoliday).not.toHaveBeenCalled();

    // Tap Vacation OFF → clearLocationHoliday
    await vacationSwitch.getCharacteristic('On')._invokeSet(false);
    expect(clients[0].clearLocationHoliday).toHaveBeenCalled();

    // Tap Frost ON → setLocationFrost
    await frostSwitch.getCharacteristic('On')._invokeSet(true);
    expect(clients[0].setLocationFrost).toHaveBeenCalled();

    // Tap Frost OFF → clearLocationFrost (resume schedule)
    await frostSwitch.getCharacteristic('On')._invokeSet(false);
    expect(clients[0].clearLocationFrost).toHaveBeenCalled();

    platform.shutdown();
  });

  test('location-mode switches: state reflects room runMode on each poll', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });

    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const vacation = platform.accessories.get('UUID(warmup4ie:vacation:12345)');
    const frost = platform.accessories.get('UUID(warmup4ie:frost:12345)');
    const vacationOn = vacation.getService(api.hap.Service.Switch).getCharacteristic('On');
    const frostOn = frost.getService(api.hap.Service.Switch).getCharacteristic('On');

    // Initially neither active (room is in 'schedule' mode).
    vacationOn.updateValue.mockClear();
    frostOn.updateValue.mockClear();

    platform.thermostats.room[100001].runMode = 'holiday';
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(vacationOn.updateValue).toHaveBeenCalledWith(true);
    expect(frostOn.updateValue).toHaveBeenCalledWith(false);

    platform.thermostats.room[100001].runMode = 'anti_frost';
    vacationOn.updateValue.mockClear();
    frostOn.updateValue.mockClear();
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(vacationOn.updateValue).toHaveBeenCalledWith(false);
    expect(frostOn.updateValue).toHaveBeenCalledWith(true);

    platform.shutdown();
    jest.useRealTimers();
  });

  test('location-mode switches survive an unrelated room being unregistered (not nuked)', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    // Cache a stale room accessory that's not in the live response.
    const stale = new FakePlatformAccessory('Old Room', 'UUID(warmup4ie:99)');
    platform.configureAccessory(stale);

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // Stale room got unregistered; location switches did NOT.
    expect(api.calls.unregister).toContain(stale);
    expect(platform.accessories.has('UUID(warmup4ie:vacation:12345)')).toBe(true);
    expect(platform.accessories.has('UUID(warmup4ie:frost:12345)')).toBe(true);

    platform.shutdown();
  });

  test('location-mode switches from an old locId are unregistered', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    const oldVacation = new FakePlatformAccessory('Vacation Mode', 'UUID(warmup4ie:vacation:999)');
    oldVacation.context.kind = 'vacation';
    oldVacation.context.locId = 999;
    platform.configureAccessory(oldVacation);

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(api.calls.unregister).toContain(oldVacation);
    expect(platform.accessories.has('UUID(warmup4ie:vacation:999)')).toBe(false);
    expect(platform.accessories.has('UUID(warmup4ie:vacation:12345)')).toBe(true);

    platform.shutdown();
  });

  test('child lock: LockMechanism service attached, tap toggles via setRoomChildLock', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const lockService = accessory.getService(api.hap.Service.LockMechanism);
    expect(lockService).toBeDefined();

    const target = lockService.getCharacteristic(api.hap.Characteristic.LockTargetState);

    // Tap to lock
    await target._invokeSet(1);  // SECURED
    expect(clients[0].setRoomChildLock).toHaveBeenCalledWith(100001, true);

    // Tap to unlock
    await target._invokeSet(0);  // UNSECURED
    expect(clients[0].setRoomChildLock).toHaveBeenCalledWith(100001, false);

    platform.shutdown();
  });

  test('child lock: state reflects room.lock from polling', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const lockService = accessory.getService(api.hap.Service.LockMechanism);
    const current = lockService.getCharacteristic(api.hap.Characteristic.LockCurrentState);

    // Simulate the device reporting locked
    platform.thermostats.room[100001].lock = true;
    current.updateValue.mockClear();
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(current.updateValue).toHaveBeenCalledWith(1); // SECURED

    // And unlocked
    platform.thermostats.room[100001].lock = false;
    current.updateValue.mockClear();
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(current.updateValue).toHaveBeenCalledWith(0); // UNSECURED

    platform.shutdown();
    jest.useRealTimers();
  });

  test('disableChildLock: skips LockMechanism creation', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableChildLock: true },
      api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    expect(accessory.getService(api.hap.Service.LockMechanism)).toBeUndefined();

    platform.shutdown();
  });

  test('disableChildLock: removes LockMechanism from a previously-cached accessory', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableChildLock: true },
      api
    );
    // Pre-populate a cached accessory that already has a LockMechanism
    // service on it (i.e. a v3.7.0+ user upgrading and turning the option
    // on for the first time).
    const cached = new FakePlatformAccessory('User One', 'UUID(warmup4ie:100001)');
    cached.addService(api.hap.Service.LockMechanism, 'User One Lock');
    platform.configureAccessory(cached);

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(cached.getService(api.hap.Service.LockMechanism)).toBeUndefined();

    platform.shutdown();
  });

  test('disableVacationSwitch: skips creation and unregisters cached vacation accessory', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableVacationSwitch: true },
      api
    );
    // Cached vacation accessory from a previous launch (when the option
    // was off). Use the same locId that the mocked Warmup4IE will resolve
    // to, so the unregister path is "disabled kind" rather than "stale loc".
    const cachedVacation = new FakePlatformAccessory(
      'Vacation Mode', 'UUID(warmup4ie:vacation:12345)'
    );
    cachedVacation.context.kind = 'vacation';
    cachedVacation.context.locId = 12345;
    platform.configureAccessory(cachedVacation);

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(api.calls.unregister).toContain(cachedVacation);
    expect(platform.accessories.has('UUID(warmup4ie:vacation:12345)')).toBe(false);
    // Frost switch is still allowed — verify it was created.
    expect(platform.accessories.has('UUID(warmup4ie:frost:12345)')).toBe(true);

    platform.shutdown();
  });

  test('disableFrostSwitch: skips creation and unregisters cached frost accessory', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableFrostSwitch: true },
      api
    );
    const cachedFrost = new FakePlatformAccessory(
      'Frost Protection', 'UUID(warmup4ie:frost:12345)'
    );
    cachedFrost.context.kind = 'frost';
    cachedFrost.context.locId = 12345;
    platform.configureAccessory(cachedFrost);

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(api.calls.unregister).toContain(cachedFrost);
    expect(platform.accessories.has('UUID(warmup4ie:frost:12345)')).toBe(false);
    expect(platform.accessories.has('UUID(warmup4ie:vacation:12345)')).toBe(true);

    platform.shutdown();
  });

  test('disableAirSensor: skips TemperatureSensor creation', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableAirSensor: true },
      api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    expect(accessory.getService(api.hap.Service.TemperatureSensor)).toBeUndefined();
    // Thermostat is still present — only the standalone air-sensor tile is hidden.
    expect(accessory.getService(api.hap.Service.Thermostat)).toBeDefined();

    platform.shutdown();
  });

  test('disableAirSensor: removes TemperatureSensor from a previously-cached accessory', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableAirSensor: true },
      api
    );
    // Pre-populate a cached accessory that already has a TemperatureSensor
    // service (i.e. a v3.x user upgrading and turning the option on for
    // the first time). Also stash a v3.10.3-era link so we exercise the
    // unlink-before-remove path that prevents a dangling reference in
    // `thermo.linkedServices` after the service is gone.
    const cached = new FakePlatformAccessory('User One', 'UUID(warmup4ie:100001)');
    const cachedThermo = cached.addService(api.hap.Service.Thermostat, 'User One');
    const cachedTemp = cached.addService(api.hap.Service.TemperatureSensor, 'User One Air');
    cachedThermo.addLinkedService(cachedTemp);
    expect(cachedThermo.linkedServices).toContain(cachedTemp);
    platform.configureAccessory(cached);

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(cached.getService(api.hap.Service.TemperatureSensor)).toBeUndefined();
    // No dangling link to the now-removed service.
    expect(cachedThermo.linkedServices).not.toContain(cachedTemp);

    platform.shutdown();
  });

  test('room missing every temperature field: no NaN reaches HAP', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const thermo = accessory.getService(api.hap.Service.Thermostat);
    const air = accessory.getService(api.hap.Service.TemperatureSensor);
    const targetTemp = thermo.getCharacteristic(api.hap.Characteristic.TargetTemperature);
    const currentTemp = thermo.getCharacteristic(api.hap.Characteristic.CurrentTemperature);
    const airTemp = air.getCharacteristic(api.hap.Characteristic.CurrentTemperature);

    // `normalizeRoom` defaults these, so reaching the platform with them
    // still missing means either a cached room from an older release or a
    // future schema change. Either way HAP must not see NaN — it rejects
    // non-finite values and the accessory goes dead in HomeKit.
    platform.thermostats.room[100001] = room(100001, 'Unpaired', {
      minTemp: undefined, maxTemp: undefined,
      airTemp: null, currentTemp: undefined, targetTemp: undefined
    });
    [targetTemp, currentTemp, airTemp].forEach((c) => c.updateValue.mockClear());

    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const pushed = [targetTemp, currentTemp, airTemp]
      .flatMap((c) => c.updateValue.mock.calls.map(([v]) => v));
    expect(pushed.every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true);
    expect(pushed).not.toContain(NaN);
    // The air probe reported nothing, so we leave the characteristic alone
    // rather than inventing a 0 °C reading HomeKit would render as real.
    expect(airTemp.updateValue).not.toHaveBeenCalled();

    platform.shutdown();
    jest.useRealTimers();
  });

  test('unusable temperature range: bounds left at HomeKit defaults, warning logged', async () => {
    const log = fakeLog();
    const platform = new PlatformCtor(
      log, { username: 'one@example.com', password: 'p' }, api
    );
    // Inverted range — HAP throws when minValue >= maxValue, which would
    // take the whole accessory down during setup.
    MockWarmup4IE.mockImplementationOnce(function (options, callback) {
      this.room = [];
      this._locId = 12345;
      this.getStatus = jest.fn(async () => this.room.filter(Boolean));
      this.room[100001] = room(100001, 'Inverted', { minTemp: 300, maxTemp: 50 });
      clients.push(this);
      queueMicrotask(() => callback(null, [this.room[100001]]));
    });

    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const targetTemp = accessory
      .getService(api.hap.Service.Thermostat)
      .getCharacteristic(api.hap.Characteristic.TargetTemperature);

    expect(targetTemp.setProps).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledWith(
      expect.stringContaining('unusable temperature range'),
      'Inverted', 300, 50
    );

    platform.shutdown();
  });

  test('nullable temperature fields: absent readings are skipped, not shown as 0 °C', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const thermo = accessory.getService(api.hap.Service.Thermostat);
    const current = thermo.getCharacteristic(api.hap.Characteristic.CurrentTemperature);
    const target = thermo.getCharacteristic(api.hap.Characteristic.TargetTemperature);

    // Every temperature in the GraphQL schema is nullable. `Number(null)` is
    // 0 — not NaN — so a null slips past a plain finite check and lands in
    // HomeKit as a genuine 0 °C reading. `normalizeRoom` maps it to null and
    // the platform skips the write.
    platform.thermostats.room[100001] = room(100001, 'Nulls', {
      currentTemp: null, targetTemp: null
    });
    current.updateValue.mockClear();
    target.updateValue.mockClear();

    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(current.updateValue).not.toHaveBeenCalled();
    expect(target.updateValue).not.toHaveBeenCalled();

    platform.shutdown();
    jest.useRealTimers();
  });

  test('writes for one accessory are serialized, so the last one wins', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p', holdMode: 'timed' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    const target = accessory
      .getService(api.hap.Service.Thermostat)
      .getCharacteristic(api.hap.Characteristic.TargetTemperature);

    // The debounce entry is cleared before its request is awaited, so a
    // second adjustment during the first round trip starts a second request.
    // With an unlucky pair of latencies they land out of order and the device
    // is left obeying the older setpoint — silently, since the next poll then
    // reads that value back. Order must not depend on response timing.
    // The first round trip must still be in flight when the second one is
    // issued, and must finish after it — otherwise the two never overlap and
    // the test passes against the unfixed code too.
    //   t=0    set 20      t=300  flush → request A (400 ms) → would land t=700
    //   t=320  set 22      t=620  flush → request B (0 ms)   → would land t=620
    // Unserialized that lands [22, 20]; serialized, B waits for A.
    const landed = [];
    let call = 0;
    clients[0].setTargetTemperature = jest.fn((roomId, value) => {
      const delay = call++ === 0 ? 400 : 0;
      return new Promise((r) => setTimeout(() => { landed.push(value); r(); }, delay));
    });

    const first = target._invokeSet(20);
    await new Promise((r) => setTimeout(r, SLIDER_DEBOUNCE_MS + 20));
    const second = target._invokeSet(22);
    await Promise.allSettled([first, second]);
    await new Promise((r) => setTimeout(r, 900));

    expect(landed).toEqual([20, 22]);

    platform.shutdown();
  });

  // Rooms come and go in the MyHeating app while Homebridge is running.
  // Before v3.12.0 discovery ran only at `didFinishLaunching`, so neither an
  // addition nor a removal reached HomeKit until a restart.
  describe('live room discovery from the poll tick', () => {
    async function launched() {
      const platform = new PlatformCtor(
        fakeLog(), { username: 'one@example.com', password: 'p' }, api
      );
      api.emit('didFinishLaunching');
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      return platform;
    }

    async function tick(platform) {
      jest.advanceTimersByTime(platform.refresh * 1000);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }

    beforeEach(() => jest.useFakeTimers({ doNotFake: ['queueMicrotask'] }));
    afterEach(() => jest.useRealTimers());

    test('a room added in the Warmup app is registered without a restart', async () => {
      const platform = await launched();
      expect(platform.accessories.has('UUID(warmup4ie:100002)')).toBe(false);

      platform.thermostats.room[100002] = room(100002, 'New Room');
      await tick(platform);

      expect(platform.accessories.has('UUID(warmup4ie:100002)')).toBe(true);
      expect(api.calls.register.some(
        (c) => c.kind === 'accessories' &&
          c.accessories.some((a) => a.UUID === 'UUID(warmup4ie:100002)')
      )).toBe(true);
    });

    test('a room removed in the Warmup app is unregistered without a restart', async () => {
      const platform = await launched();
      platform.thermostats.room[100002] = room(100002, 'Doomed Room');
      await tick(platform);
      const doomed = platform.accessories.get('UUID(warmup4ie:100002)');
      expect(doomed).toBeDefined();

      delete platform.thermostats.room[100002];
      await tick(platform);

      expect(platform.accessories.has('UUID(warmup4ie:100002)')).toBe(false);
      expect(api.calls.unregister).toContain(doomed);
    });

    test('an unchanged room set does not re-attach or rewrite the accessory cache', async () => {
      const platform = await launched();
      // Reconciling calls updatePlatformAccessories, which makes Homebridge
      // rewrite its on-disk cache. On an unchanged room set that would be
      // pure SD-card churn every `refresh` seconds, forever.
      api.calls.update.length = 0;
      await tick(platform);
      await tick(platform);
      expect(api.calls.update).toHaveLength(0);
    });

    test('a transient empty response does not tear out the cached rooms', async () => {
      const platform = await launched();
      const existing = platform.accessories.get('UUID(warmup4ie:100001)');
      // getStatus returning [] is far more likely a Warmup hiccup than the
      // user deleting every thermostat. reconcileAccessories has always
      // guarded this; polling must not route around that guard.
      platform.thermostats.room = [];
      await tick(platform);

      expect(platform.accessories.get('UUID(warmup4ie:100001)')).toBe(existing);
      expect(api.calls.unregister).not.toContain(existing);
    });
  });

  test('disableHistory: no history service, and fakegato is never required', async () => {
    const platform = new PlatformCtor(
      fakeLog(),
      { username: 'one@example.com', password: 'p', disableHistory: true },
      api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    expect(accessory).toBeDefined();
    expect(accessory.historyService).toBeUndefined();
    expect(historyServices).toHaveLength(0);
    // The point of the toggle is not merely skipping the service — it is
    // never requiring the history module at all. Since it is vendored the
    // googleapis cost is gone either way, but the load is still ~4 MB and
    // some work, and a regression to an eager require at plugin init would
    // silently undo `disableHistory` while every other assertion passed.
    expect(MockFakeGato).not.toHaveBeenCalled();

    // Everything else still works — the toggle only costs Eve.app graphs.
    const thermo = accessory.getService(api.hap.Service.Thermostat);
    expect(thermo.getCharacteristic(api.hap.Characteristic.CurrentTemperature).updateValue)
      .toHaveBeenCalledWith(20);

    platform.shutdown();
  });

  test('a broken bundled history copy warns instead of failing silently', async () => {
    // fakegato-history is vendored inside this plugin, so a failed require is
    // our own packaging being wrong, not a missing optional dependency. Until
    // v3.13.2 it logged at debug level: Eve graphs stopped and the startup log
    // looked perfectly clean. The load is deferred to first use, so replacing
    // the mock here — after the plugin module is already required — still
    // takes effect.
    jest.doMock('../../src/vendor/fakegato-history/fakegato-history', () => {
      throw new Error('Unexpected end of input');
    });

    const log = fakeLog();
    const platform = new PlatformCtor(
      log, { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // Degrades rather than crashing: the accessory is otherwise untouched.
    const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
    expect(accessory).toBeDefined();
    expect(accessory.historyService).toBeUndefined();
    const thermo = accessory.getService(api.hap.Service.Thermostat);
    expect(thermo.getCharacteristic(api.hap.Characteristic.CurrentTemperature).updateValue)
      .toHaveBeenCalledWith(20);

    // But it says so, at a level the user actually sees, and only once —
    // the loader memoises, so N accessories must not mean N warnings.
    const warnings = log.warn.mock.calls.map((args) => args.join(' '));
    expect(warnings.filter((w) => /fakegato-history copy failed to load/.test(w))).toHaveLength(1);

    platform.shutdown();
  });

  test('a slow poll does not get a second one stacked on top of it', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // A poll can take up to three requests (initial → re-auth → retry) at
    // REQUEST_TIMEOUT_MS each. Since that was raised to 20 s the worst case
    // exceeds MIN_REFRESH_SECONDS, so setInterval would otherwise fire again
    // over a still-running poll — doubling requests against an API that is
    // already struggling, and racing two writes into the room cache.
    let release;
    const inFlight = new Promise((r) => { release = r; });
    clients[0].getStatus = jest.fn(() => inFlight.then(() => []));

    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    expect(clients[0].getStatus).toHaveBeenCalledTimes(1);

    // Second and third ticks land while the first is still outstanding.
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    expect(clients[0].getStatus).toHaveBeenCalledTimes(1);

    // Once it settles, polling resumes normally.
    release();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    jest.advanceTimersByTime(platform.refresh * 1000);
    await Promise.resolve();
    expect(clients[0].getStatus).toHaveBeenCalledTimes(2);

    platform.shutdown();
    jest.useRealTimers();
  });

  test('a failed poll clears the in-flight flag rather than wedging polling', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    api.emit('didFinishLaunching');
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // The flag is cleared in `finally`, so a throw must not leave it set —
    // otherwise one transient network error would stop polling for good.
    clients[0].getStatus = jest.fn(async () => { throw new Error('boom'); });

    for (let i = 0; i < 3; i++) {
      jest.advanceTimersByTime(platform.refresh * 1000);
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(clients[0].getStatus).toHaveBeenCalledTimes(3);
    expect(platform._pollInFlight).toBe(false);

    platform.shutdown();
    jest.useRealTimers();
  });

  // M8 — the temperature tile shows the reading the Thermostat is not showing,
  // named from the device's own word for it.
  describe('secondary temperature sensor (M8)', () => {
    async function launchWith(roomOverrides) {
      const platform = new PlatformCtor(
        fakeLog(), { username: 'one@example.com', password: 'p' }, api
      );
      MockWarmup4IE.mockImplementationOnce(function (options, callback) {
        this.room = [];
        this._locId = 12345;
        this.getStatus = jest.fn(async () => this.room.filter(Boolean));
        this.room[100001] = room(100001, 'Study', roomOverrides);
        clients.push(this);
        queueMicrotask(() => callback(null, [this.room[100001]]));
      });
      api.emit('didFinishLaunching');
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      return platform;
    }

    test('no second probe: falls back to the air reading and the old "Air" name', async () => {
      // This is the compatibility guarantee. Most installs have one probe, and
      // for them nothing may change — no renamed tile, nothing dropping out of
      // a HomeKit scene.
      const platform = await launchWith({ secondaryTemp: null, secondaryLabel: 'floor', airTemp: 215 });
      const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
      const temp = accessory.getService(api.hap.Service.TemperatureSensor);
      expect(temp.name).toBe('Study Air');
      expect(temp.getCharacteristic(api.hap.Characteristic.CurrentTemperature).updateValue)
        .toHaveBeenCalledWith(21.5);
      platform.shutdown();
    });

    test('second probe present: shows it, named from the device label', async () => {
      const platform = await launchWith({ secondaryTemp: 245, secondaryLabel: 'floor', airTemp: 215 });
      const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
      const temp = accessory.getService(api.hap.Service.TemperatureSensor);
      expect(temp.name).toBe('Study Floor');
      // 24.5 (floor), not 21.5 (air) — the reading the Thermostat is not showing.
      expect(temp.getCharacteristic(api.hap.Characteristic.CurrentTemperature).updateValue)
        .toHaveBeenCalledWith(24.5);
      platform.shutdown();
    });

    test('an unrecognised label falls back to "Air" rather than inventing one', async () => {
      const platform = await launchWith({ secondaryTemp: 245, secondaryLabel: '', airTemp: 215 });
      const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
      expect(accessory.getService(api.hap.Service.TemperatureSensor).name).toBe('Study Air');
      platform.shutdown();
    });

    test('when the reading changes meaning, the tile is recreated so its name is not a lie', async () => {
      const platform = await launchWith({ secondaryTemp: 245, secondaryLabel: 'floor', airTemp: 215 });
      const accessory = platform.accessories.get('UUID(warmup4ie:100001)');
      const before = accessory.getService(api.hap.Service.TemperatureSensor);
      expect(before.name).toBe('Study Floor');

      // Probe removed: the reading reverts to air, so a tile still called
      // "Floor" would be actively misleading.
      platform.thermostats.room[100001] = room(100001, 'Study', {
        secondaryTemp: null, secondaryLabel: 'floor', airTemp: 215
      });
      reattach(platform);

      const after = accessory.getService(api.hap.Service.TemperatureSensor);
      expect(after).not.toBe(before);
      expect(after.name).toBe('Study Air');
      platform.shutdown();
    });

    // Re-runs the attach path the way a poll-tick reconcile would.
    function reattach(platform) {
      platform.reconcileAccessories([platform.thermostats.room[100001]]);
    }
  });

  test('shutdown: clears the poll timer and pending debouncers', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );

    api.emit('didFinishLaunching');
    await new Promise((r) => queueMicrotask(r));
    await new Promise((r) => queueMicrotask(r));

    expect(platform._pollTimer).not.toBeNull();
    platform.shutdown();
    expect(platform._pollTimer).toBeNull();
  });

  test('a discovery result that arrives after shutdown() is ignored', async () => {
    const platform = new PlatformCtor(
      fakeLog(), { username: 'one@example.com', password: 'p' }, api
    );
    platform.configureAccessory(new FakePlatformAccessory('Old Room', 'UUID(warmup4ie:999)'));

    api.emit('didFinishLaunching');
    api.emit('shutdown');                       // the login is still on its way
    await new Promise((r) => setImmediate(r));

    expect(api.calls.register.filter((c) => c.kind === 'accessories')).toHaveLength(0);
    expect(api.calls.unregister).toHaveLength(0);
    expect(api.calls.update).toHaveLength(0);
    expect(platform._pollTimer).toBeNull();
  });

  // After a write the plugin reads Warmup back, and never shows a reading that
  // is older than the write.
  describe('refresh after a write', () => {
    // Mirrors the constants of the same names in src/index.js.
    const REFRESH_AFTER_WRITE_MS = 2000;
    const SECOND_REFRESH_AFTER_WRITE_MS = 15000;
    const STALE_AFTER_WRITE_MS = 1500;
    const FIRST = 100001;
    const SECOND = 100002;

    beforeEach(() => jest.useFakeTimers({ doNotFake: ['queueMicrotask'] }));
    afterEach(() => jest.useRealTimers());

    const advance = (ms) => jest.advanceTimersByTimeAsync(ms);
    const flush = () => advance(0);
    const tick = (platform) => advance(platform.refresh * 1000);

    // The hold mode the next platform is configured with; unset means the default.
    let holdMode;
    beforeEach(() => { holdMode = undefined; });

    async function launched(log = fakeLog()) {
      const platform = new PlatformCtor(
        log, { username: 'one@example.com', password: 'p', holdMode }, api
      );
      api.emit('didFinishLaunching');
      await flush();
      return platform;
    }

    // What Warmup reports for a room from now on.
    function reports(roomId, overrides) {
      clients[0].room[roomId] = room(roomId, `Room ${roomId}`, overrides);
    }

    function addSecondRoom(platform) {
      reports(SECOND);
      platform.reconcileAccessories(clients[0].room.filter(Boolean));
    }

    // The next `getStatus` answers with the rooms as they are when it is asked,
    // but only once released.
    function holdNextRead() {
      let release;
      clients[0].getStatus.mockImplementationOnce(() => {
        const snapshot = clients[0].room.filter(Boolean);
        return new Promise((resolve) => { release = () => resolve(snapshot); });
      });
      return () => release();
    }

    const accessoryFor = (platform, roomId) => platform.accessories.get(`UUID(warmup4ie:${roomId})`);
    const thermostat = (platform, roomId, characteristic) => accessoryFor(platform, roomId)
      .getService(api.hap.Service.Thermostat)
      .getCharacteristic(characteristic);
    const modeOf = (platform, roomId) => thermostat(platform, roomId, 'TargetHeatingCoolingState');
    const setpointOf = (platform, roomId) => thermostat(platform, roomId, 'TargetTemperature');

    test('an accepted mode change is read back once, shortly after, and the tile takes it', async () => {
      const platform = await launched();
      const mode = modeOf(platform, FIRST);
      reports(FIRST, { runMode: 'off' });
      mode.updateValue.mockClear();

      await mode._invokeSet(0);
      await advance(REFRESH_AFTER_WRITE_MS - 1);
      expect(clients[0].getStatus).not.toHaveBeenCalled();
      await advance(1);

      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
      expect(mode.updateValue).toHaveBeenLastCalledWith(0);
      expect(accessoryFor(platform, FIRST).context.room.runMode).toBe('off');
    });

    test('changes to two rooms close together cost one read', async () => {
      const platform = await launched();
      addSecondRoom(platform);

      await modeOf(platform, FIRST)._invokeSet(0);
      await advance(500);
      await modeOf(platform, SECOND)._invokeSet(0);
      await advance(REFRESH_AFTER_WRITE_MS * 2);

      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
    });

    test('a poll requested before a change does not put the old state back', async () => {
      const platform = await launched();
      const accessory = accessoryFor(platform, FIRST);
      const mode = modeOf(platform, FIRST);
      const shown = accessory.context.room;

      reports(FIRST);                       // still on schedule, as a new object
      const release = holdNextRead();
      await tick(platform);
      await mode._invokeSet(0);
      mode.updateValue.mockClear();
      reports(FIRST, { runMode: 'off' });
      release();
      await flush();

      expect(mode.updateValue).not.toHaveBeenCalled();
      expect(accessory.context.room).toBe(shown);

      await advance(REFRESH_AFTER_WRITE_MS);
      expect(mode.updateValue).toHaveBeenLastCalledWith(0);
      expect(accessory.context.room.runMode).toBe('off');
    });

    test('a refresh that falls due during a poll runs once, after it', async () => {
      const platform = await launched();
      let running = 0;
      let mostAtOnce = 0;
      let release;
      clients[0].getStatus = jest.fn(async () => {
        mostAtOnce = Math.max(mostAtOnce, ++running);
        // Only the first read is held open.
        if (!release) await new Promise((resolve) => { release = resolve; });
        running--;
        return clients[0].room.filter(Boolean);
      });

      await tick(platform);
      await modeOf(platform, FIRST)._invokeSet(0);
      await advance(REFRESH_AFTER_WRITE_MS * 2);
      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);

      release();
      await flush();
      expect(clients[0].getStatus).toHaveBeenCalledTimes(2);
      await advance(REFRESH_AFTER_WRITE_MS * 2);
      expect(clients[0].getStatus).toHaveBeenCalledTimes(2);
      expect(mostAtOnce).toBe(1);
    });

    test('a rejected change is read back too', async () => {
      const platform = await launched();
      clients[0].setRoomOff = jest.fn(async () => { throw new Error('Warmup network error: timeout'); });

      await expect(modeOf(platform, FIRST)._invokeSet(0)).rejects.toMatchObject({ status: -70408 });
      await advance(REFRESH_AFTER_WRITE_MS);

      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
    });

    test('in a stale poll, a room that was not changed still updates', async () => {
      const platform = await launched();
      addSecondRoom(platform);
      reports(SECOND, { runMode: 'fixed' });
      const release = holdNextRead();
      await tick(platform);
      await modeOf(platform, FIRST)._invokeSet(0);
      modeOf(platform, SECOND).updateValue.mockClear();
      release();
      await flush();

      expect(modeOf(platform, SECOND).updateValue).toHaveBeenCalledWith(1);
      expect(accessoryFor(platform, SECOND).context.room.runMode).toBe('fixed');
    });

    test('HomeKit is answered by the write, before any read', async () => {
      const platform = await launched();
      clients[0].getStatus = jest.fn(() => new Promise(() => {}));   // never returns

      await modeOf(platform, FIRST)._invokeSet(0);
      expect(clients[0].getStatus).not.toHaveBeenCalled();

      await advance(REFRESH_AFTER_WRITE_MS);
      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
    });

    test('after shutdown no refresh runs, waiting or newly asked for', async () => {
      const platform = await launched();
      addSecondRoom(platform);
      let release;
      clients[0].setRoomOff = jest.fn((roomId) => (roomId === SECOND
        ? new Promise((resolve) => { release = resolve; })
        : Promise.resolve()));

      await modeOf(platform, FIRST)._invokeSet(0);           // its refresh is waiting
      platform.shutdown();
      await advance(REFRESH_AFTER_WRITE_MS * 2);
      expect(clients[0].getStatus).not.toHaveBeenCalled();

      const late = modeOf(platform, SECOND)._invokeSet(0);   // finishes after shutdown
      await flush();
      release();
      await late;
      await advance(REFRESH_AFTER_WRITE_MS * 2);
      expect(clients[0].getStatus).not.toHaveBeenCalled();
    });

    test('a read that ends after shutdown pushes nothing', async () => {
      const platform = await launched();
      const mode = modeOf(platform, FIRST);
      reports(FIRST, { runMode: 'off' });
      const release = holdNextRead();
      await tick(platform);

      platform.shutdown();
      mode.updateValue.mockClear();
      release();
      await flush();

      expect(mode.updateValue).not.toHaveBeenCalled();
    });

    test('a reading that arrives while a change is waiting or being sent is ignored', async () => {
      holdMode = 'timed';
      const platform = await launched();
      const accessory = accessoryFor(platform, FIRST);
      const setpoint = setpointOf(platform, FIRST);
      const shown = accessory.context.room;
      let release;
      clients[0].setTargetTemperature = jest.fn(() => new Promise((resolve) => { release = resolve; }));
      reports(FIRST, { targetTemp: 190 });

      // A poll lands inside the 300 ms wait.
      await advance(platform.refresh * 1000 - 100);
      setpoint.updateValue.mockClear();
      const write = setpoint._invokeSet(22);
      await advance(100);
      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
      expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      expect(setpoint.updateValue).not.toHaveBeenCalled();
      expect(accessory.context.room).toBe(shown);

      // The next one lands while the request is on its way.
      await tick(platform);
      expect(clients[0].getStatus).toHaveBeenCalledTimes(2);
      expect(clients[0].setTargetTemperature).toHaveBeenCalledTimes(1);
      expect(setpoint.updateValue).not.toHaveBeenCalled();
      expect(accessory.context.room).toBe(shown);

      release();
      await write;
      await advance(REFRESH_AFTER_WRITE_MS);
      expect(setpoint.updateValue).toHaveBeenLastCalledWith(19);
    });

    test('a slow change in one room holds the read until it has finished', async () => {
      const platform = await launched();
      addSecondRoom(platform);
      let release;
      clients[0].setRoomOff = jest.fn((roomId) => (roomId === SECOND
        ? new Promise((resolve) => { release = resolve; })
        : Promise.resolve()));

      await modeOf(platform, FIRST)._invokeSet(0);
      const slow = modeOf(platform, SECOND)._invokeSet(0);
      await advance(REFRESH_AFTER_WRITE_MS * 3);
      expect(clients[0].getStatus).not.toHaveBeenCalled();

      release();
      await slow;
      await advance(REFRESH_AFTER_WRITE_MS);
      expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
    });

    test('a room-list change in the same reading does not push a stale room', async () => {
      const platform = await launched();
      const accessory = accessoryFor(platform, FIRST);
      const mode = modeOf(platform, FIRST);
      const shown = accessory.context.room;

      reports(FIRST);
      reports(SECOND);                      // added in the Warmup app
      const release = holdNextRead();
      await tick(platform);
      await mode._invokeSet(0);
      mode.updateValue.mockClear();
      release();
      await flush();

      expect(accessoryFor(platform, SECOND)).toBeDefined();
      expect(mode.updateValue).not.toHaveBeenCalled();
      expect(accessory.context.room).toBe(shown);
    });

    // Warmup goes on reporting the old state for a moment after it accepts a
    // change, and an old target temperature for longer.
    describe('a reading just after a change', () => {
      test.each([
        { outcome: 'accepted', off: async () => {} },
        { outcome: 'rejected', off: async () => { throw new Error('Warmup network error: timeout'); } }
      ])('a poll requested 0.2 s after Off was $outcome changes nothing', async ({ outcome, off }) => {
        const platform = await launched();
        const accessory = accessoryFor(platform, FIRST);
        const mode = modeOf(platform, FIRST);
        const shown = accessory.context.room;
        clients[0].setRoomOff.mockImplementation(off);
        reports(FIRST);                       // still the old state, as a new object

        await advance(platform.refresh * 1000 - 200);
        await expect(mode._invokeSet(0).then(() => 'accepted', () => 'rejected')).resolves.toBe(outcome);
        mode.updateValue.mockClear();
        jest.setSystemTime(Date.now() + 60 * 60 * 1000);   // the wall clock is no guide
        await advance(200);

        expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
        expect(mode.updateValue).not.toHaveBeenCalled();
        expect(accessory.context.room).toBe(shown);
      });

      test.each([
        { since: STALE_AFTER_WRITE_MS - 1, result: 'is ignored', pushes: 0 },
        { since: STALE_AFTER_WRITE_MS, result: 'is shown', pushes: 1 }
      ])('a poll requested $since ms after a change $result', async ({ since, pushes }) => {
        const platform = await launched();
        const mode = modeOf(platform, FIRST);

        await advance(platform.refresh * 1000 - since);
        await mode._invokeSet(0);
        mode.updateValue.mockClear();
        await advance(since);

        expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
        expect(mode.updateValue).toHaveBeenCalledTimes(pushes);
      });

      test('after Auto on a held room, a second read-back brings the new temperature', async () => {
        const platform = await launched();
        const accessory = accessoryFor(platform, FIRST);
        const setpoint = setpointOf(platform, FIRST);
        accessory.context.room = room(FIRST, 'Held', { runMode: 'fixed', targetTemp: 230 });

        // Warmup has the new mode at once, but still the held temperature.
        reports(FIRST, { runMode: 'schedule', targetTemp: 230 });
        await modeOf(platform, FIRST)._invokeSet(3);
        await advance(REFRESH_AFTER_WRITE_MS);
        expect(setpoint.updateValue).toHaveBeenLastCalledWith(23);

        reports(FIRST, { runMode: 'schedule', targetTemp: 190 });
        await advance(SECOND_REFRESH_AFTER_WRITE_MS - REFRESH_AFTER_WRITE_MS);

        expect(clients[0].getStatus).toHaveBeenCalledTimes(2);   // no interval tick among them
        expect(setpoint.updateValue).toHaveBeenLastCalledWith(19);
        expect(accessory.context.room.targetTemp).toBe(190);
      });

      test('changes to two rooms close together cost one read at each delay', async () => {
        const platform = await launched();
        addSecondRoom(platform);

        await modeOf(platform, FIRST)._invokeSet(0);
        await advance(500);
        await modeOf(platform, SECOND)._invokeSet(0);
        await advance(SECOND_REFRESH_AFTER_WRITE_MS + 5000);

        expect(clients[0].getStatus).toHaveBeenCalledTimes(2);
      });

      test('a change between the two read-backs restarts both', async () => {
        const platform = await launched();
        const reads = () => clients[0].getStatus.mock.calls.length;

        await modeOf(platform, FIRST)._invokeSet(0);
        await advance(REFRESH_AFTER_WRITE_MS);
        expect(reads()).toBe(1);
        await advance(3000);
        await modeOf(platform, FIRST)._invokeSet(3);

        await advance(REFRESH_AFTER_WRITE_MS - 1);
        expect(reads()).toBe(1);
        await advance(1);
        expect(reads()).toBe(2);
        // The first change's second read-back would have fallen due in here.
        await advance(SECOND_REFRESH_AFTER_WRITE_MS - REFRESH_AFTER_WRITE_MS - 1);
        expect(reads()).toBe(2);
        await advance(1);
        expect(reads()).toBe(3);
      });

      test.each([
        { when: 'before both read-backs', wait: 0, reads: 0 },
        { when: 'between the two', wait: REFRESH_AFTER_WRITE_MS, reads: 1 }
      ])('shutdown $when leaves no read to come', async ({ wait, reads }) => {
        const platform = await launched();
        await modeOf(platform, FIRST)._invokeSet(0);
        await advance(wait);

        platform.shutdown();
        expect(jest.getTimerCount()).toBe(0);
        await advance(SECOND_REFRESH_AFTER_WRITE_MS * 2);
        expect(clients[0].getStatus).toHaveBeenCalledTimes(reads);
      });

      test('in a reading taken just after a change, another room still updates', async () => {
        const platform = await launched();
        addSecondRoom(platform);
        const first = modeOf(platform, FIRST);
        const second = modeOf(platform, SECOND);

        await advance(platform.refresh * 1000 - 200);
        await first._invokeSet(0);
        first.updateValue.mockClear();
        second.updateValue.mockClear();
        reports(SECOND, { runMode: 'fixed' });
        await advance(200);

        expect(second.updateValue).toHaveBeenCalledWith(1);
        expect(accessoryFor(platform, SECOND).context.room.runMode).toBe('fixed');
        expect(first.updateValue).not.toHaveBeenCalled();
      });
    });

    // A reading requested before a room's change cannot show that the room has
    // gone: a temperature may still be waiting for it.
    describe('a reading older than a change that leaves the room out', () => {
      // A poll that does not list the first room is under way while `change`
      // is made to it.
      async function leftOutDuring(platform, change) {
        addSecondRoom(platform);
        delete clients[0].room[FIRST];
        const release = holdNextRead();
        await tick(platform);
        const written = change();
        release();
        await flush();
        return { written };   // wrapped, so that it is not awaited here
      }

      test.each([
        {
          name: 'a temperature still waiting',
          change: (platform) => setpointOf(platform, FIRST)._invokeSet(21),
          told: -70402            // the reading it is decided on no longer has the room
        },
        { name: 'a mode already accepted', change: (platform) => modeOf(platform, FIRST)._invokeSet(0), told: 'answered' }
      ])('keeps the room for $name, until the next reading', async ({ change, told }) => {
        const platform = await launched();
        const accessory = accessoryFor(platform, FIRST);
        const { written } = await leftOutDuring(platform, () => change(platform)
          .then(() => 'answered', (err) => err.status));

        expect(accessoryFor(platform, FIRST)).toBe(accessory);
        expect(api.calls.unregister).not.toContain(accessory);

        await advance(SLIDER_DEBOUNCE_MS + REFRESH_AFTER_WRITE_MS);
        await expect(written).resolves.toBe(told);
        expect(accessoryFor(platform, FIRST)).toBeUndefined();
        expect(api.calls.unregister).toContain(accessory);
      });

      test('still lets shutdown() reject the waiting temperature, and nothing is sent', async () => {
        const platform = await launched();
        const { written } = await leftOutDuring(platform, () => setpointOf(platform, FIRST)
          ._invokeSet(21)
          .then(() => 'answered', (err) => err.status));

        platform.shutdown();
        await advance(SLIDER_DEBOUNCE_MS * 2);

        await expect(written).resolves.toBe(-70402);
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });
    });

    // A temperature sent after `deviceOff` turns the room back on, so Off wins
    // over one sent with it, whichever of the two HomeKit delivers first.
    describe('Off wins over a temperature', () => {
      const OFF = 0;
      const HEAT = 1;
      const AUTO = 3;
      const ORDERS = ['mode first', 'temperature first'];

      // 3.x behaviour. The permanent-mode versions are under 'permanent hold'.
      beforeEach(() => { holdMode = 'timed'; });

      // The two writes of one request. HAP-NodeJS starts every handler of a
      // request before any of them goes on.
      function sendBoth(platform, order, mode = OFF, temperature = 21) {
        const modeWrite = () => modeOf(platform, FIRST)._invokeSet(mode);
        const temperatureWrite = () => setpointOf(platform, FIRST)._invokeSet(temperature);
        return order === 'mode first'
          ? [modeWrite(), temperatureWrite()]
          : [temperatureWrite(), modeWrite()];
      }

      test.each(ORDERS)('Off with a temperature in one request (%s) sends Off alone', async (order) => {
        const platform = await launched();

        const written = Promise.all(sendBoth(platform, order));
        await flush();
        expect(clients[0].setRoomOff).toHaveBeenCalledTimes(1);   // not held back
        await advance(SLIDER_DEBOUNCE_MS * 2);

        await expect(written).resolves.toEqual([undefined, undefined]);
        expect(clients[0].setRoomOff).toHaveBeenCalledTimes(1);
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
        expect(platform.log.debug).toHaveBeenCalledWith(
          expect.stringContaining('Dropped TargetTemperature'), expect.any(String), 21
        );
      });

      test.each(ORDERS)('a rejected Off (%s) rejects both callers and sends no temperature', async (order) => {
        const platform = await launched();
        clients[0].setRoomOff = jest.fn(async () => { throw new Error('Warmup network error: timeout'); });

        const outcomes = Promise.allSettled(sendBoth(platform, order));
        await advance(SLIDER_DEBOUNCE_MS * 2);

        const rejected = { status: 'rejected', reason: { status: -70408 } };
        expect(await outcomes).toMatchObject([rejected, rejected]);
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });

      test.each(ORDERS)('after Off with a temperature (%s) the room is read back', async (order) => {
        const platform = await launched();
        const mode = modeOf(platform, FIRST);
        reports(FIRST, { runMode: 'off' });
        mode.updateValue.mockClear();

        const written = Promise.all(sendBoth(platform, order));
        await advance(SLIDER_DEBOUNCE_MS + REFRESH_AFTER_WRITE_MS);
        await written;

        expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
        expect(mode.updateValue).toHaveBeenLastCalledWith(0);
        expect(accessoryFor(platform, FIRST).context.room.runMode).toBe('off');
      });

      test('a temperature that arrives just after Off is dropped and leaves nothing waiting', async () => {
        const platform = await launched();
        const setpoint = setpointOf(platform, FIRST);
        await modeOf(platform, FIRST)._invokeSet(OFF);
        await advance(SLIDER_DEBOUNCE_MS - 1);

        const timers = jest.getTimerCount();
        let answered = false;
        const late = setpoint._invokeSet(21).then((result) => { answered = true; return result; });
        await flush();
        expect(answered).toBe(true);                  // not after another 300 ms
        // A temperature still waiting would have a timer and stay on record.
        expect(jest.getTimerCount()).toBe(timers);
        expect(platform._unsentTemperatures.size).toBe(0);

        await advance(SLIDER_DEBOUNCE_MS * 2);
        await expect(late).resolves.toBeUndefined();
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });

      test('a second Off starts the 300 ms again', async () => {
        const platform = await launched();
        await modeOf(platform, FIRST)._invokeSet(OFF);
        await advance(SLIDER_DEBOUNCE_MS - 100);
        await modeOf(platform, FIRST)._invokeSet(OFF);
        await advance(SLIDER_DEBOUNCE_MS - 100);   // past the first window only
        setpointOf(platform, FIRST)._invokeSet(21);
        await advance(SLIDER_DEBOUNCE_MS * 2);
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });

      test('every caller of a dropped temperature waits for the result of Off', async () => {
        const platform = await launched();
        let release;
        clients[0].setRoomOff = jest.fn(() => new Promise((resolve) => { release = resolve; }));
        const setpoint = setpointOf(platform, FIRST);
        let answered = 0;
        const send = (value) => setpoint._invokeSet(value).then(() => { answered++; });

        const callers = [send(20), send(21)];          // waiting when Off arrives
        const off = modeOf(platform, FIRST)._invokeSet(OFF);
        callers.push(send(22));                        // arrives after it
        await advance(SLIDER_DEBOUNCE_MS * 2);
        expect(answered).toBe(0);

        release();
        await Promise.all([off, ...callers]);
        await advance(SLIDER_DEBOUNCE_MS * 2);
        expect(answered).toBe(3);
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });

      test.each([
        { name: 'Heat', mode: HEAT, order: 'mode first' },
        { name: 'Heat', mode: HEAT, order: 'temperature first' },
        { name: 'Auto', mode: AUTO, order: 'mode first' },
        { name: 'Auto', mode: AUTO, order: 'temperature first' }
      ])('Off, then $name with 22° at once ($order): the 22° is sent', async ({ mode, order }) => {
        const platform = await launched();
        await modeOf(platform, FIRST)._invokeSet(OFF);
        await advance(100);

        const written = Promise.all(sendBoth(platform, order, mode, 22));
        await advance(SLIDER_DEBOUNCE_MS * 2);
        await written;

        expect(clients[0].setRoomAuto).toHaveBeenCalledTimes(1);
        expect(clients[0].setTargetTemperature).toHaveBeenCalledTimes(1);
        expect(clients[0].setTargetTemperature).toHaveBeenCalledWith(FIRST, 22);
      });

      test('a Heat that has nothing of its own to send still lets the temperature through', async () => {
        const platform = await launched();
        const accessory = accessoryFor(platform, FIRST);
        accessory.context.room = room(FIRST, 'Held', { runMode: 'override' });
        await modeOf(platform, FIRST)._invokeSet(OFF);

        const written = Promise.all(sendBoth(platform, 'temperature first', HEAT, 22));
        await advance(SLIDER_DEBOUNCE_MS * 2);
        await written;

        expect(clients[0].setTargetTemperature).toHaveBeenCalledWith(FIRST, 22);
      });

      test.each(ORDERS)('Off in one room drops nothing in another (%s)', async (order) => {
        const platform = await launched();
        addSecondRoom(platform);
        const off = () => modeOf(platform, FIRST)._invokeSet(OFF);
        const temperature = () => setpointOf(platform, SECOND)._invokeSet(21);

        const written = Promise.all(order === 'mode first' ? [off(), temperature()] : [temperature(), off()]);
        await advance(SLIDER_DEBOUNCE_MS * 2);
        await written;

        expect(clients[0].setRoomOff).toHaveBeenCalledWith(FIRST);
        expect(clients[0].setTargetTemperature).toHaveBeenCalledWith(SECOND, 21);
      });

      // Off, and 100 ms later a temperature, a Heat or Auto that saves it, and
      // one more action, all before anything that waits can go on.
      describe.each([
        { name: 'Heat', mode: HEAT },
        { name: 'Auto', mode: AUTO }
      ])('a temperature saved by $name, then in the same tick', ({ mode }) => {
        const TIMED_OUT = { status: 'rejected', reason: { status: -70408 } };
        const ACCEPTED = { status: 'fulfilled', value: undefined };

        async function offThenSaved(last) {
          const platform = await launched();
          await modeOf(platform, FIRST)._invokeSet(OFF);
          await advance(100);
          const sent = [];
          clients[0].setRoomAuto.mockImplementation(async () => { sent.push('resume'); });
          clients[0].setTargetTemperature.mockImplementation(async (roomId, value) => { sent.push(value); });
          clients[0].setRoomOff.mockImplementation(async () => { sent.push('off'); });

          const outcomes = Promise.allSettled([
            setpointOf(platform, FIRST)._invokeSet(22),
            modeOf(platform, FIRST)._invokeSet(mode),
            last(platform, sent)
          ]);
          const timers = jest.getTimerCount();
          await advance(SLIDER_DEBOUNCE_MS * 2);
          return { sent, timers, outcomes: await outcomes };
        }

        test('an accepted Off drops it', async () => {
          const { sent, outcomes } = await offThenSaved((platform) => modeOf(platform, FIRST)._invokeSet(OFF));

          expect(sent).toEqual(['resume', 'off']);
          expect(outcomes).toEqual([ACCEPTED, ACCEPTED, ACCEPTED]);
        });

        test('a rejected Off drops it and rejects its caller', async () => {
          const { sent, outcomes } = await offThenSaved((platform, log) => {
            clients[0].setRoomOff.mockImplementation(async () => {
              log.push('off');
              throw new Error('Warmup network error: timeout');
            });
            return modeOf(platform, FIRST)._invokeSet(OFF);
          });

          expect(sent).toEqual(['resume', 'off']);
          expect(outcomes).toMatchObject([TIMED_OUT, ACCEPTED, TIMED_OUT]);
        });

        test('shutdown() rejects it, sends nothing for it and leaves no timer', async () => {
          const { sent, timers, outcomes } = await offThenSaved((platform) => platform.shutdown());

          expect(sent).toEqual(['resume']);
          expect(outcomes).toMatchObject([
            { status: 'rejected', reason: { status: -70402 } }, ACCEPTED, ACCEPTED
          ]);
          expect(timers).toBe(0);
          expect(jest.getTimerCount()).toBe(0);
        });

        test('a newer temperature replaces it, and both callers share the result', async () => {
          const { sent, outcomes } = await offThenSaved((platform) => setpointOf(platform, FIRST)._invokeSet(23));

          expect(sent).toEqual(['resume', 23]);
          expect(outcomes).toEqual([ACCEPTED, ACCEPTED, ACCEPTED]);
        });
      });

      test.each(ORDERS)('a second Off sent with a temperature (%s) answers it, not the first', async (order) => {
        const platform = await launched();
        await modeOf(platform, FIRST)._invokeSet(OFF);
        await advance(100);
        clients[0].setRoomOff.mockImplementation(async () => { throw new Error('Warmup network error: timeout'); });

        const outcomes = Promise.allSettled(sendBoth(platform, order));
        await advance(SLIDER_DEBOUNCE_MS * 2);

        const rejected = { status: 'rejected', reason: { status: -70408 } };
        expect(await outcomes).toMatchObject([rejected, rejected]);
        expect(clients[0].setRoomOff).toHaveBeenCalledTimes(2);
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });

      test('shutdown leaves no timer from Off behind', async () => {
        const platform = await launched();
        await modeOf(platform, FIRST)._invokeSet(OFF);
        platform.shutdown();
        expect(jest.getTimerCount()).toBe(0);
      });

      // A temperature whose 300 ms wait has ended may still be waiting for its
      // turn, behind another change to the room.
      describe('queued behind another change', () => {
        // Holds an Auto open, so that later writes to the room wait their turn.
        function holdAuto(platform) {
          let release;
          clients[0].setRoomAuto.mockImplementationOnce(
            () => new Promise((resolve) => { release = resolve; })
          );
          const done = modeOf(platform, FIRST)._invokeSet(AUTO);
          return { done, release: () => release() };
        }

        const send = (platform, value) => setpointOf(platform, FIRST)._invokeSet(value);
        const unsettled = (platform) => platform._roomWrites
          .get(accessoryFor(platform, FIRST).UUID).pending;

        test('Off drops every one, and their callers wait for the result of Off', async () => {
          const platform = await launched();
          let releaseOff;
          clients[0].setRoomOff = jest.fn(() => new Promise((resolve) => { releaseOff = resolve; }));
          const auto = holdAuto(platform);
          let answered = 0;
          const call = (value) => send(platform, value).then(() => { answered++; });

          const callers = [call(20), call(21)];
          await advance(SLIDER_DEBOUNCE_MS);          // queued
          callers.push(call(22));
          await advance(SLIDER_DEBOUNCE_MS);          // queued behind it
          const off = modeOf(platform, FIRST)._invokeSet(OFF);
          auto.release();
          await flush();
          expect(clients[0].setRoomOff).toHaveBeenCalledTimes(1);   // Off is not stuck
          expect(answered).toBe(0);

          releaseOff();
          await Promise.all([auto.done, off, ...callers]);
          await advance(REFRESH_AFTER_WRITE_MS);
          expect(answered).toBe(3);
          expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
          expect(unsettled(platform)).toBe(0);
          expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
        });

        test('a rejected Off rejects its callers too, and it is not sent', async () => {
          const platform = await launched();
          clients[0].setRoomOff = jest.fn(async () => { throw new Error('Warmup network error: timeout'); });
          const auto = holdAuto(platform);
          const temperature = send(platform, 21);
          await advance(SLIDER_DEBOUNCE_MS);

          const outcomes = Promise.allSettled([modeOf(platform, FIRST)._invokeSet(OFF), temperature]);
          auto.release();
          await advance(SLIDER_DEBOUNCE_MS * 2);

          const rejected = { status: 'rejected', reason: { status: -70408 } };
          expect(await outcomes).toMatchObject([rejected, rejected]);
          expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
          expect(unsettled(platform)).toBe(0);
        });

        test.each([
          { name: 'Heat', mode: HEAT },
          { name: 'Auto', mode: AUTO }
        ])('$name chosen after Off does not bring it back', async ({ mode }) => {
          const platform = await launched();
          const auto = holdAuto(platform);
          const dropped = send(platform, 21);
          await advance(SLIDER_DEBOUNCE_MS);

          const written = Promise.all([
            auto.done,
            dropped,
            modeOf(platform, FIRST)._invokeSet(OFF),
            modeOf(platform, FIRST)._invokeSet(mode),
            send(platform, 22)
          ]);
          auto.release();
          await advance(SLIDER_DEBOUNCE_MS * 2);
          await written;

          expect(clients[0].setTargetTemperature.mock.calls).toEqual([[FIRST, 22]]);
        });

        test('Off in another room leaves it in the queue', async () => {
          const platform = await launched();
          addSecondRoom(platform);
          const auto = holdAuto(platform);
          const temperature = send(platform, 21);
          await advance(SLIDER_DEBOUNCE_MS);

          await modeOf(platform, SECOND)._invokeSet(OFF);
          auto.release();
          await Promise.all([auto.done, temperature]);

          expect(clients[0].setTargetTemperature).toHaveBeenCalledWith(FIRST, 21);
        });

        test('shutdown() rejects it, and it is not sent when its turn comes', async () => {
          const platform = await launched();
          const auto = holdAuto(platform);
          const outcome = send(platform, 21).then(() => 'answered', (err) => err.status);
          await advance(SLIDER_DEBOUNCE_MS);

          platform.shutdown();
          auto.release();
          await auto.done;
          await flush();

          await expect(outcome).resolves.toBe(-70402);
          expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
          expect(unsettled(platform)).toBe(0);
          expect(jest.getTimerCount()).toBe(0);
        });
      });
    });

    // `holdMode: "permanent"`, the default: a temperature stays until Auto, Off
    // or another temperature. Every platform here is launched without a
    // `holdMode` unless a test names one.
    describe('permanent hold', () => {
      const OFF = 0;
      const HEAT = 1;
      const AUTO = 3;
      const ORDERS = ['mode first', 'temperature first'];
      const ACCEPTED = { status: 'fulfilled', value: undefined };
      const TIMED_OUT = { status: 'rejected', reason: { status: -70408 } };
      const timeout = async () => { throw new Error('Warmup network error: timeout'); };

      // Every change sent to Warmup from now on, in order.
      function recordWrites(client = clients[0]) {
        const sent = [];
        const note = (what, roomId) => sent.push(roomId === FIRST ? what : `${what} in ${roomId}`);
        client.setRoomOff.mockImplementation(async (roomId) => { note('off', roomId); });
        client.setRoomAuto.mockImplementation(async (roomId) => { note('schedule', roomId); });
        client.setRoomFixed.mockImplementation(async (roomId, value) => { note(`hold ${value}`, roomId); });
        client.setTargetTemperature.mockImplementation(async (roomId, value) => { note(`override ${value}`, roomId); });
        return sent;
      }

      // Warmup reports this for the first room from now on, and a poll shows it.
      async function nowReports(platform, overrides) {
        reports(FIRST, { comfortTemp: 200, ...overrides });
        await tick(platform);
      }

      const choose = (platform, mode, roomId = FIRST) => modeOf(platform, roomId)._invokeSet(mode);
      const set = (platform, value, roomId = FIRST) => setpointOf(platform, roomId)._invokeSet(value);
      // Past a temperature's 300 ms wait.
      const settle = () => advance(SLIDER_DEBOUNCE_MS * 2);

      // The two writes of one request. HAP-NodeJS starts every handler of a
      // request before any of them goes on.
      function both(platform, order, mode, temperature) {
        const modeWrite = () => choose(platform, mode);
        const temperatureWrite = () => set(platform, temperature);
        return order === 'mode first'
          ? [modeWrite(), temperatureWrite()]
          : [temperatureWrite(), modeWrite()];
      }

      // Holds a child-lock change open, so that later changes to the room wait
      // their turn. It is not a mode, so it drops nothing.
      function holdChildLock(platform, roomId = FIRST) {
        let release;
        clients[0].setRoomChildLock.mockImplementationOnce(
          () => new Promise((resolve) => { release = resolve; })
        );
        const done = accessoryFor(platform, roomId)
          .getService(api.hap.Service.LockMechanism)
          .getCharacteristic(api.hap.Characteristic.LockTargetState)
          ._invokeSet(1);
        return { done, release: () => release() };
      }

      async function launchedOn(overrides) {
        const platform = await launched();
        await nowReports(platform, overrides);
        return platform;
      }

      test.each(['schedule', 'override', 'fixed'])(
        'a temperature on a room in %s mode is one hold, and no override',
        async (runMode) => {
          const platform = await launchedOn({ runMode, overrideTemp: 240 });
          const sent = recordWrites();

          const written = set(platform, 22);
          await settle();
          await written;

          expect(sent).toEqual(['hold 22']);
        }
      );

      test.each(
        ORDERS.flatMap((order) => ['schedule', 'override', 'fixed', 'off'].map((runMode) => ({ order, runMode })))
      )('Heat with a temperature ($order, room in $runMode mode) is one write, a hold', async ({ order, runMode }) => {
        const platform = await launchedOn({ runMode });
        const sent = recordWrites();

        const written = Promise.all(both(platform, order, HEAT, 22));
        await flush();
        expect(sent).toEqual(['hold 22']);              // Heat was not held back
        await settle();

        await expect(written).resolves.toEqual([undefined, undefined]);
        expect(sent).toEqual(['hold 22']);
      });

      test.each(ORDERS)('a rejected Heat with a temperature (%s) rejects both callers', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        clients[0].setRoomFixed.mockImplementation(timeout);

        const outcomes = Promise.allSettled(both(platform, order, HEAT, 22));
        await settle();

        expect(await outcomes).toMatchObject([TIMED_OUT, TIMED_OUT]);
        expect(clients[0].setRoomFixed).toHaveBeenCalledTimes(1);
      });

      test.each([
        { state: 'still in its 300 ms wait', wait: 100 },
        { state: 'queued behind a slow change', wait: SLIDER_DEBOUNCE_MS * 2 }
      ])('a temperature $state when Heat arrives goes out with it, as one hold', async ({ wait }) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const blocker = holdChildLock(platform);

        const temperature = set(platform, 22);
        await advance(wait);
        const heat = choose(platform, HEAT);
        await flush();
        blocker.release();
        await settle();

        await expect(Promise.all([blocker.done, temperature, heat])).resolves.toBeDefined();
        expect(sent).toEqual(['hold 22']);
      });

      test.each(ORDERS)('a newer temperature sent with Heat (%s) replaces one still waiting', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();

        const older = set(platform, 19);
        await advance(100);
        const written = Promise.all([older, ...both(platform, order, HEAT, 22)]);
        await settle();

        await expect(written).resolves.toEqual([undefined, undefined, undefined]);
        expect(sent).toEqual(['hold 22']);
      });

      test('a temperature that comes after Heat was handed over is a change of its own', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const blocker = holdChildLock(platform);

        const heat = choose(platform, HEAT);
        await flush();
        const temperature = set(platform, 22);
        await settle();
        blocker.release();
        await Promise.all([blocker.done, heat, temperature]);

        expect(sent).toEqual(['hold 20', 'hold 22']);
      });

      test.each(
        ORDERS.flatMap((order) => ['schedule', 'fixed', 'off'].map((runMode) => ({ order, runMode })))
      )('Auto with a temperature ($order, room in $runMode mode) is the schedule alone', async ({ order, runMode }) => {
        const platform = await launchedOn({ runMode });
        const sent = recordWrites();

        const written = Promise.all(both(platform, order, AUTO, 22));
        await settle();

        await expect(written).resolves.toEqual([undefined, undefined]);
        expect(sent).toEqual(['schedule']);
      });

      test.each(ORDERS)('a rejected Auto (%s) rejects both callers and sends no temperature', async (order) => {
        const platform = await launchedOn({ runMode: 'fixed' });
        clients[0].setRoomAuto.mockImplementation(timeout);

        const outcomes = Promise.allSettled(both(platform, order, AUTO, 22));
        await settle();

        expect(await outcomes).toMatchObject([TIMED_OUT, TIMED_OUT]);
        expect(clients[0].setRoomFixed).not.toHaveBeenCalled();
        expect(clients[0].setTargetTemperature).not.toHaveBeenCalled();
      });

      test('Auto drops a temperature still waiting', async () => {
        const platform = await launchedOn({ runMode: 'fixed' });
        const sent = recordWrites();

        const temperature = set(platform, 22);
        await advance(100);
        const auto = choose(platform, AUTO);
        await settle();

        await expect(Promise.all([temperature, auto])).resolves.toEqual([undefined, undefined]);
        expect(sent).toEqual(['schedule']);
      });

      test.each([
        { after: SLIDER_DEBOUNCE_MS - 1, result: 'is dropped', expected: ['schedule'] },
        { after: 400, result: 'is held', expected: ['schedule', 'hold 22'] }
      ])('a temperature $after ms after Auto $result', async ({ after, expected }) => {
        const platform = await launchedOn({ runMode: 'fixed' });
        const sent = recordWrites();

        await choose(platform, AUTO);
        await advance(after);
        const temperature = set(platform, 22);
        await settle();
        await temperature;

        expect(sent).toEqual(expected);
      });

      test.each(['off', 'holiday', 'anti_frost'])(
        'a temperature alone in a room in %s mode is kept for the next Heat, and nothing is sent',
        async (runMode) => {
          const platform = await launchedOn({ runMode, targetTemp: 0 });
          const sent = recordWrites();
          const setpoint = setpointOf(platform, FIRST);
          clients[0].getStatus.mockClear();
          setpoint.updateValue.mockClear();

          const written = set(platform, 22);
          await settle();
          await expect(written).resolves.toBeUndefined();
          expect(sent).toEqual([]);

          // HomeKit holds the number it wrote until the room is read back.
          await advance(REFRESH_AFTER_WRITE_MS);
          // One reading to decide on, and the read-back.
          expect(clients[0].getStatus).toHaveBeenCalledTimes(2);
          expect(setpoint.updateValue).toHaveBeenLastCalledWith(runMode === 'off' ? 22 : 5);

          await choose(platform, HEAT);
          expect(sent).toEqual(['hold 22']);
        }
      );

      test('the kept temperature is in the saved context, so a restart keeps it', async () => {
        const platform = await launchedOn({ runMode: 'off', targetTemp: 0 });
        const written = set(platform, 22);
        await settle();
        await written;
        const accessory = accessoryFor(platform, FIRST);
        const saved = JSON.parse(JSON.stringify(accessory.context));
        platform.shutdown();

        const again = new PlatformCtor(fakeLog(), { username: 'one@example.com', password: 'p' }, api);
        const cached = new FakePlatformAccessory('Room', accessory.UUID);
        cached.context = saved;
        again.configureAccessory(cached);
        again.discoverDevices();
        await flush();
        cached.context.room = room(FIRST, 'Room', { runMode: 'off', comfortTemp: 200 });
        const sent = recordWrites(clients[1]);

        await choose(again, HEAT);

        expect(sent).toEqual(['hold 22']);
      });

      test.each([
        { outcome: 'accepted', end: (off) => off.resolve(), expected: [] },
        { outcome: 'refused', end: (off) => off.reject(new Error('Warmup HTTP 500')), expected: ['hold 22'] }
      ])('a temperature 400 ms after an Off still on its way, which is then $outcome', async ({ outcome, end, expected }) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const off = {};
        clients[0].setRoomOff.mockImplementationOnce(
          () => new Promise((resolve, reject) => Object.assign(off, { resolve, reject }))
        );

        const turnedOff = choose(platform, OFF).then(() => 'accepted', () => 'refused');
        await advance(400);
        const temperature = set(platform, 22);
        await settle();
        expect(sent).toEqual([]);                       // waits its turn
        end(off);
        await advance(STALE_AFTER_WRITE_MS);            // a refused Off leaves the room to be read

        await expect(turnedOff).resolves.toBe(outcome);
        await expect(temperature).resolves.toBeUndefined();
        expect(sent).toEqual(expected);
      });

      test.each([
        { chosen: 'permanent', expected: ['hold 22'] },
        { chosen: 'timed', expected: ['override 22'] }
      ])('$chosen: a temperature, then Heat 0.5 s later, sends nothing more', async ({ chosen, expected }) => {
        holdMode = chosen;
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();

        const temperature = set(platform, 22);
        await advance(500);
        await Promise.all([temperature, choose(platform, HEAT)]);
        await settle();

        expect(sent).toEqual(expected);
      });

      test.each([
        { chosen: 'permanent', method: 'setRoomFixed' },
        { chosen: 'timed', method: 'setTargetTemperature' }
      ])('$chosen: Heat while the temperature is on its way waits, and sends nothing', async ({ chosen, method }) => {
        holdMode = chosen;
        const platform = await launchedOn({ runMode: 'schedule' });
        let release;
        clients[0][method].mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));

        const temperature = set(platform, 22);
        await settle();
        const heat = choose(platform, HEAT);
        await flush();
        expect(clients[0].setRoomAuto).not.toHaveBeenCalled();
        release();
        await Promise.all([temperature, heat]);
        await settle();

        expect(clients[0].setRoomAuto).not.toHaveBeenCalled();
        expect(clients[0][method]).toHaveBeenCalledTimes(1);
      });

      test.each(ORDERS)('timed: Heat with a temperature (%s) still sends what 3.x sends', async (order) => {
        holdMode = 'timed';
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();

        const written = Promise.all(both(platform, order, HEAT, 22));
        await settle();
        await written;

        expect(sent).toEqual(['schedule', 'override 22']);
      });

      test('a reading that is not stale replaces what the plugin last sent', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const written = set(platform, 22);
        await settle();
        await written;

        await nowReports(platform, { runMode: 'schedule' });   // released in the app
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', 'hold 22']);
      });

      test('a rejected write keeps the temperature asked for, and the next Heat reads the room first', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        clients[0].setRoomFixed.mockImplementationOnce(timeout);

        const outcome = set(platform, 22).then(() => 'accepted', (err) => err.status);
        await settle();
        await expect(outcome).resolves.toBe(-70408);
        clients[0].getStatus.mockClear();

        const heat = choose(platform, HEAT);
        await advance(STALE_AFTER_WRITE_MS);
        await heat;

        expect(clients[0].getStatus).toHaveBeenCalledTimes(1);
        expect(sent).toEqual(['hold 22']);
      });

      test.each([
        { chosen: 'permanent', then: 'hold 20' },
        { chosen: 'timed', then: 'schedule' }
      ])('$chosen: a room on an override, Off, then Heat 0.5 s later sends $then', async ({ chosen, then }) => {
        holdMode = chosen;
        const platform = await launchedOn({ runMode: 'override', overrideTemp: 240 });
        const sent = recordWrites();

        await choose(platform, OFF);
        await advance(500);
        await choose(platform, HEAT);

        expect(sent).toEqual(['off', then]);
      });

      test('Off, then Heat, goes back to the temperature chosen before', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const written = set(platform, 22);
        await settle();
        await written;
        await nowReports(platform, { runMode: 'override', overrideTemp: 240 });

        await choose(platform, OFF);
        await advance(500);
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', 'off', 'hold 22']);
      });

      test('a held room, Auto, then Heat 0.5 s later, is held again', async () => {
        const platform = await launchedOn({ runMode: 'fixed', targetTemp: 210 });
        const sent = recordWrites();
        await choose(platform, AUTO);
        await advance(500);
        await choose(platform, HEAT);
        expect(sent).toEqual(['schedule', 'hold 21']);
      });

      test.each(['schedule', 'off', 'holiday', 'anti_frost'])(
        'Heat with nothing chosen holds the comfort temperature (%s)',
        async (runMode) => {
          const platform = await launchedOn({ runMode });
          const sent = recordWrites();

          await choose(platform, HEAT);

          expect(sent).toEqual(['hold 20']);
          expect(platform.log.warn).not.toHaveBeenCalled();
        }
      );

      test.each([
        { what: 'missing', fields: { comfortTemp: undefined } },
        { what: 'empty', fields: { comfortTemp: null } },
        { what: 'below the range', fields: { comfortTemp: 0 } },
        { what: 'above the range', fields: { comfortTemp: 310 } },
        { what: 'missing, with no thermostat paired', fields: { comfortTemp: null, hasThermostat: false } }
      ])('with the comfort temperature $what, Heat resumes the schedule and says why', async ({ fields }) => {
        const platform = await launchedOn({ runMode: 'off', ...fields });
        const sent = recordWrites();

        await choose(platform, HEAT);

        expect(sent).toEqual(['schedule']);
        expect(platform.log.warn).toHaveBeenCalledWith(
          expect.stringContaining('resuming the schedule'), expect.any(String)
        );
      });

      test('Heat on a running override holds its temperature, even with an older one kept', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const written = set(platform, 22);
        await settle();
        await written;
        await nowReports(platform, { runMode: 'override', overrideTemp: 240 });

        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', 'hold 24']);
      });

      test.each([
        { runMode: 'schedule', overrideTemp: 240 },
        { runMode: 'off', overrideTemp: 240 },
        { runMode: 'override', overrideTemp: 0 },
        { runMode: 'override', overrideTemp: 400 }
      ])('an override temperature of $overrideTemp in $runMode mode is not used', async (fields) => {
        const platform = await launchedOn(fields);
        const sent = recordWrites();

        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 20']);
      });

      test('a kept temperature outside a narrower range is not used', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const written = set(platform, 22);
        await settle();
        await written;
        await nowReports(platform, { runMode: 'off', maxTemp: 210 });

        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', 'hold 20']);
      });

      test('the minimum, sent alone to an Off room, is neither sent nor kept', async () => {
        const platform = await launchedOn({ runMode: 'off', targetTemp: 0 });
        const sent = recordWrites();

        const written = set(platform, 5);
        await settle();
        await written;
        expect(sent).toEqual([]);
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 20']);
      });

      test('the minimum sent alone does not replace an earlier choice', async () => {
        const platform = await launchedOn({ runMode: 'off', targetTemp: 0 });
        const sent = recordWrites();

        const chosen = set(platform, 22);
        await settle();
        const echoed = set(platform, 5);
        await settle();
        await Promise.all([chosen, echoed]);
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22']);
      });

      test.each(ORDERS)('the minimum with Heat in an Off room (%s) counts as Heat alone', async (order) => {
        const platform = await launchedOn({ runMode: 'off', targetTemp: 0 });
        const sent = recordWrites();

        const written = Promise.all(both(platform, order, HEAT, 5));
        await settle();

        await expect(written).resolves.toEqual([undefined, undefined]);
        expect(sent).toEqual(['hold 20']);
      });

      test('in a room that is not Off, the minimum is a choice like any other', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();

        const written = set(platform, 5);
        await settle();
        await written;

        expect(sent).toEqual(['hold 5']);
      });

      // Permanent twins of tests that now run in `timed` mode, or that only
      // say the override method was not called.
      test('a slider drag sends one hold, of the latest value, and answers every caller', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();

        const first = set(platform, 20);
        await advance(100);
        const second = set(platform, 21.5);
        await settle();

        await expect(Promise.all([first, second])).resolves.toEqual([undefined, undefined]);
        expect(sent).toEqual(['hold 21.5']);
      });

      test('holds for one room are serialized, so the last one wins', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const landed = [];
        let call = 0;
        clients[0].setRoomFixed.mockImplementation((roomId, value) => {
          const delay = call++ === 0 ? 400 : 0;
          return new Promise((resolve) => setTimeout(() => { landed.push(value); resolve(); }, delay));
        });

        const first = set(platform, 20);
        await advance(320);
        const second = set(platform, 22);
        await advance(1000);
        await Promise.all([first, second]);

        expect(landed).toEqual([20, 22]);
      });

      test('a reading that arrives while a hold is waiting or being sent is ignored', async () => {
        const platform = await launched();
        const accessory = accessoryFor(platform, FIRST);
        const setpoint = setpointOf(platform, FIRST);
        const shown = accessory.context.room;
        let release;
        clients[0].setRoomFixed.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
        reports(FIRST, { targetTemp: 190 });

        await advance(platform.refresh * 1000 - 100);
        setpoint.updateValue.mockClear();
        const write = set(platform, 22);
        await advance(100);                             // a poll, inside the wait
        expect(accessory.context.room).toBe(shown);
        await tick(platform);                           // and one during the request
        expect(clients[0].setRoomFixed).toHaveBeenCalledTimes(1);
        expect(setpoint.updateValue).not.toHaveBeenCalled();
        expect(accessory.context.room).toBe(shown);

        release();
        await write;
        await advance(REFRESH_AFTER_WRITE_MS);
        expect(setpoint.updateValue).toHaveBeenLastCalledWith(19);
      });

      test('shutdown() rejects a temperature still in its wait, and nothing is sent', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const outcome = set(platform, 21).then(() => 'answered', (err) => err.status);
        await advance(100);

        platform.shutdown();
        await settle();

        await expect(outcome).resolves.toBe(-70402);
        expect(sent).toEqual([]);
      });

      test('timed: a Heat that sends nothing still lets a temperature just after Off through', async () => {
        holdMode = 'timed';
        const platform = await launchedOn({ runMode: 'override' });
        const sent = recordWrites();
        clients[0].setRoomOff.mockImplementation(timeout);

        const off = choose(platform, OFF).catch((err) => err.status);
        await flush();                                  // refused, so still on its override
        const written = Promise.all(both(platform, 'temperature first', HEAT, 22));
        await settle();
        await advance(STALE_AFTER_WRITE_MS);            // the refused Off leaves the room to be read

        await expect(off).resolves.toBe(-70408);
        await written;
        expect(sent).toEqual(['override 22']);
      });

      test('Auto drops a temperature queued behind a slow change', async () => {
        const platform = await launchedOn({ runMode: 'fixed' });
        const sent = recordWrites();
        const blocker = holdChildLock(platform);

        const temperature = set(platform, 21);
        await settle();
        const auto = choose(platform, AUTO);
        await flush();
        blocker.release();
        await settle();

        await expect(Promise.all([blocker.done, temperature, auto])).resolves.toBeDefined();
        expect(sent).toEqual(['schedule']);
      });

      test('shutdown() while Heat with 21° is queued: that hold is sent, and no other temperature', async () => {
        const platform = await launched();
        addSecondRoom(platform);
        await nowReports(platform, { runMode: 'schedule' });
        const sent = recordWrites();
        const first = holdChildLock(platform);
        const second = holdChildLock(platform, SECOND);

        const withHeat = Promise.all(both(platform, 'mode first', HEAT, 21));
        const alone = set(platform, 23, SECOND).then(() => 'sent', (err) => err.status);
        await settle();
        platform.shutdown();
        first.release();
        second.release();

        await expect(withHeat).resolves.toEqual([undefined, undefined]);
        await expect(alone).resolves.toBe(-70402);
        await flush();
        expect(sent).toEqual(['hold 21']);
        expect(jest.getTimerCount()).toBe(0);
      });

      test.each(ORDERS)(
        'shutdown() in the same tick as Heat with a temperature (%s) sends that one, not an older one',
        async (order) => {
          const platform = await launchedOn({ runMode: 'schedule' });
          const sent = recordWrites();
          const blocker = holdChildLock(platform);
          const older = set(platform, 19);
          await advance(100);

          const written = Promise.all([older, ...both(platform, order, HEAT, 21)]);
          platform.shutdown();
          await flush();
          blocker.release();

          await expect(written).resolves.toEqual([undefined, undefined, undefined]);
          await flush();
          expect(sent).toEqual(['hold 21']);
        }
      );

      test('Off, Auto and Heat already queued are still sent after shutdown()', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const blocker = holdChildLock(platform);

        const written = Promise.all([choose(platform, OFF), choose(platform, AUTO), choose(platform, HEAT)]);
        await flush();
        platform.shutdown();
        blocker.release();
        await written;

        expect(sent).toEqual(['off', 'schedule', 'hold 20']);
      });

      test('a reading with the old target just after a hold does not replace the kept temperature', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const written = set(platform, 22);
        await settle();
        await written;

        reports(FIRST, { runMode: 'fixed', targetTemp: 190, comfortTemp: 200 });
        await advance(REFRESH_AFTER_WRITE_MS);          // the first read-back
        await choose(platform, OFF);
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', 'off', 'hold 22']);
      });

      test('a hold made in the Warmup app replaces it at a later reading', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const written = set(platform, 22);
        await settle();
        await written;

        await nowReports(platform, { runMode: 'fixed', targetTemp: 230 });
        await choose(platform, OFF);
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', 'off', 'hold 23']);
      });

      test.each([
        { since: SECOND_REFRESH_AFTER_WRITE_MS - 1, result: 'is not kept', holds: 22 },
        { since: SECOND_REFRESH_AFTER_WRITE_MS, result: 'is kept', holds: 23 }
      ])('a hold read $since ms after a write $result', async ({ since, holds }) => {
        const platform = await launchedOn({ runMode: 'schedule', comfortTemp: 220 });
        const sent = recordWrites();

        await advance(platform.refresh * 1000 - since);
        await choose(platform, HEAT);                   // holds 22°, and keeps it
        reports(FIRST, { runMode: 'fixed', targetTemp: 230, comfortTemp: 220 });
        await advance(since);                           // the interval poll
        await nowReports(platform, { runMode: 'schedule', comfortTemp: 220 });
        await choose(platform, HEAT);

        expect(sent).toEqual(['hold 22', `hold ${holds}`]);
      });

      test('a hold already in place at startup counts as chosen', async () => {
        MockWarmup4IE.mockImplementationOnce(function (options, callback) {
          const rooms = [room(FIRST, 'Held', { runMode: 'fixed', targetTemp: 230, comfortTemp: 200 })];
          this.room = [];
          this.getStatus = jest.fn(async () => rooms);
          ['setRoomOff', 'setRoomAuto', 'setRoomFixed', 'setTargetTemperature']
            .forEach((method) => { this[method] = jest.fn(async () => {}); });
          clients.push(this);
          queueMicrotask(() => callback(null, rooms));
        });
        const platform = await launched();
        const sent = recordWrites();

        await choose(platform, OFF);
        await choose(platform, HEAT);

        expect(sent).toEqual(['off', 'hold 23']);
      });

      test('a held room shows no time remaining', async () => {
        const platform = await launched();
        const remaining = thermostat(platform, FIRST, 'RemainingDuration');
        remaining.updateValue.mockClear();

        await nowReports(platform, { runMode: 'fixed', overrideDur: 0 });

        expect(remaining.updateValue).toHaveBeenLastCalledWith(0);
      });

      test.each([
        { value: undefined, mode: 'permanent', warnings: 0 },
        { value: null, mode: 'permanent', warnings: 0 },
        { value: '', mode: 'permanent', warnings: 0 },
        { value: '  ', mode: 'permanent', warnings: 0 },
        { value: 'permanent', mode: 'permanent', warnings: 0 },
        { value: ' PERMANENT ', mode: 'permanent', warnings: 0 },
        { value: 'timed', mode: 'timed', warnings: 0 },
        { value: ' Timed ', mode: 'timed', warnings: 0 },
        { value: 'permanant', mode: 'permanent', warnings: 1 },
        { value: true, mode: 'permanent', warnings: 1 },
        { value: 0, mode: 'permanent', warnings: 1 },
        { value: ['timed'], mode: 'permanent', warnings: 1 }
      ])('holdMode $value is read as $mode, and said once', async ({ value, mode, warnings }) => {
        holdMode = value;
        const platform = await launched();
        const { log } = platform;
        await nowReports(platform, { runMode: 'schedule' });
        const sent = recordWrites();

        const written = set(platform, 22);
        await settle();
        await written;
        await tick(platform);

        expect(sent).toEqual([mode === 'timed' ? 'override 22' : 'hold 22']);
        const said = (level) => log[level].mock.calls
          .map((args) => args.join(' '))
          .filter((line) => line.includes('holdMode'));
        expect(said('warn')).toHaveLength(warnings);
        expect(said('warn').filter((line) => /"permanent".*"timed"/.test(line))).toHaveLength(warnings);
        expect(said('info')).toHaveLength(1);
        expect(said('info')[0]).toContain(`holdMode "${mode}"`);
      });

      // Off wins, as in the timed group, but with a hold as what is not sent.
      test.each(ORDERS)('Off with a temperature (%s) sends Off alone and keeps nothing', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();

        const written = Promise.all(both(platform, order, OFF, 21));
        await flush();
        expect(sent).toEqual(['off']);                  // not held back
        await settle();
        await expect(written).resolves.toEqual([undefined, undefined]);
        expect(sent).toEqual(['off']);

        await choose(platform, HEAT);
        expect(sent).toEqual(['off', 'hold 20']);
      });

      test.each(ORDERS)('a rejected Off (%s) rejects both callers and holds nothing', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        clients[0].setRoomOff.mockImplementation(timeout);

        const outcomes = Promise.allSettled(both(platform, order, OFF, 21));
        await settle();

        expect(await outcomes).toMatchObject([TIMED_OUT, TIMED_OUT]);
        expect(clients[0].setRoomFixed).not.toHaveBeenCalled();
      });

      test.each([
        { mode: 'Off', value: OFF },
        { mode: 'Auto', value: AUTO }
      ])('a temperature just after $mode is answered at once and leaves nothing waiting', async ({ value }) => {
        const platform = await launchedOn({ runMode: 'fixed' });
        const sent = recordWrites();
        await choose(platform, value);
        await advance(SLIDER_DEBOUNCE_MS - 1);

        const timers = jest.getTimerCount();
        let answered = false;
        const late = set(platform, 21).then(() => { answered = true; });
        await flush();
        expect(answered).toBe(true);
        expect(jest.getTimerCount()).toBe(timers);
        expect(platform._unsentTemperatures.size).toBe(0);

        await settle();
        await late;
        expect(sent).toHaveLength(1);
      });

      test('every caller of a temperature dropped by Off waits for the result of Off', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        let release;
        clients[0].setRoomOff.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
        let answered = 0;
        const send = (value) => set(platform, value).then(() => { answered++; });

        const callers = [send(20), send(21)];          // waiting when Off arrives
        const off = choose(platform, OFF);
        callers.push(send(22));                        // arrives after it
        await settle();
        expect(answered).toBe(0);
        release();
        await Promise.all([off, ...callers]);
        await settle();

        expect(answered).toBe(3);
        expect(clients[0].setRoomFixed).not.toHaveBeenCalled();
      });

      test.each(ORDERS)('Off, then Heat with 22° at once (%s): held at 22°', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        await choose(platform, OFF);
        await advance(100);

        const written = Promise.all(both(platform, order, HEAT, 22));
        await settle();
        await written;

        expect(sent).toEqual(['off', 'hold 22']);
      });

      test.each(ORDERS)('Off, then Auto with 22° at once (%s): the schedule alone', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        await choose(platform, OFF);
        await advance(100);

        const written = Promise.all(both(platform, order, AUTO, 22));
        await settle();
        await written;

        expect(sent).toEqual(['off', 'schedule']);
      });

      test.each(ORDERS)('Off in one room drops nothing in another (%s)', async (order) => {
        const platform = await launched();
        addSecondRoom(platform);
        const sent = recordWrites();
        const off = () => choose(platform, OFF);
        const temperature = () => set(platform, 21, SECOND);

        const written = Promise.all(order === 'mode first' ? [off(), temperature()] : [temperature(), off()]);
        await settle();
        await written;

        expect(sent).toEqual(['off', `hold 21 in ${SECOND}`]);
      });

      test.each(ORDERS)('a second Off sent with a temperature (%s) answers it, not the first', async (order) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        await choose(platform, OFF);
        await advance(100);
        clients[0].setRoomOff.mockImplementation(timeout);

        const outcomes = Promise.allSettled(both(platform, order, OFF, 21));
        await settle();

        expect(await outcomes).toMatchObject([TIMED_OUT, TIMED_OUT]);
        expect(clients[0].setRoomOff).toHaveBeenCalledTimes(2);
        expect(clients[0].setRoomFixed).not.toHaveBeenCalled();
      });

      test('Off drops every queued temperature, and they wait for its result', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        let releaseOff;
        clients[0].setRoomOff.mockImplementation(() => new Promise((resolve) => { releaseOff = resolve; }));
        const blocker = holdChildLock(platform);
        let answered = 0;
        const send = (value) => set(platform, value).then(() => { answered++; });

        const callers = [send(20), send(21)];
        await advance(SLIDER_DEBOUNCE_MS);             // queued
        callers.push(send(22));
        await advance(SLIDER_DEBOUNCE_MS);             // queued behind it
        const off = choose(platform, OFF);
        blocker.release();
        await flush();
        expect(clients[0].setRoomOff).toHaveBeenCalledTimes(1);   // Off is not stuck
        expect(answered).toBe(0);
        releaseOff();
        await Promise.all([blocker.done, off, ...callers]);
        await advance(REFRESH_AFTER_WRITE_MS);

        expect(answered).toBe(3);
        expect(sent).toEqual([]);
      });

      test('a rejected Off rejects a queued temperature too', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        clients[0].setRoomOff.mockImplementation(timeout);
        const blocker = holdChildLock(platform);
        const temperature = set(platform, 21);
        await advance(SLIDER_DEBOUNCE_MS);

        const outcomes = Promise.allSettled([choose(platform, OFF), temperature]);
        blocker.release();
        await settle();

        expect(await outcomes).toMatchObject([TIMED_OUT, TIMED_OUT]);
        expect(clients[0].setRoomFixed).not.toHaveBeenCalled();
      });

      test.each([
        { name: 'Heat', mode: HEAT, then: 'hold 22' },
        { name: 'Auto', mode: AUTO, then: 'schedule' }
      ])('$name chosen after Off does not bring a queued temperature back', async ({ mode, then }) => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const blocker = holdChildLock(platform);
        const dropped = set(platform, 21);
        await advance(SLIDER_DEBOUNCE_MS);

        const written = Promise.all([
          blocker.done, dropped, choose(platform, OFF), choose(platform, mode), set(platform, 22)
        ]);
        await flush();
        blocker.release();
        await settle();
        await written;

        expect(sent).toEqual(['off', then]);
      });

      test('Off in another room leaves a queued temperature in the queue', async () => {
        const platform = await launched();
        addSecondRoom(platform);
        const sent = recordWrites();
        const blocker = holdChildLock(platform);
        const temperature = set(platform, 21);
        await advance(SLIDER_DEBOUNCE_MS);

        await choose(platform, OFF, SECOND);
        blocker.release();
        await Promise.all([blocker.done, temperature]);

        expect(sent).toEqual([`off in ${SECOND}`, 'hold 21']);
      });

      test('shutdown() rejects a queued temperature, and it is not sent when its turn comes', async () => {
        const platform = await launchedOn({ runMode: 'schedule' });
        const sent = recordWrites();
        const blocker = holdChildLock(platform);
        const outcome = set(platform, 21).then(() => 'answered', (err) => err.status);
        await advance(SLIDER_DEBOUNCE_MS);

        platform.shutdown();
        blocker.release();
        await blocker.done;
        await flush();

        await expect(outcome).resolves.toBe(-70402);
        expect(sent).toEqual([]);
        expect(jest.getTimerCount()).toBe(0);
      });

      test('shutdown() leaves no timer from Auto behind', async () => {
        const platform = await launched();
        await choose(platform, AUTO);
        platform.shutdown();
        expect(jest.getTimerCount()).toBe(0);
      });

      // As 'a temperature saved by …' in the timed group: Off, and 100 ms later
      // a temperature, a Heat or Auto, and one more action, all before anything
      // that waits can go on. Here Heat takes the temperature and Auto drops it.
      describe.each([
        { name: 'Heat', mode: HEAT, saved: ['hold 22'], withNewer: ['hold 23'] },
        { name: 'Auto', mode: AUTO, saved: ['schedule'], withNewer: ['schedule'] }
      ])('after Off, a temperature with $name, then in the same tick', ({ mode, saved, withNewer }) => {
        async function offThenBoth(last) {
          const platform = await launchedOn({ runMode: 'schedule' });
          await choose(platform, OFF);
          await advance(100);
          const sent = recordWrites();

          const outcomes = Promise.allSettled([
            set(platform, 22),
            choose(platform, mode),
            last(platform, sent)
          ]);
          const timers = jest.getTimerCount();
          await settle();
          return { sent, timers, outcomes: await outcomes };
        }

        test('an accepted Off follows', async () => {
          const { sent, outcomes } = await offThenBoth((platform) => choose(platform, OFF));

          expect(sent).toEqual([...saved, 'off']);
          expect(outcomes).toEqual([ACCEPTED, ACCEPTED, ACCEPTED]);
        });

        test('a rejected Off fails only its own caller', async () => {
          const { sent, outcomes } = await offThenBoth((platform, log) => {
            clients[0].setRoomOff.mockImplementation(async () => {
              log.push('off');
              throw new Error('Warmup network error: timeout');
            });
            return choose(platform, OFF);
          });

          expect(sent).toEqual([...saved, 'off']);
          expect(outcomes).toMatchObject([ACCEPTED, ACCEPTED, TIMED_OUT]);
        });

        test('shutdown() leaves what was asked for, and no timer', async () => {
          const { sent, timers, outcomes } = await offThenBoth((platform) => platform.shutdown());

          expect(sent).toEqual(saved);
          expect(outcomes).toEqual([ACCEPTED, ACCEPTED, ACCEPTED]);
          expect(timers).toBe(0);
          expect(jest.getTimerCount()).toBe(0);
        });

        test('a newer temperature follows', async () => {
          const { sent, outcomes } = await offThenBoth((platform) => set(platform, 23));

          expect(sent).toEqual(withNewer);
          expect(outcomes).toEqual([ACCEPTED, ACCEPTED, ACCEPTED]);
        });
      });

      // Warmup reports a target of 0 for an Off room.
      describe('the tile of a room that is Off', () => {
        const OFF_ROOM = { runMode: 'off', targetTemp: 0 };
        // Every temperature put on the room's tile, in order.
        const tileOf = (platform) => setpointOf(platform, FIRST).updateValue;
        const shownOn = (platform) => tileOf(platform).mock.calls.at(-1)[0];

        test.each([
          { what: 'the last chosen temperature', kept: { chosenTemp: 220 }, fields: {}, shows: 22 },
          { what: 'the comfort temperature, with none chosen', kept: {}, fields: {}, shows: 20 },
          { what: 'it even with no target from Warmup', kept: {}, fields: { targetTemp: null }, shows: 20 }
        ])('shows $what, from the first reading', async ({ kept, fields, shows }) => {
          const platform = new PlatformCtor(fakeLog(), { username: 'one@example.com', password: 'p' }, api);
          const cached = new FakePlatformAccessory('Room', `UUID(warmup4ie:${FIRST})`);
          Object.assign(cached.context, kept);
          platform.configureAccessory(cached);
          api.emit('didFinishLaunching');
          reports(FIRST, { ...OFF_ROOM, comfortTemp: 200, ...fields });
          await flush();

          expect(tileOf(platform).mock.calls).toEqual([[shows]]);
          expect(cached.context.chosenTemp).toBe(kept.chosenTemp);
        });

        test.each([
          { what: 'no chosen or comfort temperature', comfortTemp: null },
          { what: 'a comfort temperature at the minimum', comfortTemp: 50 }
        ])('guard: with $what it shows the minimum, and logs nothing', async ({ comfortTemp }) => {
          const platform = await launchedOn({ ...OFF_ROOM, comfortTemp });
          const said = [platform.log.info, platform.log.error, platform.log.debug];
          said.forEach((level) => level.mockClear());
          tileOf(platform).mockClear();

          await tick(platform);

          expect(tileOf(platform).mock.calls).toEqual([[5]]);
          said.forEach((level) => expect(level).not.toHaveBeenCalled());
          expect(platform.log.warn).not.toHaveBeenCalled();
        });

        test('a chosen temperature that a raised minimum has put out of range is not shown', async () => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });
          await nowReports(platform, { ...OFF_ROOM, minTemp: 230, comfortTemp: 250 });

          expect(shownOn(platform)).toBe(25);
          expect(accessoryFor(platform, FIRST).context.chosenTemp).toBe(220);
        });

        test('a held room turned Off from HomeKit goes on showing the held temperature', async () => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });
          tileOf(platform).mockClear();

          await choose(platform, OFF);
          reports(FIRST, { ...OFF_ROOM, comfortTemp: 200 });
          await advance(SECOND_REFRESH_AFTER_WRITE_MS);

          expect(tileOf(platform).mock.calls).toEqual([[22], [22]]);
        });

        test('a held room turned Off in the app goes on showing the held temperature', async () => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });
          tileOf(platform).mockClear();

          await nowReports(platform, OFF_ROOM);

          expect(tileOf(platform).mock.calls).toEqual([[22]]);
        });

        test('a temperature alone stays on the tile after both read-backs', async () => {
          const platform = await launchedOn(OFF_ROOM);
          const sent = recordWrites();
          tileOf(platform).mockClear();

          const written = set(platform, 22);
          await settle();
          await written;
          await advance(SECOND_REFRESH_AFTER_WRITE_MS);

          expect(sent).toEqual([]);
          expect(tileOf(platform).mock.calls).toEqual([[22], [22]]);
        });

        test('after the minimum, sent alone, the tile goes back to what Heat would hold', async () => {
          const platform = await launchedOn(OFF_ROOM);
          tileOf(platform).mockClear();

          const written = set(platform, 5);
          await settle();
          await written;
          await advance(REFRESH_AFTER_WRITE_MS);

          expect(tileOf(platform).mock.calls).toEqual([[20]]);
        });

        test.each(ORDERS)('after Off with a temperature (%s) the tile goes back to the earlier one', async (order) => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });
          tileOf(platform).mockClear();

          const written = Promise.all(both(platform, order, OFF, 25));
          reports(FIRST, { ...OFF_ROOM, comfortTemp: 200 });
          await settle();
          await written;
          await advance(REFRESH_AFTER_WRITE_MS);

          expect(tileOf(platform).mock.calls).toEqual([[22]]);
        });

        // A scene saved from the tile sends Heat with the number it showed.
        test.each(ORDERS)('Heat with the temperature the tile showed (%s) holds it', async (order) => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });
          await nowReports(platform, OFF_ROOM);
          const saved = shownOn(platform);
          const sent = recordWrites();
          const later = set(platform, 25);              // chosen since
          await settle();
          await later;

          const written = Promise.all(both(platform, order, HEAT, saved));
          await settle();
          await written;

          expect(saved).toBe(22);
          expect(sent).toEqual(['hold 22']);
        });

        test.each(ORDERS)('guard: Heat with 5° (%s) still holds the chosen temperature', async (order) => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });
          await nowReports(platform, OFF_ROOM);
          const sent = recordWrites();

          const written = Promise.all(both(platform, order, HEAT, 5));
          await settle();
          await written;

          expect(sent).toEqual(['hold 22']);
        });

        test('guard: in timed mode it shows the minimum', async () => {
          holdMode = 'timed';
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });

          await nowReports(platform, OFF_ROOM);

          expect(shownOn(platform)).toBe(5);
        });

        test.each([
          { runMode: 'anti_frost', targetTemp: 50, shows: 5 },
          { runMode: 'anti_frost', targetTemp: 0, shows: 5 },
          { runMode: 'holiday', targetTemp: 150, shows: 15 },
          { runMode: 'holiday', targetTemp: 0, shows: 5 }
        ])('guard: $runMode with a target of $targetTemp shows $shows°', async ({ runMode, targetTemp, shows }) => {
          const platform = await launchedOn({ runMode: 'fixed', targetTemp: 220 });

          await nowReports(platform, { runMode, targetTemp });

          expect(shownOn(platform)).toBe(shows);
        });

        test('guard: only the tile changes: nothing is sent, kept or recorded differently', async () => {
          const platform = await launchedOn(OFF_ROOM);
          const accessory = accessoryFor(platform, FIRST);
          const sent = recordWrites();

          await tick(platform);

          expect(sent).toEqual([]);
          expect(accessory.context.room.targetTemp).toBe(0);
          expect(accessory.context.chosenTemp).toBeUndefined();
          expect(historyServices[0].addEntry).toHaveBeenLastCalledWith(expect.objectContaining({ setTemp: 5 }));
        });

        test('guard: with no target from Warmup there is still no history entry', async () => {
          const platform = await launchedOn(OFF_ROOM);
          historyServices[0].addEntry.mockClear();

          await nowReports(platform, { runMode: 'off', targetTemp: null });

          expect(historyServices[0].addEntry).not.toHaveBeenCalled();
        });
      });
    });
  });
});
