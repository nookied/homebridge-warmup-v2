// ---------------------------------------------------------------------------
// Part of homebridge-warmup4ie-v2 — a maintained fork of homebridge-warmup4ie
// (https://github.com/NorthernMan54/homebridge-warmup4ie), whose commits are
// preserved in this repository's history.
//
// Copyright 2019-2024 NorthernMan54  — original homebridge-warmup4ie
// Copyright 2026 Karol Nowacki       — this fork
//
// Licensed under the Apache License, Version 2.0. See LICENSE and NOTICE.
// ---------------------------------------------------------------------------

// Homebridge platform for Warmup Wi-Fi underfloor-heating thermostats.
// Supports the entire smart-thermostat range that pairs with my.warmup.com /
// the MyHeating app: 4iE, 6iE, 7iE Smart Matter, Element Wi-Fi, Terra Wi-Fi,
// plus rebadged OEM units (Laticrete, Rointe, Porcelanosa, Equus, Savant).
//
// Each Warmup "room" is exposed as a HomeKit Thermostat (primary) plus a
// paired TemperatureSensor for the air-temp probe.
//
// **Dynamic platform** (Homebridge persists accessories on disk; we register/
// unregister deltas at startup). The static `accessories(callback)` flow used
// up through v3.0.x is gone as of v3.1 (Roadmap M4) — required for Homebridge
// Verified Plugin status, plus it lets accessories survive a Warmup-cloud
// outage at boot and is the prerequisite for fakegato history (Roadmap M5).

'use strict';

const debug = require('debug')('warmup4ie');
const { Warmup4IE } = require('./lib/warmup4ie');
const {
  deriveCurrentHeatingState, deriveTargetHeatingState, startCountdown, readCountdown
} = require('./lib/state');
const { decide, isAboveMinimum, isInRange } = require('./lib/hold');
const { deriveFirmwareRevision, deriveTotalConsumption } = require('./lib/metadata');
const { resolveFormats, resolvePerms } = require('./lib/hap-compat');
const { version: PLUGIN_VERSION, name: PLUGIN_NAME } = require('../package.json');

const PLATFORM_NAME = 'warmup4ie';

const SLIDER_DEBOUNCE_MS = 300;
// How long after a write settles before Warmup is read back, and then read once
// more: an old target temperature can outlast the first read.
const REFRESH_AFTER_WRITE_MS = 2000;
const SECOND_REFRESH_AFTER_WRITE_MS = 15000;
// Warmup can report the old state for a moment after it accepts a write, so a
// reading of the room requested sooner than this is neither shown nor decided
// from. Must stay shorter than REFRESH_AFTER_WRITE_MS, or the first read-back
// would not count.
const STALE_AFTER_WRITE_MS = 1500;
// For this long after a write to the room, the write is believed over a reading:
// a decision goes by the mode it made, and a hold in a reading does not count as
// chosen, as it may still carry the previous target.
const KEEP_HOLD_AFTER_WRITE_MS = 15000;
// The oldest reading one room's decision shares with another's.
const SHARED_READING_MS = 2000;
// The entry, among the rooms' writes, that stands for the two switch tiles.
const SWITCH_TILES = 'switch tiles';
// The standby Screen light: its fixed subtype, Warmup's highest level, and what
// On sends when no level above 0 is known.
const SCREEN_SUBTYPE = 'screen';
const MAX_SCREEN_LEVEL = 10;
const DEFAULT_SCREEN_LEVEL = 5;
const HOLD_MODES = ['permanent', 'timed'];
const DEFAULT_REFRESH_SECONDS = 60;
const MIN_REFRESH_SECONDS = 30;
const MAX_REFRESH_SECONDS = 600;
const DEFAULT_DURATION_MINUTES = 60;
const MIN_DURATION_MINUTES = 5;
const MAX_DURATION_MINUTES = 1440;
// The wait before a failed start is tried again; the last one repeats.
const START_RETRY_SECONDS = [30, 60, 120, 240, 480, 900];
// The REST errorCode for a wrong email or password, which no retry can mend.
const CREDENTIALS_REFUSED = 101;

let Service, Characteristic, HapStatusError, HAPStatus, PlatformAccessoryCtor, uuid;
let FakeGatoHistoryService;
// Captured at plugin init so the deferred fakegato load can still bind to the
// Homebridge instance's HAP types.
let homebridgeRef = null;
let fakeGatoLoadAttempted = false;
// Eve custom characteristic: "Total Consumption" (cumulative kWh). Lives on
// the Thermostat service; Eve.app reads the well-known UUID for energy
// graphs. Class is defined at module init once HAP types are bound.
let EveTotalConsumption;
const EVE_TOTAL_CONSUMPTION_UUID = 'E863F10C-079E-48FF-8F27-9C2605A29F52';

module.exports = function (homebridge) {
  Service = homebridge.hap.Service;
  Characteristic = homebridge.hap.Characteristic;
  HapStatusError = homebridge.hap.HapStatusError;
  HAPStatus = homebridge.hap.HAPStatus;
  PlatformAccessoryCtor = homebridge.platformAccessory;
  uuid = homebridge.hap.uuid;

  // HAP Formats/Perms enums have moved around across HAP-NodeJS versions.
  // Resolve them through a small compat layer that falls back to the HAP
  // wire-format spec strings — see src/lib/hap-compat.js for the why.
  const Formats = resolveFormats(homebridge);
  const Perms = resolvePerms(homebridge);

  // Define the Eve.Energy.TotalConsumption custom characteristic. The UUID
  // is well-known and shared across Eve-aware Homebridge plugins; Eve.app
  // reads anything with this UUID as a "Total Consumption" series.
  // Wrapped in try/catch so a non-class `Characteristic` (e.g. a stripped
  // HAP shim in testing, or a hypothetical HAP-NodeJS API change) doesn't
  // kill the plugin — energy graphs are nice-to-have, not critical.
  try {
    EveTotalConsumption = class extends Characteristic {
      constructor() {
        super('Total Consumption', EVE_TOTAL_CONSUMPTION_UUID);
        // FLOAT, not UINT32 — Eve.app and other Eve-aware HomeKit plugins
        // (homebridge-eve-thermo, homebridge-fakegato-history-eve, etc.) all
        // publish kWh as a fractional float so partial-kWh values render on
        // the long-term graph. UINT32 with `minStep: 1` would round 0.42 kWh
        // to 0 every poll, making the graph plateau until a full kWh ticks
        // over.
        this.setProps({
          format: Formats.FLOAT,
          unit: 'kWh',
          minValue: 0,
          maxValue: 1000000000,
          perms: [Perms.PAIRED_READ, Perms.NOTIFY]
        });
        this.value = this.getDefaultValue();
      }
    };
    EveTotalConsumption.UUID = EVE_TOTAL_CONSUMPTION_UUID;
  } catch (ex) {
    EveTotalConsumption = null;
    debug('Eve TotalConsumption characteristic unavailable: %s', ex.message);
  }

  // fakegato-history is NOT required here — see loadFakeGatoHistory() for
  // why the load is deferred until we know whether any platform actually
  // wants Eve history.
  homebridgeRef = homebridge;

  // Fourth arg `true` registers as a dynamic platform.
  homebridge.registerPlatform(PLUGIN_NAME, PLATFORM_NAME, warmup4iePlatform, true);
};

// Load the Eve history service on first actual use, once per process.
//
// `fakegato-history` is vendored at src/vendor/fakegato-history rather than
// installed from npm: upstream declares `googleapis` as a hard dependency for
// a Google Drive backend this plugin never selects, and required it at module
// load — ~207 MB on disk, ~115 MB RSS and ~800 ms of startup for every user,
// typically on a Raspberry Pi. The vendored copy has that backend removed and
// pulls in nothing but Node builtins. See src/vendor/fakegato-history/README.md.
//
// The load stays deferred anyway, so `disableHistory` skips it entirely: the
// remaining cost is small but not nothing, and users who do not run Eve.app
// have no reason to pay it.
//
// The module export is `(homebridge) => FakeGatoHistoryService` — a class
// bound to the Homebridge instance's HAP types. Wrapped in try/catch so a
// breakage here degrades to "no graphs" rather than killing the plugin.
function loadFakeGatoHistory(log) {
  if (fakeGatoLoadAttempted) return FakeGatoHistoryService;
  fakeGatoLoadAttempted = true;
  try {
    FakeGatoHistoryService = require('./vendor/fakegato-history/fakegato-history')(homebridgeRef);
  } catch (ex) {
    FakeGatoHistoryService = null;
    // Warn, don't whisper. Before v3.13.1 this was a missing optional npm
    // dependency — a condition of the user's environment, fairly logged at
    // debug. The module is now vendored inside this plugin, so the only way
    // it fails to load is our own copy or packaging being broken, and the
    // symptom is invisible: Eve graphs stop, the startup log looks clean.
    // CI catches it in test/unit/vendored-fakegato.test.js; this is the
    // field half of the same check.
    if (log && typeof log.warn === 'function') {
      log.warn('Eve history disabled: the bundled fakegato-history copy failed to load (%s). '
        + 'Everything else works normally; please report this.', ex.message);
    }
    debug('fakegato-history unavailable: %s', ex.message);
  }
  return FakeGatoHistoryService;
}

