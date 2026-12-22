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
    setProps: () => self,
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

  addService(type, name) {
    const added = service(name);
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
  LockMechanism: 'LockMechanism'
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
  LockCurrentState: { UNSECURED: 0, SECURED: 1 },
  LockTargetState: { UNSECURED: 0, SECURED: 1 },
  StatusFault: { NO_FAULT: 0, GENERAL_FAULT: 1 }
};

function simulatedHomebridge() {
  const handlers = new Map();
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
    on: (name, handler) => handlers.set(name, [...(handlers.get(name) || []), handler]),
    emit: (name) => (handlers.get(name) || []).forEach((handler) => handler()),
    registerPlatform: (pluginName, platformName, ctor) => { api.Platform = ctor; },
    registerPlatformAccessories: (pluginName, platformName, accessories) => api.registered.push(...accessories),
    unregisterPlatformAccessories: (pluginName, platformName, accessories) => api.unregistered.push(...accessories),
    updatePlatformAccessories: () => {},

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

// A fresh copy of the plugin, registered with a fresh simulated Homebridge.
function loadPlugin() {
  jest.resetModules();
  const api = simulatedHomebridge();
  require('../src/index.js')(api);
  return api;
}

module.exports = { loadPlugin, Service, Characteristic };
