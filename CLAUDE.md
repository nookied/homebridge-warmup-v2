# CLAUDE.md — homebridge-warmup4ie-v2

This file is the canonical persistent memory for this project. Any assistant/agent should update this file only; `AGENTS.md` is intentionally just a pointer here to avoid maintaining duplicate project memory.

---

## Agents and working rules

Who does what, and how work is recorded, is in [`.agents/`](.agents/README.md): the [roster](.agents/roster.md), the [working rules](.agents/working-rules.md), the [queue](.agents/queue.md) and each seat's brief. Read the working rules before committing anything: **this repository is public**, so committed text stays professional and working logs stay in the git-ignored `.agents/local/`.

## Project Overview

**npm name:** `homebridge-warmup4ie-v2`
**Type:** Homebridge plugin (Node.js, CommonJS)
**Purpose:** Expose Warmup Wi-Fi underfloor-heating thermostats as HomeKit Thermostat accessories. Supports the entire smart-thermostat range that pairs with my.warmup.com / the MyHeating app: 4iE (legacy), 6iE, 7iE Smart Matter, Element Wi-Fi, Terra Wi-Fi, and rebadged OEM units (Laticrete, Rointe, Porcelanosa, Equus, Savant). The "4ie" in the package name is historical — when the plugin was authored in 2019, the 4iE was Warmup's only smart thermostat.
**Repo:** [`https://github.com/nookied/homebridge-warmup-v2`](https://github.com/nookied/homebridge-warmup-v2) — **maintained fork**, published to npm under a distinct name (the GitHub repo was renamed from `homebridge-warmup4ie-v2` → `homebridge-warmup-v2` in v3.10.2; the npm package name is unchanged)
**Original (abandoned reference):** [NorthernMan54/homebridge-warmup4ie](https://github.com/NorthernMan54/homebridge-warmup4ie) — broke at 0.1.0 in Dec 2024 and never fixed; do not pull from or push to it
**License:** Apache-2.0 (preserved from original; LICENSE file added in 2.0.0)
**Status:** **Homebridge Verified** since 2026-08-30 ([homebridge/plugins#1195](https://github.com/homebridge/plugins/issues/1195)) — listed in that repo's `verified-plugins.json`, badge in the README. The 11 requirements in ROADMAP's gap-analysis table are now the standard this plugin is held to, not a checklist it once passed: dropping `config.schema.json`, adding analytics, or writing outside `api.user.storagePath()` would be a regression against the badge, not a preference.
**Current version:** **4.0.0** (a temperature set in HomeKit is held by default, `holdMode: "timed"` keeps the 3.x behaviour, plus an optional Screen light and two screen brightness settings. Released without a beta or the remaining host checks ([decisions 36 and 37](.agents/decisions.md)); the CHANGELOG lists what has not been seen.) Previous: **3.13.2** (attribution and doc-accuracy release; no functional change beyond one log level. Adds `NOTICE` and per-file provenance headers on `src/index.js` and `src/lib/warmup4ie.js`, now that leaving the GitHub fork network removed the only place GitHub itself stated the lineage; README credits what NorthernMan54 actually contributed, and adds simont77 and jondarrer, who were missing. Fixes three places — `config.schema.json`, the README config table, an `src/index.js` comment — that still told users `disableHistory` saves ~65 MB by avoiding `googleapis`, which 3.13.1 had already removed for everyone; **no figure is quoted now**, because none has been measured since, and `QA_TESTS.md` says to record one if anyone does. `loadFakeGatoHistory()` warns instead of whispering at debug when the bundled copy fails to load. 164 offline tests. Published 2026-08-30.) Previous: **3.13.1** (vendored `fakegato-history` with the Google Drive backend removed, so `googleapis` and its 93 transitive packages are gone: install 228 MB → 356 kB, one runtime dependency (`debug`), child-bridge RSS ~170 MB → 109.6 MB measured on a Pi 5. The copy is guarded by `test/unit/vendored-fakegato.test.js` — `eslint.config.mjs` ignores `src/vendor/` and `platform-state.test.js` mocks the module, so nothing else in CI would notice a broken copy, and `loadFakeGatoHistory()` failed silently by design — corrected in 3.13.2, it warns now. Homebridge Verified badge added to the README. 163 offline tests; live-tested. Published 2026-08-30.) Previous: **3.13.0** (ROADMAP M8 — the secondary temperature tile now shows the reading the Thermostat is *not* showing, named from the device's own `secondaryLabel`, so an air-mode device with a floor probe gets a "<room> Floor" tile. Backwards-compatible: with one probe `secondaryTemp` is null, the value falls back to `airTemp` and the label stays "Air". The `900` no-probe sentinel is filtered from probe fields but deliberately not from `currentTemp`, where 90 °C would be alarming but legitimate. `logSensorModes()` states each Thermostat's sensor mode at startup. Live-tested; 158 tests. Published 2026-08-28.) Major v3 milestones: 3.0 GraphQL + per-room Off, 3.1 dynamic platform / Verified-eligible, 3.2 fakegato history, 3.3 sensor faults + runMode polish, 3.4 real heating signal + offline detection + override countdown, 3.5 Eve energy graphs + device firmware, 3.6 Vacation/Frost switches, 3.7 child lock, 3.8 validation polish, 3.9 review-pass correctness fixes, 3.9.1 HAP version hotfix, 3.10 feature toggles, 3.10.1 service-order tweak (failed to publish), 3.10.2 GitHub-URL fix + service-order tweak (turned out to be a no-op visually), 3.10.3 link air sensor under thermostat (broke accessory rename), 3.10.4 unlink rollback, 3.11.0 disableAirSensor toggle, 3.12.0 maintenance + adversarial pass (Node range, login errors, null/NaN guards, write serialization, live room discovery, disableHistory), 3.12.1 reliability + docs audit, 3.13.0 labelled secondary reading (M8), 3.13.1 vendored fakegato + Verified badge + vendor guard test, 3.13.2 attribution + stale-rationale fixes. Unreleased changes (if any) on `main` — check `git log v4.0.0..main`.
**Engines:** Homebridge `^1.6.0 || ^2.0.0`; Node `^22.0.0 || ^24.0.0 || ^26.0.0` (raised in 3.12.0 — Node 18/20 are EOL and Homebridge 2.4 itself requires `^22 || ^24 || ^26`; keep this range in step with Homebridge's own `engines`, and mirror it in `.github/workflows/ci.yml`)

### Fork rules

- This is a **maintained fork published to npm under a distinct name** (`homebridge-warmup4ie-v2`). The original (`homebridge-warmup4ie`) is unaffected and still on npm at 0.1.1.
- The HomeKit *platform identifier* in users' `config.json` stays `"platform": "warmup4ie"` for migration compatibility — only the npm package name differs.
- The `upstream` git remote is **intentionally not configured**. Do not re-add it. Do not open PRs against `NorthernMan54/homebridge-warmup4ie`. (It was found configured *and fetched* on 2026-08-30 and removed again — during a release, a stray remote is one mistyped push away from being someone else's problem.)
- **Attribution is load-bearing, and lives in four places:** `LICENSE` (both copyright lines, filled into the Apache appendix — note the original repo never filled in its own), `NOTICE` (ships in the tarball; covers NorthernMan54 and simont77), per-file provenance headers on `src/index.js`, `src/lib/warmup4ie.js` and every vendored file, and the README's intro plus Credits. Keep all four in step. This matters more since the fork banner went away: GitHub no longer states the lineage anywhere, so the repository has to.
- **The GitHub repository is standalone, not a fork.** Detached from `NorthernMan54/homebridge-warmup4ie` on 2026-08-30 via Settings → General → "Leave fork network". GitHub excludes forks from search by default, so the fork banner cost discoverability for a just-Verified plugin while granting only the ability to open PRs upstream — impossible now (that repo is archived) and forbidden by working rule 7 regardless. Stars, issues, releases and tags were retained; `repository.url` did not change, so npm provenance and the trusted-publisher config are untouched. **Do not re-fork it.** Describing the project as a "maintained fork" in prose stays correct and is deliberate: the code does descend from that plugin, and the credit belongs in `LICENSE`, the README and the CHANGELOG rather than in a GitHub UI label.
- CI runs lint + tests + smoke on Node 22/24/26 for every push (`.github/workflows/ci.yml`). Releases are tag-driven: `npm version patch|minor|major && git push --follow-tags` triggers `release.yml`, which publishes to npm with provenance and creates a GitHub Release.
- **`package.json` `repository.url` MUST exactly match the GitHub repo URL** (`https://github.com/nookied/homebridge-warmup-v2.git`). npm's sigstore provenance is strict — a mismatch causes `npm publish` to fail with HTTP 422. We hit this twice during repo renames — see CHANGELOG entries for v2.0.x and v3.10.2.

### What it does

The plugin authenticates against the my.warmup.com cloud via REST `userLogin` (`https://api.warmup.com/apps/app/v1`), then uses the Warmup GraphQL endpoint (`https://apil.warmup.com/graphql`) for all subsequent operations — room enumeration, status polling, and per-room control. Each Warmup "room" becomes one HomeKit Thermostat (+ a paired air-temperature `TemperatureSensor`). Transport is native Node ≥18 `fetch` (no third-party HTTP client).

**Key v3 behaviour:** the `Off` HomeKit action targets a *single* room via the GraphQL `deviceOff(lid, rid)` mutation. v2 (and the upstream original) used a location-wide REST `setModes locMode:"off"` call that turned off all rooms — that's no longer what we do.

## Architecture

```
homebridge-warmup4ie-v2/
├── src/
│   ├── index.js                      Homebridge entry; registerPlatform + dynamic-platform glue
│   │   ├── module.exports(homebridge)        Captures hap.{Service,Characteristic,HapStatusError,HAPStatus,uuid} + platformAccessory
│   │   ├── warmup4iePlatform                 Dynamic platform — registerPlatform(.., true)
│   │   │   ├── configureAccessory(cached)        Stash cached PlatformAccessory in this.accessories Map + bind its handlers
│   │   │   ├── discoverDevices()                 Check the credentials, then attemptStart
│   │   │   ├── attemptStart(failures)            New client: login + fetch rooms → reconcileAccessories
│   │   │   ├── retryStart(err, failures)         Schedules the next attempt, unless the login was refused
│   │   │   ├── reconcileAccessories(rooms)       Diff live vs cached → register/unregister/update deltas
│   │   │   ├── startPolling()                    setInterval(getStatus + reconcile-if-changed + push); skips while a poll is in flight
│   │   │   └── shutdown()                        Clear retry + poll timers + unsent temperatures, end waits (api 'shutdown' event)
│   │   ├── loadFakeGatoHistory()                Deferred fakegato require — skipped entirely by disableHistory
│   │   ├── attachAccessoryServices(p, acc, room) Idempotent service setup (Information/Thermostat/TemperatureSensor/Lock/Screen light)
│   │   ├── bindHandlers(p, acc)                  The .onSet handlers of a tile, for whichever services it has
│   │   ├── pushRoomState(acc, room, tileTarget)  Updates HAP characteristics from a room snapshot
│   │   ├── showScreen(p, room, requestedAt)      Puts a reading's standby brightness on the Screen light
│   │   ├── sendScreenLevels(p, rooms)            The screen levels of config.json, once to each room
│   │   ├── updateAccessoryState(p, room)         Looks up acc by UUID, refreshes context.room + pushRoomState
│   │   ├── handleTargetHeatingCoolingSet         .onSet handler — Off/Heat/Auto switching
│   │   ├── resumeForHeat(p, acc)                 Heat in `timed` mode
│   │   ├── holdForHeat(p, acc)                   Heat in `permanent` mode, with any temperature sent with it
│   │   ├── handleTargetTemperatureSet            .onSet handler — debounced (300 ms trailing edge)
│   │   ├── handleScreenSet(p, acc, change)       .onSet handler of the Screen light, debounced likewise
│   │   ├── writeScreen(p, acc, change)           The level sent, at its turn: 0, the percentage, or the last one above 0
│   │   ├── roomNow(p, acc)                       What a write's turn is judged on: a write under 15 s old, else a reading
│   │   ├── readForDecision(p, notBefore)         The reading decisions are made on, shared by those made together
│   │   ├── sendMode(p, acc, mode, write)         A mode write, recorded by what came of it
│   │   ├── joinQueues(p)                         Puts one step's switches and room changes in the queues, switches first
│   │   ├── writeSwitch(p, spec, on, rooms)       A switch at its turn; records the mode each room was left in
│   │   ├── mayBeInFrost(p, rooms)                Whether Frost Protection off has anything to do
│   │   ├── rememberHold(p, room, requestedAt)    Keeps the temperature of a hold a reading shows
│   │   ├── roomSetChanged(p, rooms)             Cheap add/remove check that gates a poll-tick reconcile
│   │   ├── enqueueAccessoryWrite(p, acc, task)   Serializes cloud writes per accessory (ordering)
│   │   ├── updateIfFinite(svc, char, value)      Skips NaN/Infinity writes — HAP rejects them
│   │   ├── toCelsius(tenths)                     tenths → °C; null → NaN so the write is skipped
│   │   ├── secondaryReading(room)                The reading the Thermostat isn't showing
│   │   ├── secondaryReadingLabel(room)           "Floor"/"Air" from the device's own label
│   │   ├── logSensorModes(platform, rooms)       Startup: says which reading each Thermostat shows
│   │   ├── effectiveTargetTemp(room)             Clamps targetTemp to [minTemp, ∞)
│   │   ├── tileTargetTemp(p, acc, room)          The tile's target: for an `off` room in `permanent` mode, what Heat would hold
│   │   ├── asHapStatusError(err)                 Maps Warmup errors → HAP status codes
│   │   └── uuidForRoom(roomId)                   api.hap.uuid.generate('warmup4ie:' + roomId)
│   │
│   └── lib/
│       ├── warmup4ie.js                      Warmup cloud API client (class Warmup4IE)
│       │   ├── _fetch(url, body, headers)            Generic POST helper, AbortSignal.timeout(20s)
│       │   ├── _rest(body)                            REST POST → status.result success-gate; the error carries errorCode
│       │   ├── _graphql(query, variables)             GraphQL POST → errors[] gate
│       │   ├── _authenticatedGraphQL(q, v)            Re-auth + retry once on token errors
│       │   ├── _isTokenError(err)                     Pattern: HTTP 401, REST code 100/102/103, GraphQL "token"/"auth"
│       │   ├── _login()                               REST `userLogin` → token (only REST endpoint we use)
│       │   ├── _fetchRooms()                          GraphQL `user.owned[].rooms` → normalize → cache
│       │   ├── getStatus()                            Public alias for _fetchRooms
│       │   ├── setRoomAuto(roomId)                    GraphQL deviceProgram(lid, rid)
│       │   ├── setRoomOff(roomId)                     GraphQL deviceOff(lid, rid)  ← per-room hard off
│       │   ├── setTargetTemperature(id, value)        GraphQL deviceOverride(lid, rid, temp×10, minutes)
│       │   ├── setRoomFixed(roomId, value)            GraphQL deviceFixed(lid, rid, temp×10)
│       │   ├── setRoomChildLock(roomId, locked)       GraphQL deviceAdvanced(lid, rid, lock)
│       │   ├── setRoomStandbyBrightness(id, level)    GraphQL deviceAdvanced(lid, rid, brightnessStandby)
│       │   ├── setRoomInUseBrightness(id, level)      GraphQL deviceAdvanced(lid, rid, brightness)
│       │   ├── requireRoomId(roomId)                  The seven per-room calls above refuse without a positive whole-number id
│       │   └── normalizeRoom(r)                       Flattens GraphQL Room+Thermostat4iE into platform shape
│       │
│       ├── hold.js                           Pure `permanent`-mode decision (no HAP types)
│       │   ├── decide(mode, temperatures, room)
│       │   ├── isAboveMinimum(temperature, room)  Whether one sent with Heat, or alone to an Off room, counts
│       │   └── isInRange(temperature, room)
│       ├── state.js                          Pure HeatingCoolingState and countdown derivers (no HAP types)
│       │   ├── deriveCurrentHeatingState(room)
│       │   ├── deriveTargetHeatingState(room)
│       │   ├── startCountdown(minutes, temperature, now)
│       │   └── readCountdown(kept, room, now)         Seconds left on an override
│       ├── metadata.js                       Pure HomeKit metadata/energy derivers
│       │   ├── deriveFirmwareRevision(room, fallback)
│       │   └── deriveTotalConsumption(room)
│       └── hap-compat.js                     HAP-NodeJS Formats/Perms resolution
│           ├── resolveFormats(homebridge)         → modern top-level | legacy static | spec strings
│           └── resolvePerms(homebridge)           → modern top-level | legacy static | spec strings
│
├── test/
│   ├── unit/
│   │   ├── _fetch.test.js                    Generic fetch + _rest + _graphql + _isTokenError
│   │   ├── wire-format.test.js               GraphQL mutation+variables byte-for-byte
│   │   ├── state-derivers.test.js            Truth tables for both derivers, and the countdown
│   │   ├── hold.test.js                      The whole `permanent`-mode table
│   │   ├── firmware-and-energy.test.js       deriveFirmwareRevision + deriveTotalConsumption
│   │   ├── eve-characteristic.test.js        Eve TotalConsumption characteristic definition
│   │   ├── vendored-fakegato.test.js         Vendored fakegato: factory loads, fs round-trip, no Drive
│   │   └── workflows.test.js                 Workflow files: pinned actions, and which job may publish
│   ├── integration/
│   │   ├── bootstrap.test.js                 REST login → GraphQL owned[] → callback
│   │   ├── simulated-warmup.test.js          The simulated Warmup, driven through the real client
│   │   ├── room-id.test.js                   No per-room call is sent without a room id
│   │   ├── failed-start.test.js              Refused changes and retries until a start succeeds
│   │   ├── room-state.test.js                What a write is judged on, and what Heat holds
│   │   ├── random.test.js                    Seeded random runs against the simulated Warmup
│   │   ├── switches.test.js                  The Frost Protection and Vacation switches
│   │   ├── screen.test.js                    The optional Screen light
│   │   ├── screen-levels.test.js             The two screen brightness settings
│   │   ├── countdown.test.js                 The time left on an override, as HomeKit is given it
│   │   ├── poll.test.js                      getStatus refreshes/replaces cache
│   │   ├── error-recovery.test.js            Failed poll + 401 token-refresh sequence
│   │   ├── platform-state.test.js            Missing config, failed bootstrap, multi-instance isolation
│   │   └── homebridge-loadtime.test.js       registerPlatform smoke
│   ├── live/
│   │   └── api.test.js                       Opt-in: WARMUP_LIVE_TEST=1
│   ├── fixtures/
│   │   ├── userLogin.success.json
│   │   ├── userLogin.error.json              Real bad-credentials body (errorCode 101)
│   │   ├── graphql.owned.json                Three rooms, full current Thermostat4iE payload
│   │   ├── graphql.owned.unpaired.json       Room with `thermostat4ies: []` (NaN-guard cases)
│   │   ├── graphql.owned.empty.json
│   │   ├── graphql.mutation.success.json
│   │   └── graphql.error.json
│   ├── helpers.js                            stubFetch, stubGraphQLClient, sequencedFetch, makeResponse, loadFixture
│   ├── simulated-warmup.js                   Stateful stand-in for the Warmup cloud; only `fetch` is replaced
│   ├── simulated-homebridge.js               The smallest Homebridge the platform runs on, with cached tiles
│   └── hbConfig/                             Sandbox Homebridge config for `npm run watch`
│
├── .github/workflows/
│   ├── ci.yml                                Lint + test + smoke on Node 22/24/26, every push + PR
│   └── release.yml                           Tag-driven (v*) npm publish + GitHub Release
│
├── src/vendor/fakegato-history/              Eve history, vendored with the Drive backend removed
├── tools/                                    Maintainer-only probes of a real account
├── docs/research/                            Research behind 4.0
├── .agents/                                  Roster, working rules, queue, decisions
├── NOTICE                                    Attribution
├── eslint.config.mjs                         ESLint v9 flat config (commonjs, jest, node globals)
├── package.json                              scripts: lint / test / smoke / watch
├── config.schema.json                        Homebridge UI form-based config editor
├── LICENSE                                   Apache-2.0
├── README.md                                 User docs (install, config, supported models, migration)
├── CHANGELOG.md                              Keep-a-Changelog format
├── ROADMAP.md                                Development plan (M1-M8, status per milestone)
├── QA_TESTS.md                               Manual pre-release checklist
├── CLAUDE.md                                 This file — project memory
└── AGENTS.md                                 Pointer → CLAUDE.md
```

## How it runs

1. Homebridge calls `module.exports(homebridge)` → captures HAP types + `platformAccessory` ctor + `uuid` → `registerPlatform("homebridge-warmup4ie-v2", "warmup4ie", warmup4iePlatform, true)` (4th arg = dynamic).
2. Homebridge instantiates `warmup4iePlatform(log, config, api)`. The constructor reads + clamps config, sets up `this.accessories: Map<UUID, PlatformAccessory>` and `this._unsentTemperatures: Map<UUID, UnsentTemperature[]>` (every temperature not yet acted on; Off, `shutdown()` and a newer temperature all look there) and `this._lastModes: Map<UUID, {mode, settledAt}>` (what the last mode write made each room; `null` is unknown), leaves `this.thermostats` (the client) `null` until a start succeeds, and registers `api.on('didFinishLaunching', () => discoverDevices())` plus `api.on('shutdown', () => shutdown())`. It also reads `holdMode` and says in the log which one applies.
3. For each accessory in Homebridge's on-disk cache, `configureAccessory(accessory)` is called synchronously — we stash it in `this.accessories` keyed by UUID and `bindHandlers` binds its `.onSet` handlers, before login. HAP reports a write to a characteristic with no handler as a success; a bound one refuses while `this.thermostats` is `null`. Services are not set up here (we don't yet know if Warmup still has the room).
4. After all `configureAccessory` calls, `didFinishLaunching` fires → `discoverDevices()` → `attemptStart()` constructs `new Warmup4IE(this, cb)`. The lib's `_bootstrap` runs `_login` (REST userLogin → token) → `_fetchRooms` (GraphQL `user.owned[].rooms` → normalize → fill `this.room[]`). The token is stored on the instance (`this._token`) and rides as the `warmup-authorization` header on every GraphQL request. A start succeeds only with at least one room: then, and only then, the plugin takes up that client as `this.thermostats`. Anything else is a failed start, and `retryStart` tries again with a new client after `START_RETRY_SECONDS` (30 s, then 1, 2, 4 and 8 minutes, then every 15). Refused credentials (REST `errorCode` 101) are not retried.
5. `reconcileAccessories(rooms)` diffs live rooms vs `this.accessories`:
   - Match by UUID (`api.hap.uuid.generate('warmup4ie:' + roomId)`) → reuse cached accessory; refresh services + handlers via `attachAccessoryServices`; `api.updatePlatformAccessories([acc])`.
   - Live but not cached → `new api.platformAccessory(name, uuid)`; attach services; `api.registerPlatformAccessories(plugin, alias, [acc])`.
   - Cached but not live → `api.unregisterPlatformAccessories(plugin, alias, [acc])` + drop from Map.
6. Polling: single `setInterval` at `refresh` seconds. Each tick: `await thermostats.getStatus()` (GraphQL fetch) → `rooms.forEach(updateAccessoryState)` looks up the accessory by UUID and pushes characteristics + refreshes `accessory.context.room`.
7. On HomeKit writes, `.onSet(async)` closures (bound at attach time) call into the lib (`setRoomAuto` / `setRoomOff` / `setRoomFixed` in `permanent` mode / `setTargetTemperature` in `timed` mode). Writes to one room go one at a time (the changes asked in one synchronous step, which is how HomeKit delivers a request, join the queues together in `joinQueues`), and whatever depends on the room's state is decided when the write's turn comes: `roomNow` goes by the last mode write if Warmup accepted it under 15 s ago (`KEEP_HOLD_AFTER_WRITE_MS`), and otherwise by a reading from `readForDecision`, requested now, or up to `SHARED_READING_MS` (2 s) earlier for another room, and after a write not before `STALE_AFTER_WRITE_MS`. Only a temperature alone in `permanent` mode, Heat without a temperature to hold, and `timed` Heat need one. If it fails or lacks the room, nothing is sent. A write that fails or is answered `false` is recorded as unknown. A switch write (`enqueueSwitchWrite` → `writeSwitch`) takes a turn in every room's queue. Of one step's changes the switches go first, one going off before one going on, and a room's Off asked with a switch going on is skipped once Warmup has accepted the switch. It records the mode it left each room in (`modeAfter`: `anti_frost`, `schedule`, `holiday`, and unknown after Vacation off) and counts as a write to every room and to both switch tiles. Frost Protection off needs a reading too (`mayBeInFrost`; while stopping, the last reading shown stands in for it), a write under 15 s old counting over it. It is sent if a room is in `anti_frost`, if no room has a mode, or if no reading since the start has shown `anti_frost` (`noteReading`) and the plugin's last write to some room, however old, was an accepted Frost Protection on, in case Warmup has another name for it; otherwise nothing is sent. A Screen light change (`handleScreenSet`) gathers for the same 300 ms in `this._unsentScreens`, so On and a brightness are one write, then takes its turn in the room's queue. Off, or 0 %, wins only over what was asked in the same synchronous step; a change asked in a later one replaces it. It is no mode: it reads nothing first, leaves `_lastModes` alone, and counts as a write under its own key (`screenKey`), so it neither holds back the room's readings nor delays remembering a hold they show. At shutdown one still in its wait is dropped and one already queued is sent. The two screen levels of config.json (`sendScreenLevels`) go out after each successful start, once polling has begun, and to a room that a changed room list adds; never at an ordinary poll, and not to a room without a thermostat. A level is due while its setting has one and the tile's `acceptedLevelInUse` or `acceptedLevelStandby` differs. Each takes its turn in the room's queue, reads nothing and records no mode; the level in use counts as a write under its own key (`inUseKey`), standby under the light's. At its turn it is dropped if the plugin is stopping, the room is gone or it is no longer due, and a dropped one forgets nothing. Otherwise the remembered level it replaces is deleted and the tile saved before the send (`forgetLevel`), as after a failed send nobody knows what the screen has. Homebridge 2.6 may write a save to disk up to a second later. An accepted one is remembered and saved at once (`api.updatePlatformAccessories`); one that fails is logged and leaves nothing remembered, so whatever the setting holds at the next start is sent. An accepted change from the light marks the configured standby level as dealt with. A setting left empty forgets its remembered level before the start saves the tiles. Errors are mapped to HAP status codes via `asHapStatusError` and re-thrown — HomeKit shows "Not Responding" with the appropriate reason. `handleTargetTemperatureSet` is debounced 300 ms trailing-edge to coalesce slider drags. Each settled write also schedules two read-backs, `REFRESH_AFTER_WRITE_MS` (2 s) and `SECOND_REFRESH_AFTER_WRITE_MS` (15 s) later, through the same `readAndPush()` as the poll; a newer write restarts both. A reading of a room requested before its latest write settled, or less than `STALE_AFTER_WRITE_MS` (1.5 s) after, is ignored for that room (timed with `performance.now()`).
8. Token expiry (HTTP 401, REST code 100/102/103, GraphQL "token"/"auth"/"unauthorized"/"forbidden" message) triggers one re-auth + retry per request via `_authenticatedGraphQL`.
9. Shutdown: `api.on('shutdown', ...)` calls `platform.shutdown()` which clears a waiting start, the poll interval, any unsent temperatures with their timers and any screen change still in its wait (avoids zombie callbacks firing after Homebridge has stopped). The write queues stay: what is in them is still sent, in order, and nothing is read for it.

## API client cheat sheet

Two endpoints. REST is used **only** for login; GraphQL handles everything else. Same `app-token` header value (`M=;He<Xtg"$}4N%5k{$:PD+WA"]D<;#PriteY|VTuA>_iyhs+vA"4lic{6-LqNM:` — the static token that the Warmup mobile app uses) is sent on both. After login, the per-user access token rides as `warmup-authorization` on GraphQL requests.

| Operation | Transport | Method | Notes |
|---|---|---|---|
| Login | REST `POST /apps/app/v1` | `userLogin` | `email`/`password`/`appId: "WARMUP-APP-V001"`. Body holds creds; response holds token. |
| Locations + rooms | GraphQL `query OwnedAndRooms` | `user.owned[]` | One round trip; we pick `[0]`. The schema's `user.location(id:)` returns HTTP 409 in practice — `owned[]` is the supported path (matches the real Warmup app). |
| Resume schedule | GraphQL `mutation deviceProgram` | `lid`, `rid` | Per-room |
| Off | GraphQL `mutation deviceOff` | `lid`, `rid` | Per-room hard off (the v3 unlock) |
| Override target temp | GraphQL `mutation deviceOverride` | `lid`, `rid`, `temperature: Int!` (×10), `minutes: Int!` (0–1440) | `timed` mode. No HH:MM `until` parsing, no UTC-vs-local concerns |
| Permanent hold | GraphQL `mutation deviceFixed` | `lid: Int!`, `rid: Int!`, `temperature: Int!` (×10) | `permanent` mode. `rid` is declared required: without it Warmup would hold the whole location |
| Standby screen brightness | GraphQL `mutation deviceAdvanced { id }` | `lid: Int!`, `rid: Int!`, `brightnessStandby: Int!` (0–10) | With `enableScreenBrightness` or `screenLevelStandby`. Read back as `parameters.brightnessStdby`, which the room query asks for only with `enableScreenBrightness` on |
| Screen brightness in use | GraphQL `mutation deviceAdvanced { id }` | `lid: Int!`, `rid: Int!`, `brightness: Int!` (1–10) | Only with `screenLevelInUse`. Not read back |
| Child lock | GraphQL `mutation deviceAdvanced { id }` | `lid: Int!`, `rid: Int!`, `lock: Boolean!` | The Lock tile |
| Frost Protection on | GraphQL `mutation deviceFrost` | `lid` | Whole location |
| Frost Protection off | GraphQL `mutation deviceProgram` | `lid` | Whole location, back to the schedule. Sent only when a room may be in frost |
| Vacation on | GraphQL `mutation deviceHoliday` | `lid`, `temperature`, `days`, `start`, `end` | Whole location, 5 °C for 365 days |
| Vacation off | GraphQL `mutation cancelHoliday` | `lid` | Whole location, sent without asking first |

Every per-room method (`setRoomAuto`, `setRoomOff`, `setTargetTemperature`, `setRoomFixed`, `setRoomChildLock`, `setRoomStandbyBrightness`, `setRoomInUseBrightness`) refuses to send unless the room id is a positive whole number, through one check, `requireRoomId`. The documents for schedule, Off and override declare `$rid: Int`, which the schema lets a request leave out, meaning the whole location. The whole-location methods take no room id.

Temperatures from the GraphQL API are integers in tenths of °C on `Room` (`195` = 19.5 °C); on `Thermostat4iE.airTemp/floor1Temp/floor2Temp` they are **strings** in tenths (`"195"`). `normalizeRoom` runs all of them through `tenths()`, which yields a **Number of tenths, or `null` when the field is absent**; `index.js` converts with `toCelsius()` (which maps `null` → `NaN`) and skips the HomeKit write when the result isn't finite, then multiplies by 10 on the way out.

> **Trap:** every temperature in the schema is nullable, and `Number(null) === 0` — *not* `NaN`. A plain `Number(x) / 10` therefore turns "no reading" into a confident 0 °C that HomeKit renders as real, and it slips past any `Number.isFinite` guard. This bit us in v3.12.0; keep new temperature fields going through `tenths()` / `toCelsius()` and never compare against a raw coercion.

`runMode` enum (per schema): `not_set | off | schedule | override | fixed | anti_frost | holiday | fil_pilote | gradual | relay | previous`. `src/lib/state.js` maps `off | holiday | anti_frost` to OFF (0), `fixed | override` to HEAT (1), `schedule | gradual` to AUTO (3), and falls back to HEAT for rare/unknown modes (`not_set`, `fil_pilote`, `relay`, `previous`). Current heating state uses Warmup's real relay/output signal when available, with the old temperature-delta inference only as a fallback.

## Live API field survey (2026-08-28)

Probed against a real 6-room account (six Warmup devices, all
`type="rsw"`, firmware `29.175` / `28.166`) using
`tools/probe-fields.js`, one field group per query so a gateway rejection
isolates itself. **Every group below was accepted** — unlike `user.location(id:)`,
which still 409s.

These are observations from one account. Treat them as strong evidence about
what the API returns in practice, not as guarantees.

### Sensor mode is knowable — stop asking users to guess

| Field | Location | Observed |
|---|---|---|
| `heatingTarget` | `Thermostat4iE` | `air` on all six (enum: `floor` \| `air`) |
| `mainTemp` / `mainLabel` | `Room` | `235` / `"air"` |
| `secondaryTemp` / `secondaryLabel` | `Room` | `900` / `"floor"` |

`Room.currentTemp` equalled `mainTemp` on every room, so **`currentTemp` is
whatever the device regulates on** — air here, and floor on a floor-configured
device. That is exactly what `disableAirSensor`'s README note currently asks
the user to work out for themselves. `heatingTarget` and `mainLabel` make it
knowable, and are the prerequisite for labelling the reading honestly rather
than hardcoding "Air".

### ⚠️ `900` is a "no probe fitted" sentinel, not a temperature

`secondaryTemp` read exactly `900` (= 90.0 °C) on all six rooms. Physically
impossible for underfloor heating and identical across devices: it means **no
floor probe is connected**. `floor1Temp` / `floor2Temp` almost certainly carry
the same sentinel on such devices.

**Any future floor-temperature sensor must suppress `900`**, or it will
publish 90 °C to every user without a floor probe — worse than not shipping
the feature. This was caught only because the field survey ran against real
hardware before anything was built.

### Energy data can be entirely absent

`energy="0.00"`, `cost="0.00"`, `total=0` on all six rooms. `total` is meant
to be cumulative since install, so zero is not "no usage today".

That means the **Eve `TotalConsumption` characteristic shipped in v3.5 has
been publishing nothing but `0` on this account since release** — a feature
that looks live in code and is inert in the field. Possibly because energy
tracking needs tariff configuration (`Parameters` carries `tariff1`,
`tariff2`, `currency`), possibly because these devices never report it.
Unresolved; worth checking against a second account before investing further
in energy features.

### Fields confirmed available but of limited use

- `Thermostat4iE.type` = `"rsw"` on all six. A model code, but not a
  marketing name — does **not** cleanly resolve the generic
  `"Wi-Fi Thermostat"` Model string (Known issue #1).
- `Parameters.rssi` = `""` — empty, useless for signal reporting.
- `Parameters.brightness` = `4`, except `10` on one device; `offsetAir` and
  `offsetFloor1` = `"0"`. So the display-brightness and sensor-offset work
  parked as Known issue #2 **is** reachable, with real varying values. Standby
  brightness is now offered (the Screen light).
- `Room.floorType` = `tile_stone`, `roomType` = `bedroom` / `bathroom` /
  `living_room`. Room metadata with no obvious HomeKit home.
- `Thermostat4iE.systemType` varies within one account: `electric_relay` on
  one device, `electric` on the rest.

### Fields we already fetch and never read

`roomMode`, `fixedTemp`, `energy`, `cost`, `floor1Temp`,
`floor2Temp`, `deviceSN`, `wifiFw`. Deliberately left in the query: removing
them is a wire-protocol change requiring a live test, for no measurable gain.

<a id="planned-40-permanent-hold-agreed-2026-12-22-not-built-yet"></a>

## 4.0 permanent hold

Evidence and sources: `docs/research/permanent-hold.md`. Table and brief:
`.agents/handoffs/permanent-hold.md`. Decisions: `.agents/decisions.md`.

**Why:** in 3.x every HomeKit temperature change is a timed `deviceOverride`, so
after `duration` minutes the room falls back to its schedule, showing Auto. The
5 °C that 3.x shows on an Off tile is the plugin's: an Off room reports a target
of 0, which `effectiveTargetTemp` raises to the device minimum.

**The setting:** `holdMode`, `permanent` (**the default**) or `timed` (3.x
behaviour). It changes behaviour for existing users, hence a major.

`permanent` mode — each cell is at most one write:

| Asked for | Room on schedule or override | Room held | Room Off, frost or vacation |
|---|---|---|---|
| Temperature | Hold it | Hold it | Stay Off, remember it |
| Heat | Hold the chosen temperature | Nothing | Hold the chosen temperature |
| Heat and temperature | Hold it | Hold it | Hold it |
| Auto, with or without a temperature | Schedule | Schedule | Schedule |
| Off, with or without a temperature | Off | Off | Off |

- **Chosen temperature:** the first of a temperature sent with Heat, the
  temperature of a running override, the last one chosen for the room, and
  Warmup's `comfortTemp`. All but the first count only inside the room's range,
  and the room's minimum counts in none of them; one sent with Heat counts only
  above it (`isAboveMinimum`). With none, Heat resumes the
  schedule and logs a warning.
- **Kept temperature:** `accessory.context.chosenTemp`, in tenths. Set when a
  hold is sent, whether or not Warmup confirms it, by a temperature sent alone to
  an Off room, and by a reading that shows a hold and was requested at least 15 s
  after the last write to the room. Never the room's minimum. It survives Auto.
  The minimum or anything below it, sent alone to an Off room, is ignored.
- **Off tile** (decision 34): for a room Warmup reports as `off`, in `permanent`
  mode, the tile shows what `decide('heat', [], …)` would hold, worked out by
  `tileTargetTemp` each time a reading is shown. With nothing to hold, under
  Frost Protection or Vacation, and in `timed` mode, it shows Warmup's target
  raised to the minimum. Only the tile differs: `context.room`, `chosenTemp` and
  the Eve history are as before, and nothing is sent. The minimum still never
  counts with Heat, as scenes saved before 4.0 carry it and a tile can still show
  it.
- **State:** a mode write Warmup accepted under 15 s ago counts, whatever a
  reading says; otherwise a reading requested for the decision (see "How it runs",
  point 7). With no mode reported, Heat still holds (`timed`: resumes the
  schedule), and `permanent` mode refuses a temperature alone.
- **One request:** every mode is queued at once. Off and Auto drop the room's
  unsent temperatures, and any arriving within 300 ms; Heat takes them into its
  own write.

`timed` mode sends what 3.x sends, except that Off beats a temperature and Heat
goes by what the room is doing now.

**Switches, in both modes:** each is one request for the whole house, taken in
turn with the changes to rooms (see "How it runs", point 7). Frost Protection off
ends every hold, so it is sent only when some room may be in frost. A room with
no mode, next to rooms that have one, is no reason to send it. `anti_frost` is a
name from Warmup's schema, not seen on a real account: until a reading shows it,
an accepted Frost Protection on that is still the last write to a room counts
too. That is not saved, so it is lost at a restart, and does nothing for frost
turned on in the app.

**Screen light** (decisions 21, 23 and 25): standby brightness as a dimmable light,
`enableScreenBrightness`, off by default. Seen on one thermostat (2026-12-23): the
light moves the screen, level 0 leaves the standby screen blank and a touch wakes it,
and a level set on the thermostat shows in Home. The live API accepted the room query
with `brightnessStdby` with the setting off and on (2026-12-22, read-only script); the
case in `test/live/api.test.js` passed on 2026-12-23, with the other read-only live tests.

**Screen brightness settings** (decisions 31 and 32): `screenLevelInUse` and `screenLevelStandby`, sent once when set or changed (see "How it runs", point 7). Seen on the Homebridge host (2026-12-23, six rooms): both levels are accepted, the document for the level in use with the room id declared `Int!` included, the level in use shows on the screens, and one set on a thermostat survives a restart with the settings unchanged.

**Not planned:** restoring holds after Frost Protection or Vacation (decision 30). **Not built:** "until next
heating period".

**Gate, passed on 2026-12-22** ([results](.agents/handoffs/permanent-hold.md#write-test-2026-12-22),
one room): `deviceFixed` holds in Warmup, and the wall thermostat went on showing
the room's temperature, not the held one; brightness writes reach the panel. **The child-lock mutation as shipped in 3.13.2 is rejected** (HTTP 409: `deviceAdvanced` needs a
sub-selection), so the Lock tile does not work in 3.13.2. The query is fixed for
4.0, and a lock and unlock were seen on a real thermostat. The schema has no
contrast field.

## HomeKit mapping

Every temperature below is normalized to tenths of °C by `tenths()` in
`normalizeRoom`, converted with `toCelsius()`, and **written only when the
result is finite** — an absent reading is skipped, not published as 0 °C.

| HomeKit characteristic | Source | Notes |
|---|---|---|
| `Thermostat.CurrentTemperature` | `toCelsius(room.currentTemp)` | `minValue: -100, maxValue: 100`. Skipped when absent. |
| `Thermostat.TargetTemperature` | `toCelsius(tileTargetTemp(platform, accessory, room))` | In `permanent` mode a room that is `off` shows what Heat would hold; every other case shows `effectiveTargetTemp(room)`, which is also what the Eve history records. Bounds from `room.minTemp/maxTemp`, but **only when the range is finite and min < max** — otherwise HomeKit's defaults are kept and a warning is logged. `effectiveTargetTemp` clamps up to `minTemp` (Warmup sometimes returns targets below the device floor) but returns `null` when there is no target, and refuses to clamp against an inverted range. |
| `Thermostat.CurrentHeatingCoolingState` | `deriveCurrentHeatingState(room)` | Precedence: `hasThermostat === false → OFF`; `runMode === 'off' → OFF`; `parameters.outputStatus` (the real relay signal, since v3.4) → non-zero = HEAT; else the legacy `currentTemp < targetTemp` heuristic. Only 0/1 are ever emitted, though `validValues` is left at the HAP default — only the *Target* characteristic restricts it. |
| `Thermostat.TargetHeatingCoolingState` | `deriveTargetHeatingState(room)` | `off/holiday/anti_frost → OFF`, `fixed/override → HEAT`, `schedule/gradual → AUTO`, default HEAT. `setProps({ validValues: [0, 1, 3] })` — no COOL. |
| `Thermostat.StatusFault` | `deriveStatusFault(room)` | `GENERAL_FAULT` when any of `isFaultAir` / `isFaultFloor1` / `isFaultFloor2` is set. (v3.3) |
| `Thermostat.StatusActive` | `deriveStatusActive(room)` | `false` when `hasThermostat === false` (no hardware paired) or `lastPoll > 20` minutes. Missing `lastPoll` errs toward `true`. (v3.4) |
| `Thermostat.RemainingDuration` | `readCountdown(context.countdown, room, now)` | Seconds left on an override, 0 in any other `runMode`: the minutes in `overrideDur` less the time since they were first reported, from 0 to those minutes, as `overrideDur` was not seen to count down. The first count starts at the first reading that shows the override, or the moment Warmup accepts one the plugin sent (`timed`). A new count starts when `overrideDur` or `overrideTemp` differs from the last reading, up or down (one missing from a reading counts as unchanged), or after a reading with no override. It is kept in `accessory.context.countdown` with the time of day, so a restart does not begin it again. Updated at each reading. Range widened to `MAX_DURATION_MINUTES × 60` (24 h) because HAP's default caps at 1 h. (v3.4, counting since 4.0) |
| `Thermostat.<Eve TotalConsumption>` | `deriveTotalConsumption(room)` | Custom Eve characteristic, UUID `E863F10C-…`, from `room.total` (cumulative kWh). Returns `null` when unknown and the write is **skipped** — writing 0 would collapse Eve's cumulative graph. (v3.5) |
| `TemperatureSensor.CurrentTemperature` | `toCelsius(secondaryReading(room))` | The reading the Thermostat is *not* showing: `room.secondaryTemp` when a second probe exists, else `room.airTemp`. Service named `<name> <secondaryReadingLabel(room)>` — "Floor" or "Air", from the device's own `secondaryLabel`. `minValue: -100, maxValue: 100`. Hidden by `disableAirSensor`. Skipped when absent. The service is **recreated** if the reading changes meaning, so a tile named "Air" can never report floor temperature. (v3.13) |
| `Lightbulb.On` / `.Brightness` — *`<room> Screen`* | `room.standbyBrightness` (0–10, from `parameters.brightnessStdby`) | Only with `enableScreenBrightness`. Subtype `screen`, not linked to the Thermostat. Brightness in steps of 10 (level × 10); On is level above 0. Off or 0 % sends 0, and 1 to 4 % sends 1; On alone sends `context.screenLevel`, the last level above 0 read or accepted, or 5. Off, or 0 %, wins over what came in the same request, and a later request within the 300 ms replaces it. An off light goes on showing the level On brings back. Only a whole number from 0 to 10 creates a light or is shown: a room without one gets no light until a restart or a change in the list of rooms, and a light already there stays. |
| `LockMechanism.LockCurrentState` / `.LockTargetState` | `room.lock` | From `parameters.lock` (Int 0/1 on the wire, Boolean in our shape). Optimistic update on tap; the next poll reconciles. Hidden by `disableChildLock`. (v3.7) |
| `Switch.On` — *Vacation Mode* | any room `runMode === 'holiday'` | Synthetic per-location accessory. Hidden by `disableVacationSwitch`. (v3.6) |
| `Switch.On` — *Frost Protection* | any room `runMode === 'anti_frost'` | Synthetic per-location accessory. Hidden by `disableFrostSwitch`. (v3.6) |

`AccessoryInformation` carries Manufacturer `Warmup`, Model `Wi-Fi Thermostat`
(generic — see Known issues), SerialNumber `warmup4ie-<roomId>`, and
FirmwareRevision from `appFw` when it parses as SemVer-ish, else the plugin
version.

### Mode write semantics (`handleTargetHeatingCoolingSet`)

| HomeKit value | `permanent` (default) | `timed` |
|---|---|---|
| `0` (Off) | `setRoomOff(roomId)` — GraphQL `deviceOff(lid, rid)`. Per-room since v3.0; was location-wide in v2 | The same |
| `1` (Heat) | `setRoomFixed` with the chosen temperature, never the minimum; for Heat alone, nothing on a room already held; `setRoomAuto` if there is no temperature to hold | Nothing if in `fixed`/`override`, otherwise `setRoomAuto` |
| `3` (Auto) | `setRoomAuto` (resume schedule) | The same |

Off wins over a temperature sent with it: one still waiting is dropped, and so is one arriving within 300 ms, unless Heat or Auto ends that window. In `permanent` mode Auto does the same.

Manual temperature changes go through `setRoomFixed` → GraphQL `deviceFixed` in `permanent` mode, and through `setTargetTemperature` → GraphQL `deviceOverride` with `temperature: value*10` (Int) and `minutes: this._duration` (Int) in `timed` mode. The slider is debounced at 300 ms (`SLIDER_DEBOUNCE_MS` in `index.js`) — slider drag produces one HTTP call after you stop, not N during the drag.

## Configuration

```jsonc
{
  "platforms": [{
    "platform": "warmup4ie",            // identifier — never change for migration compat
    "name": "WarmUP",
    "username": "you@example.com",      // my.warmup.com / MyHeating email
    "password": "...",                  // my.warmup.com / MyHeating password
    "refresh": 60,                      // optional; polling interval, seconds (default 60, min 30, max 600)
    "holdMode": "permanent",            // optional; "permanent" (default) or "timed" — what a temperature change does
    "duration": 60,                     // optional; only with holdMode "timed": override duration, minutes (default 60, min 5, max 1440)
    "disableChildLock": false,          // optional; hide per-thermostat Lock tile (unwanted, or the thermostat ignores the lock command)
    "disableVacationSwitch": false,     // optional; hide location-wide Vacation Mode switch
    "disableFrostSwitch": false,        // optional; hide location-wide Frost Protection switch
    "disableAirSensor": false,          // optional; hide standalone air-temp sensor tile (air reading still on Thermostat.CurrentTemperature)
    "enableScreenBrightness": false,    // optional; off by default: a dimmable light per thermostat for its standby screen brightness
    "screenLevelInUse": null,           // optional; 1 to 10, every screen's brightness while in use; sent once when set or changed, empty: not touched
    "screenLevelStandby": null,         // optional; 0 to 10, the same for standby; 0 was blank and woke on touch on the one thermostat tried
    "disableHistory": false             // optional; skip Eve history — a service, timer and periodic persist writes per room. The ~65 MB it used to save went into the baseline in 3.13.1 when fakegato was vendored; the remaining saving is small and unmeasured
  }]
}
```

`config.schema.json` provides a form-based editor in the Homebridge UI. Sandbox copy at `test/hbConfig/config.json` (creds blanked).

Multi-location accounts: only the **first** location is exposed (`user.owned[0]`). This is by design — see "Known issues → By design".

### Operational gotcha: child bridges and config reloads

A plugin running in a **child bridge** does not see a `config.json` change
until **all of Homebridge** restarts. Restarting just the child bridge — the
UI button, or `kill <child-pid>` — makes the parent respawn it from the config
the parent already holds in memory. The file is never re-read, so the edit
silently does nothing. Use `sudo systemctl restart homebridge` when testing
config-driven behaviour on a real host; this wasted a full round of
measurements during v3.12.1 QA. On 2026-12-23 a restart of the child bridge
after saving in the web page did read a new setting, so check the log rather
than assume either way.

## Development workflow

```bash
npm install                  # install deps (only runtime dep is `debug`)
npm run lint                 # ESLint v9 flat config; --max-warnings=0
npm run lint:fix             # ESLint with --fix
npm test                     # Jest, all offline + integration tests
npm run smoke                # `node -e "require('./src/index.js')"` — ensures it loads
npm run watch                # nodemon: spawns local Homebridge against test/hbConfig
WARMUP_LIVE_TEST=1 \
  WARMUP_USERNAME=you@example.com \
  WARMUP_PASSWORD=… \
    npm test                 # Adds 4 read-only live API tests against a real account.
                             # WARMUP_LIVE_DESTRUCTIVE=1 adds a fifth, which changes the first room
```

`npm run watch` runs:
```
DEBUG=HAP-NodeJS*,warmup4ie* ~/npm/bin/homebridge -U ./test/hbConfig -I -Q -T -D -P .
```

It expects a global `homebridge` install at `~/npm/bin/homebridge`. Edit `test/hbConfig/config.json` with real credentials before running (and don't commit them — `test/hbConfig/config.json` is in `.gitignore`; the check-in copy at HEAD has placeholder values).

## Release / install

### Install (users)

```bash
# from npm (recommended)
sudo npm install -g homebridge-warmup4ie-v2
sudo systemctl restart homebridge

# or straight from git (pin to a specific SHA)
sudo npm install -g github:nookied/homebridge-warmup-v2#<sha>
```

Or via Homebridge UI: Plugins tab → search for `homebridge-warmup4ie-v2` → Install.

### Release (maintainer)

1. Run `npm run lint && npm test` (offline + integration must be green).
2. Run live tests: `WARMUP_LIVE_TEST=1 WARMUP_USERNAME=… WARMUP_PASSWORD=… npm test`.
3. Walk through the manual checklist in `QA_TESTS.md` on a real Homebridge host.
4. Update `CHANGELOG.md` with the new version's entry (date, sections).
5. `npm version patch|minor|major` — bumps `package.json` and creates a `vX.Y.Z` git tag.
6. `git push --follow-tags` — pushes the commit + tag.
7. CI's `release.yml` (triggered by the tag) runs three jobs in turn ([CI / secrets](#ci--secrets)): `test` (lint, tests, smoke), then `publish` (`npm publish`, authenticated by **GitHub OIDC trusted publishing**, no token), then `release` (the GitHub Release). Only `publish` may publish. Provenance is generated automatically — do not re-add `--provenance`.

   When a release run goes red:

   | Red | Do |
   |---|---|
   | `test` | Nothing was published. If the code is at fault, fix it on a new commit and tag the next version. If not, "Re-run failed jobs" |
   | `publish` | Look first, after a minute: `npm view homebridge-warmup4ie-v2 versions dist-tags`. A red job can still have published |
   | ... the version is there | It is out. Do not run it again. Make the GitHub release by hand for that tag, as a prerelease for a beta |
   | ... it is not there | As for `test` |
   | `release` | "Re-run failed jobs". The version is on npm |

   Never "Re-run all jobs": `publish` then fails on a version that is out, and `release` is skipped. Never run an older version again once a newer one is out, because it would move `beta` back.

#### Beta releases

4.0.0 goes out with `npm version major`, straight to `latest`, with no beta ([decision 36](.agents/decisions.md)).

For a later version that should have a beta first: a version with a hyphen goes to npm's `beta` channel and is marked as a prerelease on GitHub; the workflow never makes it `latest`. Step 5 takes these commands:

| Step | Command |
|---|---|
| First beta | `npm version prepatch\|preminor\|premajor --preid beta` |
| Each later one | `npm version prerelease --preid beta` |
| The final release | `npm version patch\|minor\|major` |

- `npm version prerelease --preid beta` run on a release makes a patch beta, whatever is planned, so the first one of a minor or major has to be `preminor` or `premajor`.
- `npm version` does not touch the texts. Date or rename the CHANGELOG heading by hand before each tag.
- A published version cannot be replaced. A bad beta is followed by the next beta.
- After each beta, `npm view homebridge-warmup4ie-v2 dist-tags` must show `latest` unchanged. Testers install `homebridge-warmup4ie-v2@beta`.
- Every tag push needs the owner's go-ahead for that tag.

### CI / secrets

- `.github/workflows/ci.yml` — lint + test + smoke on Node 22 / 24 / 26, every push and PR, with a read-only token.
- `.github/workflows/release.yml` — tag-driven (`v*`) publish + Release, in three jobs. The file grants no rights by default (`permissions: {}`); each job names its own:

  | Job | Rights | Runs |
  |---|---|---|
  | `test` | `contents: read` | `npm ci`, lint, test, smoke |
  | `publish`, after `test` | `contents: read`, `id-token: write` | tag check, npm version check, removal of old npm tokens, `npm publish` |
  | `release`, after `publish` | `contents: write` | the GitHub Release |

- **Only `publish` may publish.** It installs nothing and runs nothing of this repository's but `npm publish --ignore-scripts`: no `npm ci`, no npm script, no cache, no files from another job. The tests and development tools, with the many packages they bring in, run in `test`. The third-party release action runs in `release`. Neither can publish. `test/unit/workflows.test.js` holds the `publish` and `release` jobs to their exact text, so a change to either is made there too.
- The tag has to match the `package.json` version. A version with a hyphen is published with `--tag beta` and marked as a prerelease on GitHub; any other version is published with no `--tag`. Never add `--tag latest`: naming it switches off npm's refusal to publish a prerelease or an older version there.
- **Every action is pinned to a full commit id**, with the version in a comment. Nothing moves a pin automatically. To move one, look up the commit of the new version with `git ls-remote https://github.com/<owner>/<action>.git 'refs/tags/vX.Y.Z*'` (where two lines come back, the commit is the one ending in `^{}`), change it in both workflow files, and let CI run on a branch before a tag. `softprops/action-gh-release` is only in `release.yml`, so CI does not try it: its first run is at the next tag. GitHub sends no alert for an action pinned to a commit, so look the three up by hand before a stable release: is there a security fix newer than the pin?
- **No npm secret is required.** Publishing uses npm **trusted publishing** (GitHub OIDC), configured on npmjs.com under the package's *Trusted Publisher* settings: org `nookied`, repo `homebridge-warmup-v2`, workflow filename `release.yml`, environment blank. The `publish` job's `id-token: write` permission is the only credential in the path.
  - This replaced a long-lived Granular Access Token in v3.12.0. That token expired silently after 90 days and broke the release with a **`404 Not Found - PUT`** — npm reports a dead or unauthorized token as a missing package, so a 404 on publish means *auth*, not a missing package. Trusted publishing has no expiry, so this cannot recur.
  - **Two traps that both produce that same misleading 404:**
    1. **Never set `registry-url` on `actions/setup-node`.** It writes `//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}` into `.npmrc`; with no token that expands to empty, npm decides auth is already configured, and never starts the OIDC exchange. (`actions/setup-node#1551`, `npm/documentation#1960`.) The workflow carries a comment saying so, plus a defensive step that strips any `_authToken` line.
    2. **Never rename `release.yml`.** npm matches the trusted publisher on the workflow *filename* alone; renaming it silently breaks publishing until the npmjs.com config is updated to match.
  - Requires npm >= 11.5.1 and Node >= 22.14 on the runner (Node 22 ships npm 10, so `lts/*` resolving to 22 would fail). The workflow asserts the npm version explicitly rather than letting it surface as a 404.

## Versioning

This fork starts at **2.0.0** as a tribute to the original v1.x lineage. From there it follows [SemVer](https://semver.org/):

| Bump | When | Examples |
|------|------|---|
| **MAJOR** (`X.0.0`) | Breaking change to config keys, HomeKit accessory shape, or user-visible behaviour | v3.0: per-room Off (was location-wide); v4.0: permanent hold |
| **MINOR** (`X.Y.0`) | New feature (multi-location, new HomeKit service, etc.) | v2.1: config.schema.json, HAP error categorization |
| **PATCH** (`X.Y.Z`) | Bug fix, dependency bump, doc-only change | v3.13.2: attribution and doc fixes |

## Known issues / tech debt

### Open
1. **Per-thermostat `Model` is generic.** Set to `"Wi-Fi Thermostat"`. **Investigated 2026-08-28 and still unresolved:** `Thermostat4iE.type` *is* available and returns `"rsw"` — a model code, not a marketing name, and identical across six devices spanning two firmware versions. `deviceSN` is also available but is a serial, not a model. So there is no field that maps cleanly to "4iE" / "6iE" / "Element". Substituting `"rsw"` would be less informative than the current honest generic string. **Won't fix until Warmup exposes a real model name** — this is closer to "by design" than "to do".
2. **Partial `deviceAdvanced` integration only** — child lock and, from 4.0, standby screen brightness (optional light, [decisions 21, 23 and 25](.agents/decisions.md)) and the two brightness settings of config.json ([decisions 31 and 32](.agents/decisions.md)) are surfaced. Active brightness is a setting only, with no HomeKit control and never read back, night brightness is not exposed by the live API, and sensor offsets (`offsetAir` / `offsetFloor1`, returned as `"0"`) have no natural HomeKit characteristic.
3. **Eve energy may be inert.** `energy`, `cost` and `total` all returned zero across a real six-room account (2026-08-28), and `total` is meant to be cumulative-since-install. The Eve `TotalConsumption` characteristic shipped in v3.5 therefore publishes nothing but `0` there. Cause unknown — possibly tariff configuration is a prerequisite (`Parameters` carries `tariff1`, `tariff2`, `currency`), possibly these devices never report it. **Check against a second account before investing further in energy features.**
4. **`room.cost` not surfaced.** Available in `normalizeRoom`, no HomeKit/Eve home for it (Eve has no standard cost characteristic). Could add as a custom characteristic if a user asks.

### By design (won't fix)
- **First location only.** `_fetchRooms` takes `user.owned[0]`. If you have multiple Warmup locations on one account (e.g. primary residence + holiday home), only the first one is exposed. To expose a second location, run a second Homebridge child bridge with another account. A `location: "name"` config option to filter by name is feasible and would mirror the Python reference, but isn't planned.

## Working rules (for this repo)

1. **Don't change the wire protocol without testing live.** The Warmup API is unofficial; GraphQL gateway 409s on certain query shapes (`user.location(id:)`) even when the schema says they're valid. Run `WARMUP_LIVE_TEST=1 npm test` before tagging a release.
2. **The introspected schema is not documentation — probe before you build.** `jondarrer/warmup-api/warmup-schema.graphql` says what the *types* allow, not what your devices *return*. A field can be present, accepted by the gateway, and still carry a sentinel or a constant zero. The 2026-08-28 survey found `secondaryTemp` returning `900` for "no probe fitted" and `total` returning `0` on every room; building on either without checking would have shipped 90 °C tiles and a permanently flat energy graph. Use `tools/probe-fields.js`.
3. **Prefer minimum-diff fixes.** Most of the open tech debt has been there for years — don't refactor end-to-end while fixing a one-line bug.
4. **Touch the README and this file together** when adding/changing config keys or behaviour.
5. **Walk `QA_TESTS.md` before tagging a release.** Offline tests + live tests catch code-side regressions; the manual checklist catches wire-format drift on the *Warmup* side and HomeKit-integration issues mocks can't see.
6. **Never re-add an `upstream` remote pointing at NorthernMan54.** This fork is intentionally isolated.
7. **Don't touch other people's repositories.** No pull requests, no issues, no comments on third-party projects — including projects we depend on, and including cases where their bug is one we are carrying. Report nothing, request nothing, contribute nothing.
   **Forking is fine.** Taking a permissively-licensed project, applying our own changes under our own account and publishing under our own name is our work in our space, and does not touch theirs. Honour the licence: keep the original copyright, licence text and attribution.
   **The Homebridge Verified application is the one sanctioned exception.** Filing at [`homebridge/plugins`](https://github.com/homebridge/plugins) and answering the reviewer there is a submission about *this* plugin through the maintainers' own intake process — it asks nothing of their codebase and contributes nothing to it. Replying in that thread is fine; opening issues or PRs against Homebridge itself is not.
   Note that `patch-package` and `overrides` are *not* a lighter-weight alternative to a fork — neither reaches an end user who installs this plugin from npm. They only patch the tree of the project that runs them, so for shipping a dependency fix to users, a fork is the only mechanism that works.
8. **Tag matches `package.json` version.** The release workflow asserts this; `npm version` does it for you.
9. **`package.json` `repository.url` must match the GitHub repo URL exactly.** Sigstore provenance is strict; a mismatch breaks `npm publish` with HTTP 422 (we hit this once during the GitHub repo rename — see CHANGELOG).

## Quick reference

| Want to… | Look at |
|----------|---------|
| Add a new config option | `src/index.js` `warmup4iePlatform()` constructor + `config.schema.json` + README + this file |
| Tweak HomeKit characteristic mapping | `src/index.js` `attachAccessoryServices()` + `pushRoomState()` |
| Change the GraphQL transport / wire format | `src/lib/warmup4ie.js` (queries are constants near the top) |
| Run locally with debug | `DEBUG=warmup4ie* npm run watch` |
| See what's been released | `CHANGELOG.md` |
| See what's planned | `ROADMAP.md` |
| Cut a release | `npm version patch \|\| minor \|\| major && git push --follow-tags` |
| Pre-release manual QA | `QA_TESTS.md` |
| Run live API tests | `WARMUP_LIVE_TEST=1 WARMUP_USERNAME=… WARMUP_PASSWORD=… npm test` |
| Update the Homebridge host | `sudo npm install -g homebridge-warmup4ie-v2 && sudo systemctl restart homebridge` |
| Probe what a field actually returns | `WARMUP_USERNAME=… WARMUP_PASSWORD=… node tools/probe-fields.js` — never assume from the schema alone |
| Reference the GraphQL schema | [`jondarrer/warmup-api/warmup-schema.graphql`](https://github.com/jondarrer/warmup-api/blob/main/warmup-schema.graphql) (introspected, ~3000 lines) |
| Reference real-world request shapes | [`jondarrer/warmup-api/http-requests.http`](https://github.com/jondarrer/warmup-api/blob/main/http-requests.http) |
| Cross-check Python implementation | [`alex-0103/warmup4IE`](https://github.com/alex-0103/warmup4IE) (REST baseline) |
| Cross-check Java implementation | [`openhab/openhab-addons` warmup binding](https://github.com/openhab/openhab-addons/tree/main/bundles/org.openhab.binding.warmup) |
| Cross-check HA integration | [`ha-warmup/warmup`](https://github.com/ha-warmup/warmup) (GraphQL, multi-location) |

## File reference

| File | Purpose |
|------|---------|
| `src/index.js` | Homebridge platform + accessory class |
| `src/lib/warmup4ie.js` | Warmup cloud API client (REST login, GraphQL everything else) |
| `src/lib/state.js` | Pure HeatingCoolingState and countdown derivers (testable in isolation) |
| `src/lib/hold.js` | Pure decision for `holdMode: "permanent"`: what a change from HomeKit sends |
| `src/lib/metadata.js` | Pure firmware-revision and Eve total-consumption derivers |
| `src/lib/hap-compat.js` | HAP-NodeJS Formats/Perms resolution with version-tolerant fallbacks |
| `test/unit/_fetch.test.js` | Generic fetch + REST + GraphQL transport + token-error pattern |
| `test/unit/wire-format.test.js` | GraphQL mutation + variables shape assertions |
| `test/unit/state-derivers.test.js` | Truth tables for the two heating-state derivers, and the countdown |
| `test/unit/hold.test.js` | The `permanent`-mode table, the order of the chosen temperature, and rooms with missing fields |
| `test/unit/firmware-and-energy.test.js` | `deriveFirmwareRevision` + `deriveTotalConsumption` (incl. the null-vs-zero contract) |
| `test/unit/eve-characteristic.test.js` | Eve `TotalConsumption` custom-characteristic definition |
| `test/unit/vendored-fakegato.test.js` | The only automated coverage `src/vendor/` has. Loads the factory as `src/index.js` does, drives the fs round-trip through `fakegato-storage.js`, and asserts the Drive backend stays gone in source and at runtime. **Do not delete when re-syncing the vendored copy** — eslint ignores that directory and the platform tests mock the module, so nothing else would catch a bad copy, and the runtime failure is silent. |
| `test/unit/workflows.test.js` | Reads both workflow files as text, without comments: every action pinned to a commit; `release.yml` grants nothing by itself and has exactly its three jobs, `publish` and `release` word for word as in the test; `test` and `ci.yml` may only read; no `registry-url`, `environment` or `--tag latest`. **A change to `release.yml` outside the `test` job has to be made in the test too.** Nothing else would notice a slip in it before a tag is pushed. |
| `test/integration/platform-state.test.js` | Missing config, failed bootstrap, multi-instance isolation, and the tiles and writes of the platform |
| `test/integration/bootstrap.test.js` | REST login → GraphQL owned[] → callback (full happy + error paths) |
| `test/integration/poll.test.js` | getStatus refreshes cache; multiple polls don't duplicate |
| `test/integration/error-recovery.test.js` | Failed poll cache preservation + 401 token-refresh sequence |
| `test/integration/homebridge-loadtime.test.js` | `registerPlatform` smoke with a fake homebridge shim |
| `test/live/api.test.js` | Opt-in live API tests (gated by `WARMUP_LIVE_TEST=1`) |
| `test/fixtures/*.json` | Sanitized API response samples (REST login + GraphQL owned/unpaired/error/mutation). **Keep `graphql.owned.json` in step with `GQL_OWNED_AND_ROOMS`** — it silently went three releases stale before v3.12.0, leaving the newer fields with no integration coverage. |
| `test/helpers.js` | Shared test utilities (fetch stubbing, response builder, fixture loader) |
| `test/simulated-warmup.js` | A stateful stand-in for the Warmup cloud, for tests that drive the real client with only `fetch` replaced. It can answer late, refuse, act without answering, show a change later, and be changed from outside. Where real behaviour has not been observed, its comments say what it assumes |
| `test/integration/simulated-warmup.test.js` | Holds the simulated Warmup to what other tests rest on |
| `test/integration/room-id.test.js` | Each per-room call with no usable room id sends nothing and rejects |
| `test/simulated-homebridge.js` | A minimal Homebridge for running the platform with the real client. Like HAP, it reports a write to a characteristic with no handler as a success |
| `test/integration/failed-start.test.js` | Changes are refused until a start succeeds; the retry waits; refused credentials; `shutdown()` |
| `test/integration/room-state.test.js` | What a write is judged on (the last write or a reading), shared readings, readings that fail, what Heat holds, and stopping |
| `test/integration/random.test.js` | 1000 random runs from fixed seeds; a run that breaks a rule is printed with its steps. `RANDOM_SEED=n` runs one alone |
| `test/integration/switches.test.js` | The two switches: their order among room changes, what they leave the plugin believing, when Frost Protection off is sent, and the tiles around them |
| `test/integration/countdown.test.js` | The countdown with the real client: overrides started in the app and in `timed` mode, refused writes, rooms not on an override, and a restart half way |
| `test/integration/screen.test.js` | The optional Screen light: which tiles have one, what is sent, what a reading shows, and that the thermostat is unaffected |
| `test/integration/screen-levels.test.js` | The two screen brightness settings: when a level is sent, what is remembered and saved, values that are refused, failed sends, stopping, and the Screen light beside them |
| `tools/probe-fields.js` | Maintainer-only. Probes candidate GraphQL fields against a real account, one field group per query so a gateway rejection isolates itself. Produced the 2026-08-28 field survey. Excluded from the npm tarball. |
| `docs/research/permanent-hold.md` | Research behind the 4.0 permanent hold and display settings. Excluded from the npm tarball. |
| `tools/probe-hold.js` | Maintainer-only hardware check for 4.0. Read-only by default; `--write --room NAME` tests `deviceFixed`, brightness, the lock query and an override running out on one room, then restores it. Excluded from the npm tarball. |
| `tools/probe-screen.js` | Maintainer-only, read-only. Lists the screen-brightness settings (and `lockCode`) the live API exposes, and reads them per room. Excluded from the npm tarball. |
| `test/unit/probe-hold.test.js` | Proves the probe puts the room back from every starting mode, after an interrupt and after failed writes, and reports it when it can't |
| `test/hbConfig/config.json` | Sandbox Homebridge config for `npm run watch` (gitignored; the copy at HEAD has placeholder credentials) |
| `test/hbConfig/auth.json` | Sandbox Homebridge-UI account for `npm run watch` — **gitignored since v3.12.1**; Homebridge UI regenerates it on first run |
| `.github/workflows/ci.yml` | Lint + test + smoke on Node 22/24/26, every push + PR |
| `.github/workflows/release.yml` | Tag-driven npm publish + GitHub Release |
| `eslint.config.mjs` | ESLint v9 flat config |
| `package.json` | Package metadata, scripts, deps |
| `config.schema.json` | Homebridge UI form-based config editor |
| `LICENSE` | Apache-2.0, with both copyright lines filled into the appendix |
| `NOTICE` | Attribution for the original plugin (NorthernMan54) and the vendored `fakegato-history` (simont77). Ships in the npm tarball. |
| `README.md` | User-facing docs (install, config, supported models, migration) |
| `QA_TESTS.md` | Manual pre-release checklist |
| `CHANGELOG.md` | Release history (Keep a Changelog) |
| `ROADMAP.md` | Development plan (M1–M8, with shipped/open status per milestone) |
| `AGENTS.md` | Pointer to this file and to `.agents/` |
| `.agents/` | Roster, working rules, queue, decisions and seat briefs. Excluded from the npm tarball; `.agents/local/` is git-ignored too |
| `CLAUDE.md` | This file — project memory for Claude Code |