function warmup4iePlatform(log, config = {}, api) {
  this.log = log;
  this.config = config;
  this.api = api;
  this.username = config.username;
  this.password = config.password;
  this.refresh = boundedInteger(config.refresh, DEFAULT_REFRESH_SECONDS, MIN_REFRESH_SECONDS, MAX_REFRESH_SECONDS);
  this.duration = boundedInteger(config.duration, DEFAULT_DURATION_MINUTES, MIN_DURATION_MINUTES, MAX_DURATION_MINUTES);
  // What a temperature set in HomeKit becomes: a hold, or an override lasting
  // `duration` minutes.
  this.holdMode = holdModeFrom(config.holdMode, log);
  log.info(this.holdMode === 'timed'
    ? `holdMode "timed": a temperature set in HomeKit lasts ${this.duration} minutes.`
    : 'holdMode "permanent": a temperature set in HomeKit stays until Auto, Off or another temperature.');
  // Feature toggles. Each defaults to enabled (false). Setting any of
  // these to `true` in config.json hides the corresponding HomeKit
  // accessory and removes it from cached state on next launch — useful
  // when the device model doesn't actually honour the mutation (e.g. the
  // Warmup Element ignores `deviceAdvanced.lock`) or the user simply
  // doesn't want the extra tile.
  this.disableChildLock = Boolean(config.disableChildLock);
  this.disableVacationSwitch = Boolean(config.disableVacationSwitch);
  this.disableFrostSwitch = Boolean(config.disableFrostSwitch);
  // When enabled, the standalone `Service.TemperatureSensor` (the "<name>
  // Air" tile) is not created — the air-temp reading is still surfaced
  // via the Thermostat's `CurrentTemperature` characteristic, which is
  // what most users actually want. Recommended when the device runs in
  // air-sensor mode (Thermostat.CurrentTemperature already equals the
  // air reading); leave disabled if the device runs in floor-sensor
  // mode (Thermostat.CurrentTemperature is the floor reading then, and
  // the standalone air-temp tile is the only way to see air temp).
  this.disableAirSensor = Boolean(config.disableAirSensor);
  // Skips the per-thermostat Eve history service entirely — and, because the
  // load is deferred, avoids requiring the bundled fakegato-history copy at
  // all. The ~65 MB this used to save is no longer the point: v3.13.1
  // vendored that copy with the googleapis backend removed, so every user
  // gets the saving whether or not they set this. What it still skips is a
  // history service per room, its timer and their periodic writes to the
  // storage dir — worth having on an SD-card host. Only affects Eve.app's
  // graphs; every HomeKit characteristic behaves identically either way.
  this.disableHistory = Boolean(config.disableHistory);
  // The one toggle that is off unless set: a dimmable light per thermostat for
  // the brightness of its screen in standby.
  this.enableScreenBrightness = Boolean(config.enableScreenBrightness);
  // The screen levels to send to every room, once each when set or changed. They
  // work with or without the Screen light. See sendScreenLevels.
  this.screenLevels = {
    inUse: screenLevelFrom(config, IN_USE_LEVEL, log),
    standby: screenLevelFrom(config, STANDBY_LEVEL, log)
  };

  // Runtime state — persists for the lifetime of this platform instance only.
  // The client, once a start has succeeded; until then every change is refused.
  this.thermostats = null;
  this._startTimer = null;
  // Map<UUID, PlatformAccessory> — populated by configureAccessory at startup
  // (cached) and by discoverDevices (live). Both old + new entries live here.
  this.accessories = new Map();
  // Map<UUID, UnsentTemperature[]> — every temperature HomeKit has handed over
  // whose cloud call has not started, oldest first. Off, shutdown() and a newer
  // temperature all look here. See handleTargetTemperatureSet.
  this._unsentTemperatures = new Map();
  // Map<screenKey, {change, step, timer, promise, resolve, reject}> — Screen
  // light changes still in their wait. See handleScreenSet.
  this._unsentScreens = new Map();
  // Map<UUID, Promise> — tail of the serialized cloud-write chain for each
  // accessory. See enqueueAccessoryWrite: without it two writes for the same
  // room can be in flight simultaneously and land out of order.
  this._writeChains = new Map();
  // Map<UUID, {pending, settledAt}> — per-room writes, so that a reading older
  // than one of them, or too soon after it, is never shown. See isStaleReading.
  // The switch tiles, each Screen light and each room's screen level in use have
  // entries of their own.
  this._roomWrites = new Map();
  // Map<UUID, {mode, write, timer}> — rooms given a mode that drops a
  // temperature within the last SLIDER_DEBOUNCE_MS. See openDropWindow.
  this._dropWindows = new Map();
  // Map<UUID, {mode, settledAt}> — what the last mode write to each room made it,
  // and when that write settled. A null mode is unknown. See roomNow.
  this._lastModes = new Map();
  // Whether any reading since the start has shown `anti_frost`. See noteReading.
  this._frostSeen = false;
  // {requestedAt, rooms} — the reading that decisions made together share, and
  // the releases of those waiting to take one. See readForDecision.
  this._sharedReading = null;
  this._pauses = new Set();
  // {switches, changes} — what has been asked in the current synchronous step,
  // until it joins the queues. See joinQueues.
  this._step = null;
  // Map<UUID, {temperatures, written}> — a Heat that a temperature sent with it
  // can still join. See holdForHeat.
  this._openHeats = new Map();
  this._pollTimer = null;
  // True while a read is running, whether the interval or a write asked for it.
  // Guards against stacking a second one on top of a slow one.
  this._pollInFlight = false;
  // The read-backs after the latest write. See scheduleRefresh.
  this._refreshTimers = [];
  // A refresh fell due during a read, so it runs when that read ends.
  this._refreshDue = false;
  this._stopped = false;

  if (api && typeof api.on === 'function') {
    // Wait for Homebridge to finish loading all cached accessories before
    // hitting the API to discover live ones — otherwise our register/
    // unregister deltas would fight Homebridge's restore step.
    api.on('didFinishLaunching', () => this.discoverDevices());
    api.on('shutdown', () => this.shutdown());
  }
}

warmup4iePlatform.prototype = {

  // Called by Homebridge for each accessory loaded from its on-disk cache.
  // Handlers are bound here, before login: HAP reports a write to a
  // characteristic with no handler as a success. Services are set up during
  // discovery, once we know what's still live on the Warmup side.
  configureAccessory: function (accessory) {
    debug('configureAccessory: restoring cached %s (%s)', accessory.displayName, accessory.UUID);
    this.accessories.set(accessory.UUID, accessory);
    bindHandlers(this, accessory);
  },

  discoverDevices: function () {
    if (!hasRequiredConfig(this)) {
      this.log.error('Warmup4ie is not configured: username and password are required.');
      // Cached accessories stay registered and refuse changes — that's better
      // than ripping them out of users' rooms because of a transient config typo.
      return;
    }

    this.attemptStart(0);
  },

  // One attempt to log in and read the rooms, with a client of its own that the
  // plugin takes up only once it has rooms.
  attemptStart: function (failures) {
    this._startTimer = null;
    this.log.info('Logging into warmup4ie...');

    const client = new Warmup4IE(this, (err, rooms) => {
      // Arriving after shutdown(), this must not register, start polling or
      // try again.
      if (this._stopped) return;
      // No rooms at all is a failed start too: the cached tiles stay.
      if (err || !rooms.length) {
        this.retryStart(err, failures);
        return;
      }

      this.thermostats = client;
      noteReading(this, rooms);
      this.log.info('Found %s room(s)', rooms.length);
      logSensorModes(this, rooms);
      this.reconcileAccessories(rooms);
      rooms.forEach((room) => {
        rememberHold(this, room, performance.now());
        showScreen(this, room, performance.now());
      });
      this.reconcileLocationAccessories();
      this.startPolling();
      sendScreenLevels(this, rooms);
    });
  },

  retryStart: function (err, failures) {
    if (err && Number(err.errorCode) === CREDENTIALS_REFUSED) {
      this.log.error('Warmup refused the username or password: %s. Correct them in config.json '
        + 'and restart Homebridge.', err.message);
      return;
    }
    const seconds = START_RETRY_SECONDS[Math.min(failures, START_RETRY_SECONDS.length - 1)];
    this.log.error('Warmup login/initial fetch failed: %s. Trying again in %s seconds.',
      err ? err.message : 'Warmup returned no rooms', seconds);
    this._startTimer = setTimeout(() => this.attemptStart(failures + 1), seconds * 1000);
  },

  // Compute the desired set of accessories from `rooms`, then issue
  // register/unregister deltas to Homebridge so the on-disk cache + HomeKit
  // bridge match the Warmup account. `isStale` names the accessories whose
  // reading in `rooms` is too old to show, or to remove them by.
  reconcileAccessories: function (rooms, isStale = () => false) {
    // Defensive: an empty rooms array is *probably* a transient Warmup
    // hiccup (the user didn't actually delete every thermostat). Skip
    // unregistering cached accessories — they'll show "Not Responding"
    // until the next poll, but we don't rip their HomeKit tiles out of
    // rooms / scenes / automations on a glitch.
    if (rooms.length === 0 && this.accessories.size > 0) {
      this.log.warn('Warmup returned 0 rooms but %s cached accessories exist — keeping cache untouched', this.accessories.size);
      return;
    }

    const seen = new Set();
    const toRegister = [];

    rooms.forEach((room) => {
      const accessoryUuid = uuidForRoom(room.roomId);
      seen.add(accessoryUuid);

      let accessory = this.accessories.get(accessoryUuid);
      if (accessory) {
        // Re-attaching pushes the reading, so leave this one as it is.
        if (isStale(accessoryUuid)) return;
        debug('Restoring services on cached accessory: %s', room.roomName);
        // Display name might have changed in the Warmup app; refresh.
        accessory.displayName = room.roomName;
        attachAccessoryServices(this, accessory, room);
        this.api.updatePlatformAccessories([accessory]);
      } else {
        this.log.info('Adding %s', room.roomName);
        accessory = new PlatformAccessoryCtor(room.roomName, accessoryUuid);
        attachAccessoryServices(this, accessory, room);
        this.accessories.set(accessoryUuid, accessory);
        toRegister.push(accessory);
      }
    });

    if (toRegister.length) {
      this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, toRegister);
    }

    // Unregister cached accessories that are no longer in the Warmup account.
    // Skip location-mode switches — they're managed by reconcileLocationAccessories
    // and aren't tied to any individual room.
    const stale = [];
    for (const [accUuid, accessory] of this.accessories) {
      if (isLocationAccessory(accessory)) continue;
      // A room missing from a reading older than its write stays: a temperature
      // may still be waiting for it. A later reading decides.
      if (!seen.has(accUuid) && !isStale(accUuid)) {
        this.log.info('Removing stale accessory: %s', accessory.displayName);
        stale.push(accessory);
        this.accessories.delete(accUuid);
        this._writeChains.delete(accUuid);
        this._roomWrites.delete(accUuid);
        this._roomWrites.delete(screenKey(accUuid));
        this._roomWrites.delete(inUseKey(accUuid));
        this._lastModes.delete(accUuid);
      }
    }
    if (stale.length) {
      this.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, stale);
    }
  },

  // Add location-wide HomeKit Switches (Vacation Mode, Frost Protection)
  // for this account. Idempotent: refreshes services on cached versions,
  // registers new ones the first time we see this locId.
  reconcileLocationAccessories: function () {
    const locId = this.thermostats && this.thermostats._locId;
    if (locId == null) return;

    const enabled = activeLocationSwitches(this);
    removeStaleLocationAccessories(this, locId, enabled);
    enabled.forEach((spec) => {
      ensureLocationSwitch(this, locId, spec);
    });
  },

  startPolling: function () {
    this.shutdown();
    this._stopped = false;
    this._pollTimer = setInterval(async () => {
      // Skip this tick if a read is still running. A read can take up to three
      // requests (initial → re-auth → retry) at REQUEST_TIMEOUT_MS each, which
      // since the 20 s timeout can exceed MIN_REFRESH_SECONDS. Without this,
      // setInterval would stack a second read on top of a slow one: both would
      // rewrite the room cache and push characteristics, wasting requests
      // against an API we already know to be struggling at that moment.
      if (this._pollInFlight) {
        this.log.debug('Skipping poll — previous one still in flight');
        return;
      }
      await this.readAndPush();
    }, this.refresh * 1000);
  },

  // The one reading path, shared by the interval poll and the refresh after a
  // write. Callers check `_pollInFlight` first.
  readAndPush: async function () {
    this._pollInFlight = true;
    const requestedAt = performance.now();
    try {
      if (!this.thermostats) return;
      const rooms = await this.thermostats.getStatus();
      noteReading(this, rooms);
      if (this._stopped) return;
      const isStale = (accessoryUuid) => isStaleReading(this, accessoryUuid, requestedAt);
      // Rooms can be added or removed in the MyHeating app while Homebridge
      // is running. Discovery used to run only at `didFinishLaunching`, so
      // neither reached HomeKit until a restart.
      //
      // Only reconcile when the room set actually differs: reconciling
      // re-attaches every service and calls `updatePlatformAccessories`,
      // which makes Homebridge rewrite its on-disk accessory cache. Doing
      // that on every tick would be constant disk churn on a Pi's SD card
      // for no benefit.
      let added = [];
      if (roomSetChanged(this, rooms)) {
        // Rooms with no tile yet, the only ones sent the screen levels here: no
        // poll tries a failed one again.
        added = rooms.filter((room) => !this.accessories.has(uuidForRoom(room.roomId)));
        this.log.info('Warmup room list changed — reconciling accessories');
        this.reconcileAccessories(rooms, isStale);
      }
      rooms.forEach((room) => {
        // By its own changes: one to the room does not hold the light back.
        showScreen(this, room, requestedAt);
        if (isStale(uuidForRoom(room.roomId))) return;
        updateAccessoryState(this, room);
        rememberHold(this, room, requestedAt);
      });
      pushLocationSwitchStates(this, requestedAt);
      // After the reading is shown, which a level on its way would keep from a
      // new room's light.
      sendScreenLevels(this, added);
    } catch (err) {
      this.log.error('Warmup poll failed:', err.message);
    } finally {
      // `finally`, not the end of `try` — the early `return`s and any throw
      // must all clear the flag, or one failure would wedge polling
      // permanently.
      this._pollInFlight = false;
      if (this._refreshDue) {
        this._refreshDue = false;
        refreshAfterWrite(this);
      }
    }
  },

  shutdown: function () {
    this._stopped = true;
    clearTimeout(this._startTimer);
    this._startTimer = null;
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    this._refreshTimers.forEach(clearTimeout);
    this._refreshTimers = [];
    this._refreshDue = false;
    // Nothing unsent may go out after this, whether it is waiting on a timer or
    // for its turn behind another write.
    for (const accessoryUuid of [...this._unsentTemperatures.keys()]) {
      takeUnsentTemperatures(this, accessoryUuid).forEach((entry) => entry.reject(notReadyError()));
    }
    for (const dropWindow of this._dropWindows.values()) clearTimeout(dropWindow.timer);
    this._dropWindows.clear();
    // A screen change still in its wait is dropped. One already queued is sent,
    // as a child lock is.
    for (const entry of this._unsentScreens.values()) {
      clearTimeout(entry.timer);
      entry.reject(notReadyError());
    }
    this._unsentScreens.clear();
    // The queues stay: what is already in them is still sent, in order. A
    // decision waiting to read its room goes on at once, without reading.
    this._pauses.forEach((release) => release());
    this._pollInFlight = false;
  }
};

