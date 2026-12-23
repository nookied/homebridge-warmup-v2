'use strict';

// The smallest Homebridge the platform needs, so that a test can run it with the
// real client against the simulated Warmup. Its characteristics behave as HAP's
// do in the way these tests depend on: a write to one with no handler is stored
// and reported as a success.

const { LOCATION_ID } = require('./simulated-warmup');

function characteristic() {
  let handler = null;
  const self = {
    value: undefined,
    props: {},
    setProps: (props) => { Object.assign(self.props, props); return self; },
    onSet: (fn) => { handler = fn; return self; },
    updateValue: (value) => { self.value = value; return self; },
    // A write from HomeKit. The handler is called at once, so that two writes
    // made in one step reach the plugin as two of one request do.
    write: async (value) => {
      if (handler) await handler(value);
      self.value = value;
    }
  };
  return self;
}

function service(name) {
  const characteristics = new Map();
  const self = {
    name,
    linkedServices: [],
    getCharacteristic: (type) => {
      if (!characteristics.has(type)) characteristics.set(type, characteristic());
      return characteristics.get(type);
    },
    setCharacteristic: (type, value) => { self.getCharacteristic(type).updateValue(value); return self; },
    setPrimaryService: () => {},
    addLinkedService: (other) => {
      if (!self.linkedServices.includes(other)) self.linkedServices.push(other);
    },
    removeLinkedService: (other) => {
      self.linkedServices = self.linkedServices.filter((linked) => linked !== other);
    }
  };
  return self;
}

class Accessory {
  constructor(displayName, uuid) {
    this.displayName = displayName;
    this.UUID = uuid;
    this.context = {};
    this._services = new Map();
  }

  getService(type) { return this._services.get(type); }

  addService(type, name, subtype) {
    const added = service(name);
    added.subtype = subtype;
    this._services.set(type, added);
    return added;
  }

  removeService(removed) {
    for (const [type, candidate] of this._services) {
      if (candidate === removed) this._services.delete(type);
    }
  }
}

const Service = {
  AccessoryInformation: 'AccessoryInformation',
  Thermostat: 'Thermostat',
  TemperatureSensor: 'TemperatureSensor',
  Switch: 'Switch',
  LockMechanism: 'LockMechanism',
  Lightbulb: 'Lightbulb'
};

const Characteristic = {
  Manufacturer: 'Manufacturer',
  Model: 'Model',
  SerialNumber: 'SerialNumber',
  FirmwareRevision: 'FirmwareRevision',
  CurrentTemperature: 'CurrentTemperature',
  TargetTemperature: 'TargetTemperature',
  CurrentHeatingCoolingState: 'CurrentHeatingCoolingState',
  TargetHeatingCoolingState: 'TargetHeatingCoolingState',
  StatusActive: 'StatusActive',
  RemainingDuration: 'RemainingDuration',
  On: 'On',
  Brightness: 'Brightness',
  LockCurrentState: { UNSECURED: 0, SECURED: 1 },
  LockTargetState: { UNSECURED: 0, SECURED: 1 },
  StatusFault: { NO_FAULT: 0, GENERAL_FAULT: 1 }
};

function simulatedHomebridge() {
  const handlers = new Map();
  const save = (how, accessories) => accessories.forEach(({ UUID, context }) => {
    api.saved.push({ how, UUID, context: JSON.parse(JSON.stringify(context)) });
  });
  const api = {
    hap: {
      Service,
      Characteristic,
      HapStatusError: class HapStatusError extends Error {
        constructor(status) { super(String(status)); this.status = status; }
      },
      HAPStatus: {
        OPERATION_TIMED_OUT: -70408,
        INSUFFICIENT_AUTHORIZATION: -70411,
        SERVICE_COMMUNICATION_FAILURE: -70402
      },
      uuid: { generate: (seed) => `UUID(${seed})` }
    },
    platformAccessory: Accessory,
    registered: [],
    unregistered: [],
    // What Homebridge would write to its cache: each save of a tile, with the
    // context it then had.
    saved: [],
    on: (name, handler) => handlers.set(name, [...(handlers.get(name) || []), handler]),
    emit: (name) => (handlers.get(name) || []).forEach((handler) => handler()),
    registerPlatform: (pluginName, platformName, ctor) => { api.Platform = ctor; },
    registerPlatformAccessories: (pluginName, platformName, accessories) => {
      api.registered.push(...accessories);
      save('register', accessories);
    },
    unregisterPlatformAccessories: (pluginName, platformName, accessories) => api.unregistered.push(...accessories),
    updatePlatformAccessories: (accessories) => save('update', accessories),

    // Tiles as Homebridge restores them from its cache: services, no handlers.
    cachedRoom: (roomId) => {
      const accessory = new Accessory(`Room ${roomId}`, `UUID(warmup4ie:${roomId})`);
      accessory.addService(Service.Thermostat, accessory.displayName);
      accessory.addService(Service.TemperatureSensor, `${accessory.displayName} Air`);
      accessory.addService(Service.LockMechanism, `${accessory.displayName} Lock`);
      accessory.context.roomId = roomId;
      return accessory;
    },
    cachedSwitch: (kind) => {
      const accessory = new Accessory(kind, `UUID(warmup4ie:${kind}:${LOCATION_ID})`);
      accessory.addService(Service.Switch, kind);
      Object.assign(accessory.context, { kind, locId: LOCATION_ID });
      return accessory;
    }
  };
  return api;
}

// The plugin registered with a fresh simulated Homebridge: a fresh copy of it
// too, unless a test starts it many times over.
function loadPlugin({ fresh = true } = {}) {
  if (fresh) jest.resetModules();
  const api = simulatedHomebridge();
  require('../src/index.js')(api);
  return api;
}

// The plugin started, with what a test does to it. `cached` holds the tiles
// Homebridge restores first. Install the simulated Warmup and Jest's fake
// timers before calling this. A write is made at once, so writes made in one
// step arrive as those of one HomeKit request do, and its promise is what the
// caller was told: 'success' or the HAP status.
async function runPlugin(config = {}, { cached = [], ...options } = {}) {
  const api = loadPlugin(options);
  const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
  const platform = new api.Platform(log, { username: 'u', password: 'p', disableHistory: true, ...config }, api);
  cached.forEach((accessory) => platform.configureAccessory(accessory));
  api.emit('didFinishLaunching');
  await jest.advanceTimersByTimeAsync(0);

  const tile = (roomId) => platform.accessories.get(`UUID(warmup4ie:${roomId})`);
  const thermostat = (roomId, type) => tile(roomId).getService(Service.Thermostat).getCharacteristic(type);
  const switchOf = (kind) => platform.accessories.get(`UUID(warmup4ie:${kind}:${LOCATION_ID})`)
    .getService(Service.Switch).getCharacteristic(Characteristic.On);
  const told = (written) => written.then(() => 'success', (err) => err.status);

  return {
    platform,
    log,
    tile,
    thermostat,
    switchOf,
    mode: (roomId, value) => told(thermostat(roomId, Characteristic.TargetHeatingCoolingState).write(value)),
    temperature: (roomId, value) => told(thermostat(roomId, Characteristic.TargetTemperature).write(value)),
    lock: (roomId, value) => told(tile(roomId).getService(Service.LockMechanism)
      .getCharacteristic(Characteristic.LockTargetState).write(value)),
    flip: (kind, value) => told(switchOf(kind).write(value))
  };
}

module.exports = { loadPlugin, runPlugin, Service, Characteristic };