// ---------------------------------------------------------------------------
// Accessory shape — idempotent service setup that handles both fresh and
// cached PlatformAccessory objects.
// ---------------------------------------------------------------------------

function attachAccessoryServices(platform, accessory, room) {
  // AccessoryInformation
  const info = accessory.getService(Service.AccessoryInformation) || accessory.addService(Service.AccessoryInformation);
  info
    .setCharacteristic(Characteristic.Manufacturer, 'Warmup')
    // Generic label — Warmup's GraphQL schema doesn't carry a reliable
    // marketing model name across all supported devices. The (i) info card
    // shows this; users with a 4iE/6iE/7iE/Element/Terra all see the same
    // generic label. Acceptable trade-off until we find a reliable source.
    .setCharacteristic(Characteristic.Model, 'Wi-Fi Thermostat')
    // Stable serial: roomId is unique per Warmup account, survives host moves
    // and matches the UUID derivation seed.
    .setCharacteristic(Characteristic.SerialNumber, `warmup4ie-${room.roomId}`)
    // Real device firmware from `appFw` when valid (HAP requires
    // `N{1,9}(.N{1,9}){0,2}` SemVer-ish); falls back to plugin version.
    .setCharacteristic(Characteristic.FirmwareRevision, deriveFirmwareRevision(room, PLUGIN_VERSION));

  // Thermostat (primary). Added before the TemperatureSensor so iOS Home
  // honours service insertion order in the accessory detail view — the
  // thermostat tile renders to the left of the air sensor instead of after it.
  let thermo = accessory.getService(Service.Thermostat);
  if (!thermo) {
    thermo = accessory.addService(Service.Thermostat, room.roomName);
  }
  if (typeof thermo.setPrimaryService === 'function') {
    thermo.setPrimaryService(true);
  } else {
    thermo.isPrimaryService = true;
  }

  // TemperatureSensor — the air-temp probe.
  // Skipped when `disableAirSensor` is set; the air reading is still on
  // the Thermostat's CurrentTemperature characteristic, so this only
  // hides the redundant "<name> Air" tile in HomeKit. Any previously-
  // attached TemperatureSensor on a cached accessory is removed so the
  // Home tile disappears on next reconcile.
  if (platform.disableAirSensor) {
    const existingTemp = accessory.getService(Service.TemperatureSensor);
    if (existingTemp) {
      // Unlink before removing in case a v3.10.3 accessory still has the
      // legacy link in its persisted state — leaves no dangling refs.
      unlinkTempFromThermo(thermo, existingTemp);
      accessory.removeService(existingTemp);
    }
  } else {
    // The tile shows whichever reading the Thermostat is NOT showing, named
    // from the device's own word for it — see secondaryReadingLabel().
    //
    // Backwards-compatible by construction. Where no second probe is fitted
    // (the common case) `secondaryTemp` is null, we fall back to `airTemp`
    // and the label stays "Air" — byte-for-byte the old behaviour, so no
    // existing tile changes or vanishes from a HomeKit scene. Only an
    // air-mode device that genuinely has a floor probe sees a difference:
    // a tile that used to duplicate the Thermostat now shows floor temp.
    const label = secondaryReadingLabel(room);
    let tempService = accessory.getService(Service.TemperatureSensor);
    // If the reading's meaning changed (Air → Floor), the persisted service
    // name is now a lie. Recreate so it picks up the new one. That costs any
    // manual rename the user made, which is the lesser evil against a tile
    // labelled "Air" reporting floor temperature.
    if (tempService && accessory.context.secondaryLabel && accessory.context.secondaryLabel !== label) {
      platform.log.info(
        '%s: temperature sensor now reports %s (was %s) — recreating the tile so its name matches',
        room.roomName, label, accessory.context.secondaryLabel
      );
      unlinkTempFromThermo(thermo, tempService);
      accessory.removeService(tempService);
      tempService = null;
    }
    accessory.context.secondaryLabel = label;
    // Set the service Name only on first add so we don't overwrite a user's
    // rename in Apple Home on subsequent restarts.
    if (!tempService) {
      tempService = accessory.addService(Service.TemperatureSensor, `${room.roomName} ${label}`);
    }
    tempService.getCharacteristic(Characteristic.CurrentTemperature)
      .setProps({ minValue: -100, maxValue: 100 });
    // v3.10.3 linked the air sensor under the thermostat via
    // `thermo.addLinkedService(tempService)` to nest it as a sub-component
    // in Apple Home. v3.10.4 reverts that — real-device testing showed iOS
    // Home then refused to rename the accessory ("Could not change
    // settings"), apparently because the link altered the accessory shape
    // post-pairing in a way the Home app dislikes. We actively unlink any
    // previously-added link so cached accessories from v3.10.3 get cleaned
    // up on next save, not just newly-attached ones.
    unlinkTempFromThermo(thermo, tempService);
  }

  thermo.getCharacteristic(Characteristic.TargetHeatingCoolingState)
    .setProps({ validValues: [0, 1, 3] });

  // Only narrow the bounds when the device actually reported a sane range.
  // `normalizeRoom` already defaults a missing range, so this is belt-and-
  // braces against an inverted or non-numeric one — HAP throws on NaN bounds
  // and on minValue >= maxValue, which would take the accessory down.
  const targetTempChar = thermo.getCharacteristic(Characteristic.TargetTemperature);
  const minC = room.minTemp / 10;
  const maxC = room.maxTemp / 10;
  if (Number.isFinite(minC) && Number.isFinite(maxC) && minC < maxC) {
    targetTempChar.setProps({ minValue: minC, maxValue: maxC });
  } else {
    platform.log.warn(
      '%s reported an unusable temperature range (min %s, max %s) — leaving HomeKit defaults in place',
      room.roomName, room.minTemp, room.maxTemp
    );
  }

  thermo.getCharacteristic(Characteristic.CurrentTemperature)
    .setProps({ minValue: -100, maxValue: 100 });

  // RemainingDuration default range is 0–3600 (1 h); Warmup overrides can
  // run up to 24 h (`MAX_DURATION_MINUTES`). Widen the range so HomeKit
  // doesn't clamp the value mid-override.
  thermo.getCharacteristic(Characteristic.RemainingDuration)
    .setProps({ minValue: 0, maxValue: MAX_DURATION_MINUTES * 60 });

  // Child lock: `Service.LockMechanism` paired with the Thermostat. UNLOCKED
  // = touch screen accepts input, LOCKED = display is read-only on the
  // device. Mapped to the `parameters.lock` boolean we get from GraphQL.
  // Skipped when `disableChildLock` is set — useful for models like the
  // Warmup Element that don't honour the `deviceAdvanced.lock` mutation.
  // If a previous launch attached the service, remove it on restart so the
  // tile disappears from HomeKit instead of lingering as a no-op.
  if (platform.disableChildLock) {
    const existingLock = accessory.getService(Service.LockMechanism);
    if (existingLock) accessory.removeService(existingLock);
  } else {
    let lockService = accessory.getService(Service.LockMechanism);
    if (!lockService) {
      lockService = accessory.addService(Service.LockMechanism, `${room.roomName} Lock`);
    }
    // Group the lock under the thermostat in Apple Home (one tile, expandable
    // into "+ Lock"). Without this they show as two separate tiles in the room.
    // `addLinkedService` is idempotent — safe to call on cached accessories.
    if (typeof thermo.addLinkedService === 'function') {
      thermo.addLinkedService(lockService);
    }
  }

  // The standby screen brightness as a dimmable light, only when asked for. A
  // room that reports no level to show gets none; a light already there stays,
  // as a reading can lack the level for a while. Not linked to the Thermostat:
  // linking broke renaming in 3.10.3.
  let light = accessory.getService(Service.Lightbulb);
  if (!platform.enableScreenBrightness) {
    if (light) accessory.removeService(light);
  } else {
    if (!light && isScreenLevel(room.standbyBrightness)) {
      light = accessory.addService(Service.Lightbulb, `${room.roomName} Screen`, SCREEN_SUBTYPE);
    }
    if (light) light.getCharacteristic(Characteristic.Brightness).setProps({ minStep: 10 });
  }

  // Eve.Energy.TotalConsumption — cumulative kWh shown in Eve.app's
  // long-term energy graph. The custom characteristic is auto-added on
  // first updateValue, but adding it explicitly here makes it visible
  // even before the first poll.
  if (EveTotalConsumption && !thermo.testCharacteristic(EveTotalConsumption)) {
    thermo.addCharacteristic(EveTotalConsumption);
  }

  // Eve / fakegato history graphs (Roadmap M5).
  // The 'thermo' history type records currentTemp + setTemp + valvePosition
  // every poll; Eve.app renders the result. We disable fakegato's auto-timer
  // and call addEntry from pushRoomState ourselves, so history aligns with
  // actual data freshness rather than running on a separate clock.
  // The wrapper instance is in-memory only (re-created per restart) but
  // fakegato persists the history JSON to disk independently — see
  // `~/.homebridge/persist/history_*.json`.
  // `disableHistory` is checked before loadFakeGatoHistory() so the bundled
  // copy is never required at all.
  if (!platform.disableHistory && !accessory.historyService) {
    const HistoryService = loadFakeGatoHistory(platform.log);
    if (HistoryService) {
      accessory.historyService = new HistoryService('thermo', accessory, {
        storage: 'fs',
        path: platform.api && platform.api.user && typeof platform.api.user.storagePath === 'function'
          ? platform.api.user.storagePath()
          : undefined,
        disableTimer: true
      });
    }
  }

  bindHandlers(platform, accessory);

  // A level left empty is forgotten, so that it is sent when it is set again.
  // Done here, ahead of the save of the tile.
  Object.values(platform.screenLevels)
    .filter((setting) => setting.empty)
    .forEach((setting) => delete accessory.context[setting.accepted]);

  // Initial state push.
  accessory.context.roomId = room.roomId;
  showReading(platform, accessory, room);

  debug('attachAccessoryServices for %s done', room.roomName);
}

// The HomeKit handlers of a tile, for whichever of these services it has. Bound
// to cached tiles before login and again when services are set up.
function bindHandlers(platform, accessory) {
  const thermo = accessory.getService(Service.Thermostat);
  if (thermo) {
    thermo.getCharacteristic(Characteristic.TargetHeatingCoolingState)
      .onSet((value) => handleTargetHeatingCoolingSet(platform, accessory, value));
    thermo.getCharacteristic(Characteristic.TargetTemperature)
      .onSet((value) => handleTargetTemperatureSet(platform, accessory, value));
  }

  const lockService = accessory.getService(Service.LockMechanism);
  if (lockService) {
    lockService.getCharacteristic(Characteristic.LockTargetState)
      .onSet((value) => handleChildLockSet(platform, accessory, value));
  }

  const light = accessory.getService(Service.Lightbulb);
  if (light) {
    light.getCharacteristic(Characteristic.On)
      .onSet((value) => handleScreenSet(platform, accessory, { on: Boolean(value) }));
    light.getCharacteristic(Characteristic.Brightness)
      .onSet((value) => handleScreenSet(platform, accessory, { percent: value }));
  }

  const sw = accessory.getService(Service.Switch);
  const spec = LOCATION_SWITCHES.find((candidate) => candidate.kind === accessory.context.kind);
  if (sw && spec) {
    sw.getCharacteristic(Characteristic.On)
      .onSet((value) => handleLocationSwitchSet(platform, spec, value));
  }
}

// ---------------------------------------------------------------------------
// Polling — refresh characteristic values and per-accessory snapshot.
// ---------------------------------------------------------------------------

function updateAccessoryState(platform, room) {
  const accessory = platform.accessories.get(uuidForRoom(room.roomId));
  if (!accessory) return;
  showReading(platform, accessory, room);
}

function showReading(platform, accessory, room) {
  accessory.context.room = room;
  pushRoomState(accessory, room, tileTargetTemp(platform, accessory, room));
}

// A hold that a reading shows, set here or in the Warmup app, is the room's last
// chosen temperature. One at the minimum is not: Heat never holds that.
function rememberHold(platform, room, requestedAt) {
  const accessory = platform.accessories.get(uuidForRoom(room.roomId));
  if (!accessory || room.runMode !== 'fixed' || !isInRange(room.targetTemp, room)) return;
  if (room.targetTemp === room.minTemp) return;
  const writes = platform._roomWrites.get(accessory.UUID);
  if (writes && requestedAt - writes.settledAt < KEEP_HOLD_AFTER_WRITE_MS) return;
  accessory.context.chosenTemp = room.targetTemp;
}

// Warmup's standby levels are the whole numbers from 0 to 10.
function isScreenLevel(level) {
  return Number.isInteger(level) && level >= 0 && level <= MAX_SCREEN_LEVEL;
}

// Puts a reading's standby brightness on the Screen light, and keeps the last
// level above 0 for On. Anything that is not a level is not shown.
function showScreen(platform, room, requestedAt) {
  const accessory = platform.accessories.get(uuidForRoom(room.roomId));
  const light = accessory && accessory.getService(Service.Lightbulb);
  const level = room.standbyBrightness;
  if (!light || !isScreenLevel(level)) return;
  if (isStaleReading(platform, screenKey(accessory.UUID), requestedAt)) return;

  if (level > 0) accessory.context.screenLevel = level;
  light.getCharacteristic(Characteristic.On).updateValue(level > 0);
  // An off light goes on showing the level that On brings back.
  light.getCharacteristic(Characteristic.Brightness)
    .updateValue(10 * (level || accessory.context.screenLevel || DEFAULT_SCREEN_LEVEL));
}

// `tileTarget` is the target temperature for the tile, in tenths.
function pushRoomState(accessory, room, tileTarget) {
  const thermo = accessory.getService(Service.Thermostat);
  // `temp` is optional — when `disableAirSensor` is set, the standalone
  // TemperatureSensor service is intentionally absent. Treat its writes
  // as no-ops in that case rather than early-returning the whole push.
  const temp = accessory.getService(Service.TemperatureSensor);
  if (!thermo) return;

  const currentTempC = toCelsius(room.currentTemp);
  // Warmup's target raised to the room's minimum, so the minimum where Warmup
  // says 0. The Eve history records this, whatever the tile shows.
  const setTempC = toCelsius(effectiveTargetTemp(room));
  const heatingState = deriveCurrentHeatingState(room);

  // Skip rather than push NaN: HAP rejects non-finite values outright, and a
  // substituted 0 °C would show in HomeKit as a genuine reading.
  updateIfFinite(thermo, Characteristic.TargetTemperature, toCelsius(tileTarget));
  updateIfFinite(thermo, Characteristic.CurrentTemperature, currentTempC);
  thermo.getCharacteristic(Characteristic.CurrentHeatingCoolingState)
    .updateValue(heatingState);
  thermo.getCharacteristic(Characteristic.TargetHeatingCoolingState)
    .updateValue(deriveTargetHeatingState(room));
  // StatusFault: NO_FAULT (0) when sensors look fine, GENERAL_FAULT (1)
  // when any of the per-thermostat fault flags is set. Calling
  // .getCharacteristic on an optional characteristic auto-adds it.
  thermo.getCharacteristic(Characteristic.StatusFault)
    .updateValue(deriveStatusFault(room));
  // StatusActive: false ("Not Responding") if the device hasn't checked in
  // recently. Warmup's `lastPoll` is minutes since last contact.
  thermo.getCharacteristic(Characteristic.StatusActive)
    .updateValue(deriveStatusActive(room));
  // RemainingDuration: how long an override has left, in seconds. HomeKit
  // surfaces this as a countdown on the thermostat tile in some clients. The
  // start of the count is kept with the tile, for the next reading and for the
  // next start of Homebridge.
  const { countdown, seconds } = readCountdown(accessory.context.countdown, room, Date.now());
  accessory.context.countdown = countdown;
  thermo.getCharacteristic(Characteristic.RemainingDuration).updateValue(seconds);
  // Eve.Energy.TotalConsumption: cumulative kWh from Warmup's `total` field.
  // `null` means "not reported this poll" — skip so the cumulative series
  // keeps its last value instead of dropping to the origin.
  if (EveTotalConsumption) {
    updateIfFinite(thermo, EveTotalConsumption, deriveTotalConsumption(room));
  }

  // Child lock state: only update if the lock service exists (it may not
  // on cached accessories from older versions until the next reconcile).
  const lockService = accessory.getService(Service.LockMechanism);
  if (lockService && room.lock !== null && room.lock !== undefined) {
    const lockState = room.lock
      ? Characteristic.LockCurrentState.SECURED
      : Characteristic.LockCurrentState.UNSECURED;
    lockService.getCharacteristic(Characteristic.LockCurrentState).updateValue(lockState);
    lockService.getCharacteristic(Characteristic.LockTargetState).updateValue(
      room.lock
        ? Characteristic.LockTargetState.SECURED
        : Characteristic.LockTargetState.UNSECURED
    );
  }

  // A room with no paired thermostat has no air probe at all — leave the
  // characteristic at its last known value rather than pushing NaN (HAP
  // rejects it) or a fabricated 0 °C (HomeKit would render it as real).
  if (temp) {
    updateIfFinite(temp, Characteristic.CurrentTemperature, toCelsius(secondaryReading(room)));
  }

  // Record a history entry for Eve. valvePosition is synthesized — Warmup
  // doesn't expose actual valve % via the cloud API, so we use the heating
  // state as a proxy (100 = relay on, 0 = idle).
  if (accessory.historyService && typeof accessory.historyService.addEntry === 'function' &&
      Number.isFinite(currentTempC) && Number.isFinite(setTempC)) {
    accessory.historyService.addEntry({
      time: Math.floor(Date.now() / 1000),
      currentTemp: currentTempC,
      setTemp: setTempC,
      valvePosition: heatingState === 1 ? 100 : 0
    });
  }
}

// ---------------------------------------------------------------------------
// Set handlers — closures bound at attach time so they have access to the
// platform (for thermostats client + unsent temperatures) and accessory.
// ---------------------------------------------------------------------------

async function handleTargetHeatingCoolingSet(platform, accessory, value) {
  platform.log.debug('Set HeatingCoolingState for %s → %s', accessory.displayName, value);
  if (!platform.thermostats) throw notReadyError();
  const timed = platform.holdMode === 'timed';
  try {
    switch (value) {
      case 0: { // Off — per-room since v3 (was location-wide in v2 due to API limit)
        platform._openHeats.delete(accessory.UUID);
        const off = enqueueAccessoryWrite(platform, accessory, () => sendOff(platform, accessory), { off: true });
        openDropWindow(platform, accessory, 'Off', off);
        await off;
        break;
      }
      case 1: // Heat
        cancelDropWindow(platform, accessory);
        await (timed ? resumeForHeat(platform, accessory) : holdForHeat(platform, accessory));
        break;
      case 3: { // Auto
        platform._openHeats.delete(accessory.UUID);
        cancelDropWindow(platform, accessory);
        const auto = enqueueAccessoryWrite(platform, accessory, () => sendSchedule(platform, accessory));
        // A temperature sent with Auto is dropped too, as it would hold the
        // room straight away. In timed mode it follows as an override.
        if (!timed) openDropWindow(platform, accessory, 'Auto', auto);
        await auto;
        break;
      }
    }
  } catch (err) {
    platform.log.error('Set HeatingCoolingState for %s failed: %s', accessory.displayName, err.message);
    throw asHapStatusError(err);
  }
}

// Timed mode: Heat leaves an override or a hold alone and otherwise resumes the
// schedule. It is judged at its turn, so it acts on the last change made.
function resumeForHeat(platform, accessory) {
  return enqueueAccessoryWrite(platform, accessory, async () => {
    const { runMode } = await roomNow(platform, accessory);
    if (runMode === 'fixed' || runMode === 'override') return undefined;
    return sendSchedule(platform, accessory);
  });
}

// Permanent mode: Heat joins the room's queue at once, as Off does, and takes
// the room's unsent temperatures with it. Together they are one hold.
async function holdForHeat(platform, accessory) {
  const taken = takeUnsentTemperatures(platform, accessory.UUID);
  const temperatures = taken.flatMap((entry) => [...entry.replaced, entry.value]).map(toTenths);
  const written = enqueueAccessoryWrite(platform, accessory, () =>
    sendHeat(platform, accessory, temperatures));
  taken.forEach((entry) => answerWith(entry, written));

  // HAP-NodeJS starts every handler of one request before any of them goes on,
  // so a temperature sent with this Heat joins it here, even when it is listed
  // second. The write's turn comes later than that, so Heat is not delayed.
  const heat = { temperatures, written };
  platform._openHeats.set(accessory.UUID, heat);
  await null;
  if (platform._openHeats.get(accessory.UUID) === heat) platform._openHeats.delete(accessory.UUID);
  return written;
}

// What the room is doing, asked at a write's turn: what the plugin's last write
// made it, if Warmup accepted that less than 15 s ago, and otherwise what a
// reading requested now says. `runMode` is null when that is not known.
async function roomNow(platform, accessory) {
  const cached = accessory.context.room || {};
  const written = recentMode(platform, accessory.UUID);
  if (written) return roomFor(accessory, cached, written);

  const reading = await readForDecision(platform, readableFrom(platform, accessory.UUID));
  if (!reading) return roomFor(accessory, cached, null);      // Homebridge is stopping

  const room = reading.rooms.find((other) => other.roomId === accessory.context.roomId);
  if (!room) throw new Error('Warmup no longer reports this room, so nothing was sent');
  rememberHold(platform, room, reading.requestedAt);
  return roomFor(accessory, room, room.runMode || null);
}

// A room as ./lib/hold.js takes it.
function roomFor(accessory, room, runMode) {
  return {
    runMode,
    minTemp: room.minTemp,
    maxTemp: room.maxTemp,
    overrideTemp: room.overrideTemp,
    comfortTemp: room.comfortTemp,
    chosenTemp: accessory.context.chosenTemp
  };
}

// The mode the last write made the room, while that write is still believed.
function recentMode(platform, accessoryUuid) {
  const last = platform._lastModes.get(accessoryUuid);
  return last && performance.now() - last.settledAt < KEEP_HOLD_AFTER_WRITE_MS ? last.mode : null;
}

// The earliest a reading requested for a room shows the last write to it.
function readableFrom(platform, accessoryUuid) {
  const last = platform._lastModes.get(accessoryUuid);
  return last ? last.settledAt + STALE_AFTER_WRITE_MS : -Infinity;
}

// A reading for a decision, requested no earlier than `notBefore`. Decisions
// made at the same moment share one, so a scene costs one reading. Null when
// Homebridge is stopping, as nothing is read then.
async function readForDecision(platform, notBefore) {
  await pauseUntil(platform, notBefore);
  if (platform._stopped) return null;

  const now = performance.now();
  let reading = platform._sharedReading;
  if (!reading || reading.requestedAt < Math.max(notBefore, now - SHARED_READING_MS)) {
    const taken = { requestedAt: now, rooms: platform.thermostats.getStatus() };
    // A reading that failed is not handed to a later decision.
    taken.rooms.catch(() => {
      if (platform._sharedReading === taken) platform._sharedReading = null;
    });
    platform._sharedReading = reading = taken;
  }
  const rooms = await reading.rooms;
  noteReading(platform, rooms);
  return { requestedAt: reading.requestedAt, rooms };
}

// The name `anti_frost` comes from Warmup's schema and has not been seen on a
// real account. Every reading passes here, to note whether one has shown it: see
// mayBeInFrost.
function noteReading(platform, rooms) {
  if (rooms.some((room) => room.runMode === 'anti_frost')) platform._frostSeen = true;
}

// Resolves once performance.now() reaches `time`, or at shutdown().
function pauseUntil(platform, time) {
  const wait = time - performance.now();
  if (wait <= 0 || platform._stopped) return undefined;
  return new Promise((resolve) => {
    const release = () => {
      clearTimeout(timer);
      platform._pauses.delete(release);
      resolve();
    };
    const timer = setTimeout(release, Math.ceil(wait));
    platform._pauses.add(release);
  });
}

function recordMode(platform, accessoryUuid, mode) {
  platform._lastModes.set(accessoryUuid, { mode, settledAt: performance.now() });
}

// Warmup answers a write with { deviceOff: true } and the like. What false means
// has never been seen.
function answeredFalse(answer) {
  return Object.values(answer || {}).includes(false);
}

// One mode write to a room, recorded by what came of it: a write that failed for
// any reason, or was answered false, leaves the mode unknown.
async function sendMode(platform, accessory, mode, write) {
  let made = null;
  try {
    if (answeredFalse(await write())) {
      platform.log.warn('%s: Warmup answered false to the change, so it is not known whether it was made',
        accessory.displayName);
    } else {
      made = mode;
    }
  } finally {
    recordMode(platform, accessory.UUID, made);
  }
}

function sendOff(platform, accessory) {
  return sendMode(platform, accessory, 'off', () =>
    platform.thermostats.setRoomOff(accessory.context.roomId));
}

function sendSchedule(platform, accessory) {
  return sendMode(platform, accessory, 'schedule', () =>
    platform.thermostats.setRoomAuto(accessory.context.roomId));
}

// The count of an override sent from here begins when Warmup accepts it, not at
// the first reading that shows it.
function sendOverride(platform, accessory, celsius) {
  return sendMode(platform, accessory, 'override', async () => {
    const answer = await platform.thermostats.setTargetTemperature(accessory.context.roomId, celsius);
    if (!answeredFalse(answer)) {
      accessory.context.countdown = startCountdown(platform.duration, toTenths(celsius), Date.now());
    }
    return answer;
  });
}

function sendHold(platform, accessory, temperature, room) {
  // Kept when it is asked for, not when it is accepted: a hold that seems to
  // fail may have taken effect. The minimum is never kept, as Heat never holds it.
  if (temperature !== room.minTemp) accessory.context.chosenTemp = temperature;
  return sendMode(platform, accessory, 'fixed', () =>
    platform.thermostats.setRoomFixed(accessory.context.roomId, temperature / 10));
}

// Permanent mode's Heat at its turn: at most one write.
async function sendHeat(platform, accessory, temperatures) {
  const cached = accessory.context.room || {};
  // With a temperature to hold, the room need not be looked at.
  const room = temperatures.some((temperature) => isAboveMinimum(temperature, cached))
    ? roomFor(accessory, cached, null)
    : await roomNow(platform, accessory);

  const decision = decide('heat', temperatures, room);
  if (decision.write === 'hold') {
    await sendHold(platform, accessory, decision.temperature, room);
  } else if (decision.write === 'schedule') {
    platform.log.warn(
      '%s has no temperature to hold (no chosen or comfort temperature inside its range and above its minimum): '
      + 'resuming the schedule',
      accessory.displayName
    );
    await sendSchedule(platform, accessory);
  }
}

// Permanent mode's temperature at its turn: a hold, or only remembered when the
// room is Off. `claim` takes it off the record, and is false when Off, Auto, Heat
// or shutdown() has taken it; `entry.taken` then ends the wait for the reading.
async function sendTemperatureAlone(platform, accessory, entry, claim) {
  let room;
  try {
    room = await Promise.race([roomNow(platform, accessory), entry.taken]);
  } catch (err) {
    if (!claim()) return;
    throw err;
  }
  if (!claim()) return;
  if (!room.runMode) {
    throw new Error('Warmup reports no mode for this room, so the temperature was not sent');
  }

  const decision = decide(null, [toTenths(entry.value)], room);
  if (decision.write === 'hold') {
    await sendHold(platform, accessory, decision.temperature, room);
  } else if (decision.keep !== undefined) {
    accessory.context.chosenTemp = decision.keep;
    platform.log.debug('%s is off: keeping %s° for the next Heat', accessory.displayName, entry.value);
  }
}

// A temperature is on the room's record from here until it is acted on (sent, or
// kept for the next Heat), Off or Auto drops it, Heat takes it, or shutdown()
// rejects it. Whatever goes on after a wait first checks that the entry is still
// there, at the stage it was left in:
//
//   'deciding'  arrived just after Off or Auto; about to be dropped or start its
//               wait
//   'waiting'   in the trailing-edge debounce; a newer value restarts it
//   'queued'    wait over; behind another write to the room, or its room being
//               read
//
// Only the newest entry can be at one of the first two stages.
function handleTargetTemperatureSet(platform, accessory, value) {
  platform.log.debug('Set TargetTemperature for %s → %s°', accessory.displayName, value);
  if (!platform.thermostats) return Promise.reject(notReadyError());

  // Sent with a Heat that has not had its turn: it is part of that write.
  const heat = platform._openHeats.get(accessory.UUID);
  if (heat) {
    heat.temperatures.push(toTenths(value));
    return heat.written.catch((err) => { throw asHapStatusError(err); });
  }

  const newest = (platform._unsentTemperatures.get(accessory.UUID) || []).at(-1);
  if (newest && newest.stage !== 'queued') {
    // A Heat in this same request may still want the value replaced here.
    // HAP-NodeJS starts every handler of a request before any of them goes on.
    newest.replaced.push(newest.value);
    Promise.resolve().then(() => { newest.replaced.length = 0; });
    newest.value = value;
    if (newest.stage === 'waiting') startTemperatureWait(platform, accessory, newest);
    return newest.promise;
  }

  const entry = addUnsentTemperature(platform, accessory.UUID, value);
  if (platform._dropWindows.has(accessory.UUID)) {
    decideTemperatureInWindow(platform, accessory, entry);
  } else {
    startTemperatureWait(platform, accessory, entry);
  }
  return entry.promise;
}

function addUnsentTemperature(platform, accessoryUuid, value) {
  const entry = {
    value, replaced: [], stage: 'deciding', timer: null,
    promise: null, resolve: null, reject: null, taken: null, abandon: null
  };
  entry.promise = new Promise((resolve, reject) => {
    entry.resolve = resolve;
    entry.reject = reject;
  });
  entry.taken = new Promise((resolve) => { entry.abandon = resolve; });
  const unsent = platform._unsentTemperatures.get(accessoryUuid);
  if (unsent) unsent.push(entry);
  else platform._unsentTemperatures.set(accessoryUuid, [entry]);
  return entry;
}

function isUnsentAt(platform, accessoryUuid, entry, stage) {
  const unsent = platform._unsentTemperatures.get(accessoryUuid);
  return Boolean(unsent && unsent.includes(entry)) && entry.stage === stage;
}

function removeUnsentTemperature(platform, accessoryUuid, entry) {
  const left = platform._unsentTemperatures.get(accessoryUuid).filter((other) => other !== entry);
  if (left.length) platform._unsentTemperatures.set(accessoryUuid, left);
  else platform._unsentTemperatures.delete(accessoryUuid);
}

// Takes every unsent temperature of the room off the record, oldest first. The
// caller answers them.
function takeUnsentTemperatures(platform, accessoryUuid) {
  const unsent = platform._unsentTemperatures.get(accessoryUuid) || [];
  platform._unsentTemperatures.delete(accessoryUuid);
  unsent.forEach((entry) => {
    clearTimeout(entry.timer);
    entry.abandon();
  });
  return unsent;
}

function startTemperatureWait(platform, accessory, entry) {
  entry.stage = 'waiting';
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => sendTemperature(platform, accessory, entry), SLIDER_DEBOUNCE_MS);
}

async function sendTemperature(platform, accessory, entry) {
  if (!isUnsentAt(platform, accessory.UUID, entry, 'waiting')) return;
  entry.stage = 'queued';
  let started = false;
  // Takes it off the record, just before it is acted on. False when a mode or
  // shutdown() took it first, and so answers its callers.
  const claim = () => {
    if (!isUnsentAt(platform, accessory.UUID, entry, 'queued')) return false;
    removeUnsentTemperature(platform, accessory.UUID, entry);
    started = true;
    return true;
  };
  try {
    await enqueueAccessoryWrite(platform, accessory, () => {
      // This must not wait for a mode that took it, which is queued behind it.
      if (!isUnsentAt(platform, accessory.UUID, entry, 'queued')) return undefined;
      if (platform.holdMode !== 'timed') return sendTemperatureAlone(platform, accessory, entry, claim);
      claim();
      return sendOverride(platform, accessory, entry.value);
    });
    if (started) entry.resolve();
  } catch (err) {
    platform.log.error('Set TargetTemperature for %s failed: %s', accessory.displayName, err.message);
    entry.reject(asHapStatusError(err));
  }
}

// ---------------------------------------------------------------------------
// Off wins over a temperature sent with it, and in permanent mode so does Auto.
// HomeKit delivers the two as separate writes, in either order, and a temperature
// that reaches Warmup second turns an Off room back on, or holds a room that was
// put on its schedule. The mode is sent at once; the temperature is the one
// dropped.
// ---------------------------------------------------------------------------

// Drops every temperature not yet sent to this room, and opens the window in
// which a later one is dropped too. `write` is the write of `mode`.
function openDropWindow(platform, accessory, mode, write) {
  const key = accessory.UUID;
  const previous = platform._dropWindows.get(key);
  if (previous) clearTimeout(previous.timer);
  const dropWindow = {
    mode,
    write,
    timer: setTimeout(() => platform._dropWindows.delete(key), SLIDER_DEBOUNCE_MS)
  };
  platform._dropWindows.set(key, dropWindow);

  takeUnsentTemperatures(platform, key)
    .forEach((entry) => dropTemperature(platform, accessory, entry, dropWindow));
}

// A later Heat ends the window, as does a later Auto before it opens its own: a
// temperature sent with either one does not belong to the earlier mode.
function cancelDropWindow(platform, accessory) {
  const dropWindow = platform._dropWindows.get(accessory.UUID);
  if (!dropWindow) return;
  clearTimeout(dropWindow.timer);
  platform._dropWindows.delete(accessory.UUID);
}

async function decideTemperatureInWindow(platform, accessory, entry) {
  // HAP-NodeJS starts every handler of one request before any of them goes on,
  // so a mode sent with this temperature has ended or replaced the window by
  // now, even when it is listed second.
  await null;
  if (!isUnsentAt(platform, accessory.UUID, entry, 'deciding')) return;
  const dropWindow = platform._dropWindows.get(accessory.UUID);
  if (!dropWindow) {
    startTemperatureWait(platform, accessory, entry);
    return;
  }
  removeUnsentTemperature(platform, accessory.UUID, entry);
  dropTemperature(platform, accessory, entry, dropWindow);
}

// For an entry already off the record: it is never sent, and its callers get the
// result of the mode that dropped it.
function dropTemperature(platform, accessory, entry, dropWindow) {
  platform.log.debug(`Dropped TargetTemperature for %s → %s°: ${dropWindow.mode} wins`,
    accessory.displayName, entry.value);
  answerWith(entry, dropWindow.write);
}

// Settles the callers of an entry with the result of another write.
function answerWith(entry, write) {
  write.then(() => entry.resolve(), (err) => entry.reject(asHapStatusError(err)));
}

async function handleChildLockSet(platform, accessory, value) {
  // HomeKit LockTargetState: UNSECURED=0, SECURED=1.
  const wantsLocked = value === Characteristic.LockTargetState.SECURED;
  platform.log.debug('Set ChildLock for %s → %s', accessory.displayName, wantsLocked ? 'locked' : 'unlocked');
  if (!platform.thermostats) throw notReadyError();
  try {
    await enqueueAccessoryWrite(platform, accessory, () =>
      platform.thermostats.setRoomChildLock(accessory.context.roomId, wantsLocked));
    // Optimistically update CurrentState to match Target — the next poll
    // will correct it if the device didn't actually accept.
    const lockService = accessory.getService(Service.LockMechanism);
    if (lockService) {
      lockService.getCharacteristic(Characteristic.LockCurrentState).updateValue(
        wantsLocked
          ? Characteristic.LockCurrentState.SECURED
          : Characteristic.LockCurrentState.UNSECURED
      );
    }
  } catch (err) {
    platform.log.error('Set ChildLock for %s failed: %s', accessory.displayName, err.message);
    throw asHapStatusError(err);
  }
}

// ---------------------------------------------------------------------------
// The Screen light: the standby screen brightness in ten steps. It is no mode,
// so it leaves the room's record of modes alone and never reads the room first.
// ---------------------------------------------------------------------------

// `change` is { on } or { percent }. On and a brightness sent together, and the
// values of a drag, gather through the slider's wait and make one write. Off, or
// 0 %, wins only over what came in the same request: a later one replaces it.
function handleScreenSet(platform, accessory, change) {
  platform.log.debug('Set Screen for %s → %o', accessory.displayName, change);
  if (!platform.thermostats) return Promise.reject(notReadyError());

  const key = screenKey(accessory.UUID);
  let entry = platform._unsentScreens.get(key);
  if (!entry) {
    entry = { change: {} };
    entry.promise = new Promise((resolve, reject) => Object.assign(entry, { resolve, reject }));
    platform._unsentScreens.set(key, entry);
  }
  // One request is what HomeKit asks in one synchronous step.
  const step = currentStep(platform);
  const dark = entry.change.on === false || entry.change.percent === 0;
  if (dark && entry.step !== step) entry.change = {};
  entry.step = step;
  Object.assign(entry.change, change);
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => sendScreen(platform, accessory, entry), SLIDER_DEBOUNCE_MS);
  return entry.promise;
}

// Takes its turn in the room's queue, but counts as a write to the light only:
// the room's readings and the holds they show are left as they are.
async function sendScreen(platform, accessory, entry) {
  const key = screenKey(accessory.UUID);
  platform._unsentScreens.delete(key);
  try {
    await enqueueAccessoryWrite(platform, accessory,
      () => writeScreen(platform, accessory, entry.change), { mark: key });
    entry.resolve();
  } catch (err) {
    platform.log.error('Set Screen for %s failed: %s', accessory.displayName, err.message);
    entry.reject(asHapStatusError(err));
  }
}

// At its turn. Off wins over a brightness sent with it; On alone returns to the
// last level above 0. Any brightness above 0 % is sent as a level above 0.
async function writeScreen(platform, accessory, { on, percent }) {
  let level;
  if (on === false) level = 0;
  else if (percent !== undefined) level = percent > 0 ? Math.max(1, Math.round(percent / 10)) : 0;
  else level = accessory.context.screenLevel || DEFAULT_SCREEN_LEVEL;

  await writeStandbyLevel(platform, accessory, level);
  // This level stands: a configured one that failed is not tried again over it.
  const { standby } = platform.screenLevels;
  if (standby.level !== undefined) rememberLevel(platform, accessory, standby);
}

// Sends a standby level, and keeps one above 0 for On.
async function writeStandbyLevel(platform, accessory, level) {
  await platform.thermostats.setRoomStandbyBrightness(accessory.context.roomId, level);
  if (level > 0) accessory.context.screenLevel = level;
}

// ---------------------------------------------------------------------------
// The two screen levels of config.json. Each is sent to a room once, and again
// only when the setting changes, so that a level set later on a thermostat or
// from the light stays.
// ---------------------------------------------------------------------------

// `accepted` names where a tile keeps the level dealt with for its room, and
// `mark` the entry among the rooms' writes that sending one counts against.
// Standby is what the Screen light shows, so it shares the light's entry.
const IN_USE_LEVEL = {
  key: 'screenLevelInUse',
  min: 1,
  accepted: 'acceptedLevelInUse',
  mark: inUseKey,
  write: (platform, accessory, level) =>
    platform.thermostats.setRoomInUseBrightness(accessory.context.roomId, level)
};
const STANDBY_LEVEL = {
  key: 'screenLevelStandby',
  min: 0,
  accepted: 'acceptedLevelStandby',
  mark: screenKey,
  write: writeStandbyLevel
};

// A setting as config.json has it: with `level` to send, or `empty` when the key
// is missing, null or blank text. Anything else is warned about and gets neither,
// so nothing is sent and nothing forgotten.
function screenLevelFrom(config, setting, log) {
  const value = config[setting.key];
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) {
    return { ...setting, empty: true };
  }
  if (Number.isInteger(value) && value >= setting.min && value <= MAX_SCREEN_LEVEL) {
    return { ...setting, level: value };
  }
  log.warn(`${setting.key} ${JSON.stringify(value)} is not a level: it takes a whole number from `
    + `${setting.min} to ${MAX_SCREEN_LEVEL}, or nothing. Nothing is sent for it.`);
  return setting;
}

function isLevelDue(accessory, { accepted, level }) {
  return level !== undefined && accessory.context[accepted] !== level;
}

// Sends these rooms the levels due to them. A room without a thermostat has no
// screen.
function sendScreenLevels(platform, rooms) {
  rooms.filter((room) => room.hasThermostat !== false).forEach((room) => {
    const accessory = platform.accessories.get(uuidForRoom(room.roomId));
    if (!accessory) return;
    Object.values(platform.screenLevels)
      .filter((setting) => isLevelDue(accessory, setting))
      .forEach((setting) => sendScreenLevel(platform, accessory, setting));
  });
}

// One level to one room, at its turn in the room's queue. It is no mode: nothing
// is read first and none is recorded.
async function sendScreenLevel(platform, accessory, setting) {
  const { key, level } = setting;
  try {
    await enqueueAccessoryWrite(platform, accessory, async () => {
      // Not sent while stopping, to a room that has gone, or when no longer due.
      if (platform._stopped || platform.accessories.get(accessory.UUID) !== accessory
        || !isLevelDue(accessory, setting)) return;
      forgetLevel(platform, accessory, setting);
      await setting.write(platform, accessory, level);
      rememberLevel(platform, accessory, setting);
      platform.log.info('%s: %s %s sent', accessory.displayName, key, level);
    }, { mark: setting.mark(accessory.UUID) });
  } catch (err) {
    platform.log.warn('%s: %s %s failed: %s. It is tried again at the next start of Homebridge.',
      accessory.displayName, key, level, err.message);
  }
}

// After a failed send nobody knows what the screen has, so the level being
// replaced is forgotten before the new one goes out. Saved at once, for a power
// cut: whatever the setting then holds at the next start is sent.
function forgetLevel(platform, accessory, { accepted }) {
  if (accessory.context[accepted] === undefined) return;
  delete accessory.context[accepted];
  platform.api.updatePlatformAccessories([accessory]);
}

// Saved at once: Homebridge otherwise keeps a tile's context only over a normal
// stop, and after a power cut the level would be sent again.
function rememberLevel(platform, accessory, { accepted, level }) {
  if (accessory.context[accepted] === level) return;
  accessory.context[accepted] = level;
  if (platform.accessories.get(accessory.UUID) === accessory) {
    platform.api.updatePlatformAccessories([accessory]);
  }
}

// Has the set of rooms changed since the last reconcile? Compares live room
// UUIDs against the room accessories we hold, ignoring the location-mode
// switches (they are keyed by location, not room, and are managed separately).
//
// Deliberately compares identity only, not names: `reconcileAccessories`
// overwrites `displayName` from Warmup, so treating a rename as a change
// would let a poll-rate loop fight a user's rename in Apple Home every
// `refresh` seconds. A rename still lands on the next restart, as before.
function roomSetChanged(platform, rooms) {
  const live = new Set(rooms.map((room) => uuidForRoom(room.roomId)));
  let known = 0;
  for (const [accUuid, accessory] of platform.accessories) {
    if (isLocationAccessory(accessory)) continue;
    if (!live.has(accUuid)) return true;  // a room went away
    known++;
  }
  return known !== live.size;             // a room appeared
}

// Serialize the cloud writes belonging to one accessory.
//
// Two writes for the same room can otherwise be in flight at once — a
// temperature is off the record once its request starts, so a second slider
// adjustment made during the first round trip starts a second request, and a
// mode tap can race a slider drag freely. If the responses arrive out of
// order the device obeys the older one, the next poll reads that back, and
// the user's change is silently lost with no error anywhere.
// `mark` is the entry among the rooms' writes that it counts against.
function enqueueAccessoryWrite(platform, accessory, task, { off = false, mark = accessory.UUID } = {}) {
  const settled = markWrite(platform, mark);
  return new Promise((resolve, reject) => {
    currentStep(platform).changes.push({ key: accessory.UUID, task, off, settled, resolve, reject });
  });
}

// A switch write takes a turn in every room's queue, and counts as a write to
// every room and to both switch tiles.
function enqueueSwitchWrite(platform, spec, on) {
  const rooms = [...platform.accessories.values()].filter((accessory) => !isLocationAccessory(accessory));
  const keys = rooms.map((accessory) => accessory.UUID);
  const marks = [...keys, SWITCH_TILES].map((key) => markWrite(platform, key));
  return new Promise((resolve, reject) => {
    const turn = { on, keys, accepted: false, resolve, reject };
    turn.settled = () => marks.forEach((settled) => settled());
    turn.run = async () => { turn.accepted = await writeSwitch(platform, spec, on, rooms); };
    currentStep(platform).switches.push(turn);
  });
}

// Puts a write that is waiting or running on the record, at once. Returns what
// takes it off again.
function markWrite(platform, key) {
  let writes = platform._roomWrites.get(key);
  if (!writes) {
    writes = { pending: 0, settledAt: -Infinity };
    platform._roomWrites.set(key, writes);
  }
  writes.pending++;
  return () => {
    writes.pending--;
    writes.settledAt = performance.now();
    scheduleRefresh(platform);
  };
}

// HomeKit's handlers for one request all run in one synchronous step, also across
// accessories, so what is asked in a step joins the queues together, at its end.
function currentStep(platform) {
  if (!platform._step) {
    platform._step = { switches: [], changes: [] };
    Promise.resolve().then(() => joinQueues(platform));
  }
  return platform._step;
}

// The switches of a step go first, one going off before one going on, then the
// changes to rooms in the order asked.
function joinQueues(platform) {
  const { switches, changes } = platform._step;
  platform._step = null;

  switches.sort((one, other) => Number(one.on) - Number(other.on));
  switches.forEach((turn) => {
    const before = turn.keys.map((key) => platform._writeChains.get(key));
    joinQueue(platform, turn.keys, Promise.all(before).then(turn.run), turn);
  });

  const goingOn = switches.filter((turn) => turn.on);
  changes.forEach((change) => {
    // A room's Off asked along with a switch going on is not sent once Warmup
    // has accepted the switch: the room is shown as Off already.
    const task = change.off && goingOn.length
      ? () => (goingOn.some((turn) => turn.accepted) ? undefined : change.task())
      : change.task;
    const previous = platform._writeChains.get(change.key) || Promise.resolve();
    // Run `task` whichever way the previous write settled — one failure must
    // not strand every subsequent write for that accessory.
    joinQueue(platform, [change.key], previous.then(task, task), change);
  });
}

// Makes `written` the latest write of these queues, and answers its caller.
function joinQueue(platform, keys, written, { settled, resolve, reject }) {
  // Attached first, so the room's record is up to date by the time the next write
  // starts and HomeKit is answered. A failed write counts too: it may have landed.
  written.then(settled, settled);

  // The stored tail is only a sequencer, so swallow rejections on it; an
  // unhandled one would take Homebridge down. Callers still see the real
  // outcome through `resolve` and `reject`.
  const tail = written.catch(() => {});
  keys.forEach((key) => platform._writeChains.set(key, tail));
  written.then(resolve, reject);
}

// ---------------------------------------------------------------------------
// Reading back after a write. HomeKit is answered by the write itself; the
// read follows on its own timer and only updates what is shown.
// ---------------------------------------------------------------------------

// Trailing edge: each settled write restarts both waits.
function scheduleRefresh(platform) {
  if (platform._stopped) return;
  platform._refreshTimers.forEach(clearTimeout);
  // The new timers replace a refresh still waiting for a read to end.
  platform._refreshDue = false;
  platform._refreshTimers = [REFRESH_AFTER_WRITE_MS, SECOND_REFRESH_AFTER_WRITE_MS]
    .map((delay) => setTimeout(() => refreshAfterWrite(platform), delay));
}

function refreshAfterWrite(platform) {
  // A write still waiting or running asks again when it settles, so a burst of
  // writes costs one read.
  if ([...platform.accessories.keys()].some((id) => hasPendingWrite(platform, id))) return;
  if (platform._pollInFlight) {
    platform._refreshDue = true;
    return;
  }
  platform.readAndPush();
}

// An unsent temperature or screen change counts: it was asked for and may still
// be sent.
function hasPendingWrite(platform, key) {
  const writes = platform._roomWrites.get(key);
  return Boolean(writes && writes.pending > 0) ||
    platform._unsentTemperatures.has(key) || platform._unsentScreens.has(key);
}

// Too old to show: a write to the room is waiting or running, or this reading was
// requested before the latest one settled, or too soon after it. Both times are
// from performance.now(), which a change to the host's clock does not move.
function isStaleReading(platform, accessoryUuid, requestedAt) {
  const writes = platform._roomWrites.get(accessoryUuid);
  return hasPendingWrite(platform, accessoryUuid) ||
    Boolean(writes && requestedAt - writes.settledAt < STALE_AFTER_WRITE_MS);
}

// `holdMode` from config.json: absent or empty means permanent, and so does a
// word that is not one of the two, with a warning.
function holdModeFrom(value, log) {
  if (value === undefined || value === null) return 'permanent';
  if (typeof value === 'string') {
    const word = value.trim().toLowerCase();
    if (word === '') return 'permanent';
    if (HOLD_MODES.includes(word)) return word;
  }
  log.warn(`holdMode ${JSON.stringify(value)} is not recognised: the two values are `
    + '"permanent" and "timed". Using "permanent".');
  return 'permanent';
}

// HomeKit's °C to the tenths that readings and the decision use.
function toTenths(celsius) {
  return Math.round(celsius * 10);
}

// Map a Warmup error to an HAP status code. Coarse but better than the
// generic "Service Communication Failure" that a plain Error produces.
function asHapStatusError(err) {
  const msg = err && err.message ? err.message : '';
  if (msg.startsWith('Warmup network error') || msg.includes('aborted') || msg.includes('timeout')) {
    return new HapStatusError(HAPStatus.OPERATION_TIMED_OUT);
  }
  if (msg.startsWith('Warmup HTTP 4')) {
    return new HapStatusError(HAPStatus.INSUFFICIENT_AUTHORIZATION);
  }
  return new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
}

// No start has succeeded (Warmup unreachable, bad credentials, etc.) — HAP
// throws a "Not Responding" pill rather than a silent no-op, which would let
// HomeKit believe a Set succeeded when it didn't even leave the host.
function notReadyError() {
  return new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
}

// ---------------------------------------------------------------------------
// Location-wide modes (M6 batch 4 — v3.6.0)
//
// One synthetic Switch accessory per location-mode (Vacation, Frost). State
// is reflected from `room.runMode`: if any room reports `holiday` or
// `anti_frost`, the corresponding switch shows ON.
// ---------------------------------------------------------------------------

const LOCATION_SWITCHES = [
  {
    kind: 'vacation',
    displayName: 'Vacation Mode',
    runModeSignal: 'holiday',
    description: 'Holiday mode — frost-low setpoint for a year. Cancel via the switch or the Warmup app.',
    disabledBy: 'disableVacationSwitch',
    // The mode a write leaves every room in; only Warmup knows what each returns
    // to after a holiday.
    modeAfter: { on: 'holiday', off: null },
    enable: (thermostats) => thermostats.setLocationHoliday(),
    disable: (thermostats) => thermostats.clearLocationHoliday()
  },
  {
    kind: 'frost',
    displayName: 'Frost Protection',
    runModeSignal: 'anti_frost',
    description: 'Frost protection — minimum heating to prevent freezing.',
    disabledBy: 'disableFrostSwitch',
    modeAfter: { on: 'anti_frost', off: 'schedule' },
    enable: (thermostats) => thermostats.setLocationFrost(),
    disable: (thermostats) => thermostats.clearLocationFrost()
  }
];

function activeLocationSwitches(platform) {
  return LOCATION_SWITCHES.filter((spec) => !platform[spec.disabledBy]);
}

function isLocationAccessory(accessory) {
  return accessory && accessory.context && LOCATION_SWITCHES.some((s) => s.kind === accessory.context.kind);
}

function ensureLocationSwitch(platform, locId, spec) {
  const accessoryUuid = uuid.generate(`warmup4ie:${spec.kind}:${locId}`);
  let accessory = platform.accessories.get(accessoryUuid);
  const isNew = !accessory;
  if (!accessory) {
    accessory = new PlatformAccessoryCtor(spec.displayName, accessoryUuid);
    platform.accessories.set(accessoryUuid, accessory);
  }

  const info = accessory.getService(Service.AccessoryInformation) || accessory.addService(Service.AccessoryInformation);
  info
    .setCharacteristic(Characteristic.Manufacturer, 'Warmup')
    .setCharacteristic(Characteristic.Model, 'Location Mode')
    .setCharacteristic(Characteristic.SerialNumber, `warmup4ie-${spec.kind}-${locId}`)
    .setCharacteristic(Characteristic.FirmwareRevision, PLUGIN_VERSION);

  if (!accessory.getService(Service.Switch)) {
    accessory.addService(Service.Switch, spec.displayName);
  }

  accessory.context.kind = spec.kind;
  accessory.context.locId = locId;
  bindHandlers(platform, accessory);

  if (isNew) {
    platform.log.info('Adding %s switch', spec.displayName);
    platform.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, [accessory]);
  } else {
    platform.api.updatePlatformAccessories([accessory]);
  }
}

function removeStaleLocationAccessories(platform, currentLocId, enabledSpecs) {
  const enabledKinds = new Set(enabledSpecs.map((s) => s.kind));
  const stale = [];
  for (const [accUuid, accessory] of platform.accessories) {
    if (!isLocationAccessory(accessory)) continue;
    const isWrongLocation = String(accessory.context.locId) !== String(currentLocId);
    const isDisabledKind = !enabledKinds.has(accessory.context.kind);
    if (!isWrongLocation && !isDisabledKind) continue;

    platform.log.info(
      'Removing %s location accessory: %s',
      isDisabledKind ? 'disabled' : 'stale',
      accessory.displayName
    );
    stale.push(accessory);
    platform.accessories.delete(accUuid);
    platform._writeChains.delete(accUuid);
  }

  if (stale.length) {
    platform.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, stale);
  }
}

async function handleLocationSwitchSet(platform, spec, value) {
  platform.log.debug('Set %s → %s', spec.displayName, value);
  if (!platform.thermostats) throw notReadyError();
  try {
    await enqueueSwitchWrite(platform, spec, Boolean(value));
  } catch (err) {
    platform.log.error('Set %s failed: %s', spec.displayName, err.message);
    throw asHapStatusError(err);
  }
}

// A switch's write at its turn. It ends by naming the mode each room was left
// in, and returns whether Warmup accepted it.
async function writeSwitch(platform, spec, on, rooms) {
  // Turning Frost Protection off resumes the schedule of the whole house, which
  // ends every hold, so it is not sent for nothing.
  if (spec.kind === 'frost' && !on && !(await mayBeInFrost(platform, rooms))) return false;

  let accepted = false;
  try {
    accepted = !answeredFalse(await (on ? spec.enable : spec.disable)(platform.thermostats));
    if (!accepted) {
      platform.log.warn('%s: Warmup answered false to the change, so it is not known whether it was made',
        spec.displayName);
    }
  } finally {
    const mode = accepted ? spec.modeAfter[on ? 'on' : 'off'] : null;
    rooms.forEach((accessory) => recordMode(platform, accessory.UUID, mode));
  }
  return accepted;
}

// Whether Frost Protection off has anything to end. Each room is judged by the
// plugin's own write while that is under 15 s old, and otherwise by a new
// reading, or while Homebridge stops by the last reading shown.
async function mayBeInFrost(platform, rooms) {
  const written = rooms.map((accessory) => recentMode(platform, accessory.UUID));
  if (written.includes('anti_frost')) return true;
  if (written.length && written.every(Boolean)) return false;

  const unwritten = rooms.filter((accessory) => !recentMode(platform, accessory.UUID));
  const reading = await readForDecision(platform,
    Math.max(-Infinity, ...unwritten.map((accessory) => readableFrom(platform, accessory.UUID))));
  let seen;
  if (reading) {
    if (!reading.rooms.length) throw new Error('Warmup reports no rooms, so nothing was sent');
    reading.rooms.forEach((room) => rememberHold(platform, room, reading.requestedAt));
    seen = reading.rooms.map((room) => ({ key: uuidForRoom(room.roomId), runMode: room.runMode }));
  } else {
    // Homebridge is stopping.
    seen = rooms.map((accessory) => ({ key: accessory.UUID, runMode: accessory.context.room?.runMode }));
  }

  const modes = seen.map(({ key, runMode }) => recentMode(platform, key) || runMode);
  // With no mode at all there is nothing to go by. A room without one, next to
  // rooms with one, is no reason to end every hold in the house.
  if (modes.includes('anti_frost') || !modes.some(Boolean)) return true;
  // In case Warmup has another name for it: until a reading has shown the one the
  // plugin knows, a Frost Protection on that Warmup accepted counts for as long
  // as it is the plugin's last write to a room.
  return !platform._frostSeen
    && seen.some(({ key }) => platform._lastModes.get(key)?.mode === 'anti_frost');
}

// Reflect actual location-mode state on the Switch characteristics. If any
// room is in `holiday`/`anti_frost`, the corresponding switch is ON.
function pushLocationSwitchStates(platform, requestedAt) {
  // Guard once, up front: the old code checked `platform.thermostats` on the
  // first line and then dereferenced `._locId` unguarded on the next.
  if (!platform.thermostats || platform.thermostats._locId == null) return;
  // Only a switch's own write makes a reading too old for the switch tiles: a
  // room being changed must not freeze them.
  if (isStaleReading(platform, SWITCH_TILES, requestedAt)) return;
  const locId = platform.thermostats._locId;
  const rooms = platform.thermostats.room || [];
  LOCATION_SWITCHES.forEach((spec) => {
    const accessoryUuid = uuid.generate(`warmup4ie:${spec.kind}:${locId}`);
    const accessory = platform.accessories.get(accessoryUuid);
    if (!accessory) return;
    const sw = accessory.getService(Service.Switch);
    if (!sw) return;
    const active = rooms.some((r) => r && r.runMode === spec.runModeSignal);
    sw.getCharacteristic(Characteristic.On).updateValue(active);
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function boundedInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function hasRequiredConfig(platform) {
  return typeof platform.username === 'string' &&
    platform.username.trim().length > 0 &&
    typeof platform.password === 'string' &&
    platform.password.length > 0;
}

// Push a numeric characteristic only when the value is actually a finite
// number. Warmup can omit temperature fields entirely (a Room with no paired
// thermostat has an empty `thermostat4ies`), and HAP rejects NaN/Infinity —
// a rejected write leaves the accessory unusable in HomeKit.
function updateIfFinite(service, characteristic, value) {
  if (!Number.isFinite(value)) return;
  service.getCharacteristic(characteristic).updateValue(value);
}

// Warmup's API can return targetTemp below the device's configured minimum
// (e.g. just after switching modes); HomeKit rejects values out of the
// characteristic's [minTemp, maxTemp] range, so clamp.
//
// Returns `null` when Warmup reports no target. Clamping an absent target
// up to minTemp would put a confident "5 °C" on the tile that the device
// never reported, and an inverted range (minTemp > maxTemp) would clamp a
// perfectly good 21 °C up to 30 °C — so only clamp against a sane floor.
function effectiveTargetTemp(room) {
  const target = room.targetTemp;
  if (target === null || target === undefined) return null;
  const min = room.minTemp;
  if (!Number.isFinite(min) || (Number.isFinite(room.maxTemp) && min > room.maxTemp)) return target;
  return target > min ? target : min;
}

// The target temperature a tile shows, in tenths of °C. For an Off room in
// `permanent` mode it is what Heat would hold, by the same decision. Otherwise,
// and with nothing to hold, it is what effectiveTargetTemp makes of Warmup's
// target. It is only shown: nothing is sent or remembered for it.
function tileTargetTemp(platform, accessory, room) {
  if (platform.holdMode === 'permanent' && room.runMode === 'off') {
    const heat = decide('heat', [], roomFor(accessory, room, room.runMode));
    if (heat.write === 'hold') return heat.temperature;
  }
  return effectiveTargetTemp(room);
}

// Say, once at startup, what each Thermostat's Current reading actually is.
//
// It is air temperature on air-configured devices and floor temperature on
// floor-configured ones, and HomeKit gives no way to label a characteristic's
// value — so before v3.13 users had to work out their own sensor mode from
// the device or the MyHeating app in order to set `disableAirSensor`
// sensibly. `heatingTarget` makes it knowable, so we simply tell them.
function logSensorModes(platform, rooms) {
  const known = rooms.filter((r) => r.heatingTarget);
  if (!known.length) return;  // older payloads: say nothing rather than guess

  const byMode = new Map();
  known.forEach((r) => {
    const list = byMode.get(r.heatingTarget) || [];
    list.push(r.roomName);
    byMode.set(r.heatingTarget, list);
  });
  for (const [mode, names] of byMode) {
    platform.log.info(
      'Thermostat temperature is the %s reading for: %s', mode, names.join(', ')
    );
  }

  // An air-mode device's air sensor duplicates its Thermostat exactly. Worth
  // one line, because the alternative is a user staring at two identical
  // numbers wondering which is which.
  const redundant = known.filter((r) => r.heatingTarget === 'air' && secondaryReadingLabel(r) === 'Air');
  if (!platform.disableAirSensor && redundant.length) {
    platform.log.info(
      'The separate Air tile duplicates the Thermostat reading for %s room(s) — set "disableAirSensor": true to hide it',
      redundant.length
    );
  }
}

// The reading the Thermostat is *not* showing, in tenths of °C.
//
// `secondaryTemp` is the device's own "other" reading and is already
// sentinel-filtered by the client, so it is null when no second probe is
// fitted. Falling back to `airTemp` preserves the pre-v3.13 behaviour exactly
// for the overwhelming majority of installs, which have one probe.
function secondaryReading(room) {
  return room.secondaryTemp !== null && room.secondaryTemp !== undefined
    ? room.secondaryTemp
    : room.airTemp;
}

// Presentation label for that reading, from the device's own word for it.
// Warmup sends lowercase `air` / `floor`; anything unrecognised falls back to
// "Air", which is what this tile has always been called.
function secondaryReadingLabel(room) {
  const raw = room.secondaryTemp !== null && room.secondaryTemp !== undefined
    ? room.secondaryLabel
    : null;
  if (typeof raw !== 'string' || !raw.trim()) return 'Air';
  const word = raw.trim().toLowerCase();
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// Convert a Warmup temperature (tenths of °C) to °C for HomeKit, mapping a
// genuinely absent reading to NaN so `updateIfFinite` skips the write.
// Necessary because `Number(null)` is 0, not NaN — a nullable field coming
// back null would otherwise render in HomeKit as a real 0 °C.
function toCelsius(value) {
  if (value === null || value === undefined) return NaN;
  return Number(value) / 10;
}

// Remove a v3.10.3-era thermo→tempService link if the cached accessory
// still carries it, with a defensive fallback for HAP-NodeJS versions
// that don't expose `removeLinkedService`. Used both when keeping the
// air sensor (to drop the broken link) and when removing the air
// sensor entirely (to avoid dangling refs in `linkedServices`).
function unlinkTempFromThermo(thermo, tempService) {
  if (!thermo || !tempService) return;
  if (typeof thermo.removeLinkedService === 'function') {
    thermo.removeLinkedService(tempService);
  } else if (Array.isArray(thermo.linkedServices)) {
    const idx = thermo.linkedServices.indexOf(tempService);
    if (idx >= 0) thermo.linkedServices.splice(idx, 1);
  }
}

// HAP StatusFault: NO_FAULT (0) | GENERAL_FAULT (1). Surfaces sensor
// disconnects (air or floor probes) so the user gets a visible "fault" badge
// in HomeKit's accessory diagnostics rather than mysterious wrong readings.
function deriveStatusFault(room) {
  const anyFault = room.isFaultAir || room.isFaultFloor1 || room.isFaultFloor2;
  return anyFault ? Characteristic.StatusFault.GENERAL_FAULT : Characteristic.StatusFault.NO_FAULT;
}

// HAP StatusActive: boolean. False = HomeKit shows "Not Responding". Warmup's
// `lastPoll` is minutes since the device last checked in; >20 min = stale.
// If the field is missing (older fork or partial response), we err on the
// side of "active" — better than a stale device showing as Not Responding
// when it's actually fine but the API didn't include lastPoll.
const STALE_LAST_POLL_MIN = 20;
function deriveStatusActive(room) {
  // No thermostat paired to this Room: nothing can report in and nothing
  // will accept a write, so "inactive" is the honest answer. Without this
  // the accessory looks fully functional right up until a control silently
  // fails. Explicit `=== false` so rooms from before the flag existed
  // (cached, or synthetic in tests) keep the old behaviour.
  if (room.hasThermostat === false) return false;
  if (typeof room.lastPoll !== 'number') return true;
  return room.lastPoll <= STALE_LAST_POLL_MIN;
}

function uuidForRoom(roomId) {
  return uuid.generate(`warmup4ie:${roomId}`);
}

// The entry, among the rooms' writes, that stands for a room's Screen light.
function screenKey(accessoryUuid) {
  return `${accessoryUuid} screen`;
}

// The entry that stands for a room's screen level in use.
function inUseKey(accessoryUuid) {
  return `${accessoryUuid} in use`;
}
