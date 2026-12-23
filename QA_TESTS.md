# QA — Manual pre-release checklist

Run this on the real Homebridge host before tagging a release. The automated test suite catches code regressions; this catches **wire-format drift** on the Warmup cloud side and HomeKit integration issues that mocks can't see.

Budget: ~15 minutes per release, not counting [section 5c](#5c-new-in-40-what-only-a-real-host-can-show), which involves waiting and, in places, the whole house.

---

## 0. Pre-flight

- [ ] Working from a clean `git status` on the release branch
- [ ] `package.json` `version` matches the planned tag (e.g. `3.0.0` for tag `v3.0.0`)
- [ ] `CHANGELOG.md` has an entry for the new version, dated the day it is tagged
- [ ] `package.json` `repository.url` matches the GitHub repo URL exactly (sigstore provenance is strict — see CHANGELOG note for v2.1.0)
- [ ] `npm run lint` clean
- [ ] `npm test` all green (offline + integration)
- [ ] Live tests pass:
      `WARMUP_LIVE_TEST=1 WARMUP_USERNAME=… WARMUP_PASSWORD=… npm test`
- [ ] Working git SHA noted for rollback: `_______________`

## 1. Install on the Homebridge host

```bash
# Latest published from npm (preferred)
sudo npm install -g homebridge-warmup4ie-v2@<version>

# Or pin to a specific commit:
sudo npm install -g github:nookied/homebridge-warmup-v2#<sha>

sudo systemctl restart homebridge   # or: hb-service restart
sudo journalctl -u homebridge -f --since '1 minute ago'
```

- [ ] No errors during plugin load (`Loaded plugin: homebridge-warmup4ie-v2@<version>`)
- [ ] `[WarmUP] Logging into warmup4ie...` followed by `[WarmUP] Found N room(s)` — N matches the Warmup / MyHeating app
- [ ] One `[WarmUP] Adding <name>` line per room — **only for accessories new to this host.** On an upgrade with a populated cache you get `Loaded N cached accessories` instead and no `Adding` lines; that is correct, not a failure
- [ ] No `Warmup API:`, `Warmup HTTP`, or `Warmup GraphQL:` errors in the first minute
- [ ] No `TypeError`, `ReferenceError`, unhandled promise rejection

## 2. Smoke (Home app)

Open the iOS Home app:

- [ ] All N thermostat tiles appear in the room they were assigned to
- [ ] Each tile shows current temperature within ±0.5 °C of the value on the physical thermostat display (that display shows **ambient temperature**; the *setpoint* is only visible in the Warmup app)
- [ ] **Readings are live, not frozen.** Note a couple of current temperatures, wait two polling intervals, and check they have moved (or at least that the room genuinely has not changed). Since v3.12.0 a missing reading is *skipped* rather than published, so a mis-normalized field shows as a stale-but-plausible number with nothing in the log — a frozen tile is the only symptom
- [ ] Each tile shows the correct target temperature
- [ ] Tap a tile to open it: target/current temperatures, mode buttons all visible
- [ ] The paired `<name> Air` (or `<name> Floor`) temperature sensor shows the reading the Thermostat tile is not showing
- [ ] Accessory info (long-press tile → ⓘ): Manufacturer = "Warmup", Model = "Wi-Fi Thermostat", Serial = `warmup4ie-<roomId>`
- [ ] Firmware in that same panel shows the **device** firmware from `appFw` (a value like `29.175`), *not* the plugin version. Since v3.5 the plugin version is only the fallback, used when `appFw` is absent or does not parse as `N.N.N`. Seeing the plugin version on every room means `appFw` is not coming through

## 3. Control — single room (do these for ONE room first)

> **Setpoints are not visible on the device.** The physical thermostat
> displays ambient room temperature; the target only appears in the Warmup
> app. Verify every setpoint change there, not on the wall unit.
>
> **Successful control actions log nothing.** `Set TargetTemperature` /
> `Set HeatingCoolingState` / `Set ChildLock` are emitted at `debug` level, so
> they are invisible unless Homebridge debug mode is on. Only *failures* log,
> at `error` level. So for this section the pass signal is **the Warmup app
> (or the device, for Off) reflecting the change + no new error lines** — do
> not go hunting for confirmation lines that were never going to appear.


Run sections 3 to 5 with the default `holdMode` (`"permanent"`), except where `"timed"` is named.

- [ ] **Drag target temperature slider** in a room on its schedule → the Warmup app shows the room held at that temperature, not a timed override, and the Home tile shows Heat
- [ ] **Slider drag-and-drop is debounced** — drag fast across many values; only the *final* value is sent (one network call, not N) — check Homebridge log
- [ ] **The hold stays** → still there after more than `duration` minutes
- [ ] **Tap Off button** → physical thermostat display goes "OFF"; floor heating stops
- [ ] **Tap Heat button** → the room is held at the temperature last chosen for it; it does not return to the schedule
- [ ] **Tap Auto button** → the room resumes its schedule

### `holdMode: "timed"`

Set `"holdMode": "timed"` and `"duration": 5`, and restart all of Homebridge.

- [ ] **Change the temperature** → the Warmup app shows an override
- [ ] **Override duration is correct in local time** *(UTC-shifted in upstream 0.1.0–0.1.1)* → it expires 5 minutes later by your local clock and the room returns to its schedule. The plugin sends `minutes`, not an `until` time, so this should not depend on DST or timezone
- [ ] Set both settings back and restart

## 4. Control — multi-room (skip if you only have one room)

**Behaviour change in v3.0:** Off is now **per-room** (was location-wide in v2 and earlier). Verify this works correctly.

- [ ] Tap **Off** on **one** room → only that room shows "Off" in HomeKit; **other rooms continue normally** (physical thermostats unaffected)
- [ ] Tap **Off** on a **second** room → both rooms now off; remaining rooms still operating
- [ ] Tap **Heat** on the first off-room → only that room is held at its chosen temperature; the second off-room stays off
- [ ] If you want the v2 "all rooms off" behaviour, build a HomeKit Scene that turns Off on every thermostat at once
- [ ] *(Side check)* In the Warmup mobile app, the same per-room off behaviour is observable — our v3 matches the app's default

## 5. Regression sentinels (must verify each release)

These are bugs that broke previous versions. Verify they stay fixed:

- [ ] **Off command actually stops heating** *(broken in upstream 0.1.0–0.1.1)* — confirm physical thermostat display goes "OFF" and floor stops heating
- [ ] **Override duration** — only with `"holdMode": "timed"`; checked in section 3
- [ ] **API errors surface to HomeKit** — edit `config.json` to use bad credentials and restart. Tiles from the earlier run stay. Tap one: the Home app shows an error, and the log says to correct the email or password and restart. Restore the credentials afterwards
- [ ] **Per-room Off works** *(v3.0 unlock; was location-wide in v2)* — see section 4

## 5b. New in v3.12.0 (verify once, then fold the keepers into section 5)

Everything here is new behaviour or a fix that offline tests cannot fully
prove. Each is written so a failure is unambiguous.

- [ ] **Bad-password error is readable** — set a deliberately wrong password in `config.json`, restart, and check the log. Expect `Warmup API: invalid email or password (errorCode 101)`. A bare `Warmup API: {"result":"error"}` means the decoding regressed. Restore the correct password afterwards.
- [ ] **Room added without a restart** — with Homebridge running, create a new room in the MyHeating app. Within one `refresh` interval (default 60 s) the log should show `Warmup room list changed — reconciling accessories` and `Adding <name>`, and the tile should appear in the Home app. **No restart.**
      *Needs a spare, unpaired thermostat: MyHeating will not create a room without pairing a device to it. Do **not** delete and re-add a real room to force this — that is live heating. If no spare hardware is available, skip and rely on the integration coverage noted in the release log.*
- [ ] **Room removed without a restart** — delete that room again in the MyHeating app. Within one interval: `Removing stale accessory: <name>`, and the tile disappears. *(Same hardware caveat as above.)*
- [ ] **No log/disk churn when nothing changes** — leave it idle for 5+ minutes. `Warmup room list changed` must appear **only** when you actually add or remove a room. Repeated occurrences mean the change detection is misfiring and Homebridge is rewriting its accessory cache every poll.
- [ ] **Renaming still behaves as before** — rename a room in the Home app. It must *not* be reverted on the next poll (only on restart, as in previous versions). Reversion within a minute means the change detection is wrongly treating names as identity.
- [ ] **Rapid successive setpoint changes land in order** — set 20 °C, wait ~2 s, set 24 °C, wait for the poll. **Read the setpoint in the Warmup app, not off the thermostat** (the device display shows ambient room temperature, not the target). It must end at **24 °C**; ending at 20 °C is the write-ordering race returning. Note this failure is *silent* — both writes succeed and nothing is logged — so the app reading is the only signal.
- [ ] **`disableHistory` still does its job** — **do not expect the old 65 MB.** That saving moved into the baseline in v3.13.1: vendoring removed `googleapis` for everyone, so the Pi 5 figures that used to demonstrate this toggle (172–179 MB → 107–108 MB) now describe history being *enabled*. What the option still skips is a history service per room, its timer and their periodic persist writes, which has not been measured since the change — so check behaviour, not the number. Set `"disableHistory": true`, **restart all of Homebridge** (see the warning below), then confirm no `*_persist.json` files are being updated and that every thermostat tile still reads and controls normally; only Eve.app graphs should be gone. If you do measure the new delta on real hardware, record it here and quote it in the README and `config.schema.json`, which deliberately quote no figure today.

> ⚠️ **A config change does not reach a plugin running in a child bridge until
> Homebridge is fully restarted.** Restarting only the child bridge — via the
> UI button, or by killing its PID — makes the *parent* respawn it from the
> config the parent still holds in memory, so `config.json` is never re-read
> and the edit appears to do nothing. This cost a full round of measurements
> during v3.12.1 QA: two runs came out identical and looked like a broken
> toggle, when the toggle had simply never been applied. Use
> `sudo systemctl restart homebridge`.

> Node RSS is inflated for the first minute or two after start and then
> settles. Compare like-for-like uptimes or the startup spike will drown the
> difference — a 1-minute reading came in *higher* with the option enabled.
- [ ] **Eve history still works with the default** — set `disableHistory` back to `false`, restart, open Eve.app, and confirm the temperature history graph is still populating. This is the path the lazy load could plausibly break.
- [ ] **Uncommissioned room** *(only if you can make one)* — create a room in the MyHeating app but pair no thermostat to it. The tile should appear as **not responding / inactive** rather than showing a plausible-looking idle thermostat, and must not log HAP "illegal value" warnings.

## 5c. New in 4.0: what only a real host can show

Use the default `holdMode`, with Homebridge debug mode on, so the log shows each `Set …` line and when it arrived. Record what happened beside each item: several have never been observed. Anything seen to differ from the README or the `CHANGELOG.md` entry is corrected there before the tag.

For 4.0.0 the owner chose to release without running what is left of this section ([decision 37](.agents/decisions.md)). What has not been seen is listed in the `CHANGELOG.md` entry.

**Vacation**

- [ ] **Vacation Mode off with no vacation on** → hold one room, note what every room is doing, then turn Vacation Mode off from a scene (it needs `disableVacationSwitch` to be `false`). No room changes: the hold stays and Off rooms stay Off. Put the rooms back if any did change

**Holds and timing**

- [ ] **A hold above the room's temperature** → the floor heats, and the hold is still there after more than `duration` minutes. Note what the wall thermostat shows during it
- [ ] **Tap to tile:** change a temperature → note how long until the Warmup app and the Home tile agree. The tile does not go back to the old value in the seconds after
- [ ] **A held room set to Auto** → the tile shows the schedule's temperature within about 20 s
- [ ] **An Off tile** → note its temperature, then tap Heat: the room is held at that temperature. With a comfort temperature set in Warmup, the number is not 5 °C. Note in the log whether a temperature arrives too when only Heat is tapped
- [ ] **A temperature set on an Off tile** → still on the tile 20 seconds later, and the room stays off
- [ ] **Hold, restart, Off, Heat:** hold a temperature, restart Homebridge cleanly, tap Off, then Heat → the held temperature returns
- [ ] **A room turned off in the Warmup app**, then given a temperature in Home within the next minute → it stays off. Repeat with Off set on the wall thermostat, which may take about a minute to reach Warmup, and note how soon the plugin sees it
- [ ] **Countdown:** start an override of 15 minutes or more in the Warmup app → the time left, in an app that shows it, goes down. `node tools/probe-hold.js` (read-only, from a checkout) at once and ten minutes later shows whether Warmup's own number moves

**Scenes and Siri** (note for each whether the lines in the log arrive together)

- [ ] **Off scene** that also carries a temperature → the room is off, and still off a minute later. Note how far apart the two arrive, and whether the scene's number is on the tile afterwards
- [ ] **Scene with Heat and a temperature** → one hold at that temperature
- [ ] **Scene with Auto and a temperature** → the schedule. If the two arrive apart, the temperature may start a hold: report it
- [ ] **A scene with Heat, saved before 4.0 while an Off tile showed 5 °C** → the room is not held at 5 °C
- [ ] **A scene with Heat saved from an Off tile** → the room is held at the number the tile showed, even after another temperature has been chosen for it
- [ ] **Siri, "set to 21"** on an Off room → note what arrives. With a temperature alone the room stays off; with Heat as well it is held at 21

**Frost Protection and Vacation — WHOLE HOUSE.** These change every room. Turning Frost Protection off returns every room to its schedule, held and Off rooms included, so Off rooms can start heating. Note each room's state first, and put it back afterwards.

- [ ] **WHOLE HOUSE — Frost Protection on** → the switch is still on after two polls. If it goes back to Off while the Warmup app shows Frost Protection, the plugin is looking for the wrong name. Note what a tile shows
- [ ] **WHOLE HOUSE — while it is on:** Heat on one room, Auto on another, a temperature alone on a third → note what each does in the Warmup app
- [ ] **WHOLE HOUSE — Frost Protection off** → note what each room returns to, held and Off rooms included
- [ ] **WHOLE HOUSE — Vacation Mode on**, with one room held beforehand; repeat the three changes; then **off** → note what each room returns to, the held one included
- [ ] **WHOLE HOUSE — a scene with the Frost Protection switch and two rooms**, one of them set Off → note whether it arrives together and where each room ends

**Child lock**

- [ ] Lock from Home → the thermostat's screen refuses touch; unlock → it accepts it again. No `Set ChildLock … failed` in the log. Note whether the screen asks for a code

**Screen light** (set `"enableScreenBrightness": true` and restart all of Homebridge)

- [ ] `<room> Screen` appears, and dimming it changes the thermostat's screen
- [ ] **Off** → note whether the screen goes dark or stays faintly lit, and whether a touch wakes it. If the command is refused, or the screen does not wake, do not release it like this
- [ ] **On** → the earlier level returns
- [ ] Change the brightness on the thermostat → Home shows it after a poll, allowing about a minute for Warmup to receive it
- [ ] Set it back to `false` and restart → the lights are gone

**Screen brightness levels** (set `"screenLevelInUse"` and `"screenLevelStandby"` to levels the thermostats are not at, and restart all of Homebridge)

- [ ] Both levels reach the screens: touch a thermostat for the level in use, leave it alone for standby. The log has one `… sent` line for each room and setting, and no `failed`
- [ ] Change one level on a thermostat and restart → it stays, and the log has no `… sent` line
- [ ] Empty both settings and restart → nothing changes on the screens

## 6. Edge cases

- [ ] **Internet drop**: disable internet on the Homebridge host for 2 minutes, observe `Warmup network error` log lines (no crash, no zombie callbacks). Re-enable; next poll succeeds, tiles update.
- [ ] **Token expiry simulation** *(if testable)*: rotate your password in the Warmup app while Homebridge is running; the next poll should fail (`Warmup HTTP 401` or `Warmup API`); after restart, recovery works. *(Or trust the unit-test coverage of token-refresh logic.)*
- [ ] **Homebridge restart**: `sudo systemctl restart homebridge`; all rooms re-appear in HomeKit without re-pairing.
- [ ] **Rapid taps**: tap Off → Heat → Off → Heat in rapid succession (< 2 sec) → the last tap counts: the room ends held. Each tap succeeds or shows an error.
- [ ] **Stale upstream install**: if upgrading from `homebridge-warmup4ie@0.1.x`, confirm there are no duplicate accessory tiles. If duplicated, clear via Homebridge UI → Settings → Remove Single Cached Accessory.

## 7. Rollback test (do once per major version, not per patch)

- [ ] Rolling back from 4.0: first set held rooms to Auto, and if the Screen light is on, set `enableScreenBrightness` to `false` and restart
- [ ] Verify `sudo npm install -g homebridge-warmup4ie-v2@<previous-version>` works
- [ ] After rollback, confirm previous version's behaviour returns
- [ ] Document the previous-good version + SHA in the GitHub Release notes

## 8. After the tag

- [ ] `npm view homebridge-warmup4ie-v2 dist-tags` shows `latest` on the new version, and no `beta`
- [ ] The GitHub release is not marked "Pre-release"
- [ ] On the host, the Vacation Mode and Frost Protection tiles, where shown, give the new version's number as their firmware

---

## Sign-off

- [ ] All sections passed
- [ ] Date / tester / version: `_____________________________________________`
- [ ] Released with `npm version patch|minor|major`, then `git push --follow-tags`; the publish workflow started
- [ ] npm package visible at https://www.npmjs.com/package/homebridge-warmup4ie-v2 with the new version
- [ ] GitHub Release published

If any item failed, do **not** tag. File an issue in the repo, fix on the branch, re-run the suite, and try again.

---

## Release log

Keep the checklist above blank and reusable; record each release's actual
result here, including what was *not* run.

### v4.0.0 — 2026-12-23

Released without a beta, straight to `latest` ([decisions 36 and 37](.agents/decisions.md)).

Run: lint, the offline tests (914 passed) and smoke; the four read-only live tests at `54e047e`; CI on Node 22, 24 and 26 on `main`; a clean start on the Pi with six rooms. After the tag: npm `latest` is `4.0.0` with no `beta`, 18 files with provenance, and the GitHub release is not a pre-release.

Not run: the destructive live test, the rest of section 5c (Vacation Mode off among it), and the host check of the switch tiles' version number. What has not been seen on real hardware is listed in the `CHANGELOG.md` entry.

### v3.13.1 — 2026-08-30 (field-verified on 2026-08-28)

Vendored `fakegato-history`, Google Drive backend removed. Tested by packing
the tarball and installing it on the live Pi 5 — i.e. exactly what a user
would receive, not a git checkout.

**Passed**

| | before | after |
|---|---|---|
| plugin directory on the Pi | 211 MB | **392 kB** |
| child-bridge RSS (settled) | ~170 MB | **109.6 MB** |
| nested dependencies | 95 packages | `debug`, `ms` |
| `lib/googleDrive.js` shipped | — | absent |

- Clean startup: 6 rooms found, no errors of any kind, M8 sensor-mode
  diagnostic present.
- **Eve history is genuinely still working** — all six `*_persist.json` files
  updating on schedule, checked repeatedly over several minutes. This is the
  check that mattered: the test suite mocks the history module, so a bad copy
  would pass every offline test. The Drive removal touches
  `fakegato-storage.js`, which the `fs` path shares, so this had to be
  observed rather than inferred.
- The warmup child bridge is now the second-lightest of six on that host
  (109 MB, against 231 MB for another plugin and 216 MB for the main process).
  It was the heaviest before this change.

**Note on the estimate**

Predicted "~170 MB down to something like 60"; actual is **109.6 MB**. The
4 MB require figure came from a bare Node process, whereas a child bridge
carries HAP, the plugin and its own runtime regardless. The saving is real
(~60 MB, consistent with the earlier `disableHistory` measurement) but the
floor is higher than that figure implied. Quote the in-situ number.

**Test gate — 2026-08-30**

- `npm run lint` clean, `npm run smoke` loads, 163 offline tests pass.
- **Live API test: 158 passed / 1 skipped** against the real account, run from
  the vendored tree.
- **Shipped-artifact check.** Packed the 3.13.1 tarball, installed it into an
  empty tree with `--omit=dev`, and drove the vendored module from there: the
  install tree is `debug`, `ms` and the plugin; the factory loads; the fs
  round-trip is byte-intact; `lib/googleDrive.js` is absent and no Google
  module is ever loaded.
- **The new guard test was mutation-checked** — appending a syntax error to
  `fakegato-history.js` turns it red, so it guards something rather than
  merely passing.

The live run re-confirms rather than probes: the wire protocol is byte-identical
to 3.13.0, since vendoring touched `src/index.js` and `src/vendor/` and left
`src/lib/warmup4ie.js` alone. It was run anyway because the checklist asks for
it and it costs one command — and because "the query didn't change" is exactly
the assumption that would hide a change to the query.

**The hold is spent**

The tag was held so vendored third-party code would not land mid-review. The
Verified badge arrived on 2026-08-30 ([homebridge/plugins#1195](https://github.com/homebridge/plugins/issues/1195)),
and the reviewer's one piece of feedback was to ship this exact change — it
drops `googleapis` from the install, which matters most on the small hosts
this plugin runs on. So the reason for waiting resolved into a reason to go.

---

### v3.13.0 — 2026-08-28

M8: labelled secondary temperature reading. Released SHA to follow.

**Passed**

- **Live API test with the changed query.** 158 passed / 1 skipped — 156
  offline plus the 2 live cases. This is the run that matters for this
  release: `mainTemp`, `mainLabel`, `secondaryTemp`, `secondaryLabel` and
  `heatingTarget` were added to the plugin's *own* query, not just probed
  standalone, so the gateway had to accept the combined shape. It did.
- The live assertions cover the new fields by type: every temperature is a
  Number or `null`, never `undefined` and never a stray string.

- **The startup diagnostic, confirmed on real hardware.** After upgrading the
  Pi to 3.13.0:

  ```
  [WarmUP] Thermostat temperature is the air reading for: Room 1, Room 2,
           Room 3, Room 4, Room 5, Room 6
  ```

  Both branches behaved correctly: `heatingTarget` was read from all six live
  devices, and the "Air tile is redundant" hint was correctly **suppressed**
  because that host runs `disableAirSensor: true`.

- **No tile changed on upgrade**, which is the compatibility guarantee. With
  no second probe fitted, `secondaryTemp` is null, the value falls back to
  `airTemp` and the label stays "Air" — so nothing was renamed and nothing
  dropped out of a HomeKit scene.

**Not verified — offline coverage only**

- **The "Floor" path.** No floor-configured or dual-probe device was
  available, so the branch where `secondaryTemp` is a real reading and the
  tile is named "Floor" is exercised only by unit and integration tests. The
  air-mode, no-probe path — which is what every existing user hits, and the
  one that must not break — is verified on real hardware.
- The `900` sentinel filter keys on exactly `900`. Six devices on one account
  all reported exactly that. If some other model uses a different placeholder
  it would slip through as a real reading; unknown until another account is
  seen.

---

### v3.12.1 — 2026-08-28

Reliability + hygiene patch. Staged on a clean tree; released SHA `2143764`.

**Passed**

- **Live API test — the first time it has run in this cycle.** 149 tests
  total: 147 offline plus the 2 live cases, against a real Warmup account.
  This is the only check capable of detecting wire drift in Warmup's
  unofficial, unversioned API; everything else only proves the plugin still
  agrees with itself.

  What it confirms on real data: login and room fetch succeed; every
  normalized temperature is a Number or `null` (asserted as a type check, not
  `Number.isFinite(Number(v))`, which would pass for `null` since
  `Number(null)` is `0` — precisely the trap that produced fabricated 0 °C
  readings before v3.12.0); `minTemp < maxTemp` holds on real device data;
  `lock` is boolean-or-null and `outputStatus` number-or-null; and
  `getStatus()` refreshes the cache without changing room IDs.

  It also retroactively validates the v3.12.0 wire changes, since the staging
  HEAD contains all of them.
- Pre-flight verified mechanically: clean tree, changelog dated,
  `repository.url` matching the remote, `main` in sync with origin, lint,
  tests, smoke, and `npm audit` at zero vulnerabilities.

**Not run**

- **Live room add/remove: blocked, not skipped.** MyHeating will not create a
  room without pairing a thermostat to it, and no spare device is available.
  Deleting and re-adding a real room was rejected as a test method — it is
  live heating in an occupied house, and the coverage is not worth it.

  Compensating coverage: four integration tests drive the same path through
  the real platform code — room appears, room disappears, unchanged set does
  *not* rewrite the accessory cache, and a transient empty response does not
  tear out cached rooms. The first two were confirmed to **fail** against the
  pre-fix code, so they are genuine regression tests rather than tautologies.

  What that coverage does *not* reach, and what stays unverified until spare
  hardware exists: that real Homebridge/HAP accepts the dynamic
  register/unregister at runtime, and that the Home app tile actually appears
  and disappears. The plugin-side logic is proven; the HAP-side integration
  is inferred.
- **§2 Home-app visual smoke: passed.** All six tiles present and correct,
  current temperatures **updating across polls** rather than frozen.

  The liveness observation carries weight beyond a visual tick: since v3.12.0
  an absent reading is *skipped* rather than published, so a mis-normalized
  field would surface as a stale-but-plausible number with nothing in the
  log. Moving temperatures are the only available evidence that the
  `tenths()` / `toCelsius()` rewrite holds on live data over time.

  **Correction.** An earlier revision of this entry also credited the
  `<name> Air` sensors. That was wrong: inspection of the live host's
  `config.json` showed `disableAirSensor: true`, so the TemperatureSensor
  service is never created and there are no Air tiles to check. The
  String→Number `airTemp` normalization is therefore **not** exercised on
  this host — it remains covered only by offline tests.

  Not separately reported: the accessory-info panel (Manufacturer / Model /
  Serial / Firmware). Cosmetic.

- **Field coverage is narrower than the test host suggests.** The live host
  runs with `disableChildLock`, `disableVacationSwitch`, `disableFrostSwitch`
  and `disableAirSensor` all `true`, so only the Thermostat service is
  exercised in the field. Child lock, the Vacation and Frost switches, and
  the air sensor have offline coverage only. Worth knowing before treating
  "it works on the maintainer's system" as broad validation.
- **`disableHistory` memory saving: passed, and the published figure was
  wrong.** Measured on the live Pi 5, child-bridge RSS, settled, config
  applied by a full Homebridge restart:

  | | history on | `disableHistory: true` |
  |---|---|---|
  | child-bridge RSS | 172–179 MB | 107–108 MB |

  **~65 MB, about 38% of the process** — not the ~105 MB claimed in the
  README, `config.schema.json`, CLAUDE.md and the Verified application. That
  number came from requiring the module in an isolated Node process on a dev
  Mac, which overstates what a user actually saves. All repo docs corrected;
  the application comment left as-is (a footnote, not a load-bearing claim).

  Corroborated rather than inferred: fakegato's `*_persist.json` files stopped
  being written the moment the toggle took effect, so the module genuinely was
  not loaded.

  Two methodology traps hit along the way, both now documented in §5b: config
  changes do not reach a child bridge without a *full* Homebridge restart, and
  Node RSS is inflated for the first minute or two after start.

  Host state restored afterwards: `disableHistory` removed, Homebridge
  restarted, 6 rooms, 170 MB settled.
- **Decoded bad-password message: passed.** With a deliberately invalid
  password the live host logged exactly the intended line:

  ```
  [WarmUP] Warmup login/initial fetch failed: Warmup API: invalid email or password (errorCode 101)
  ```

  Before v3.12.0 that read `Warmup API: {"result":"error"}` — the useless
  output that motivated the fix. Confirmed on real hardware against the real
  Warmup API, not a fixture.

  Safe to repeat: a failed bootstrap sets `thermostats = null` and returns
  *before* `startPolling()`, so it is exactly **one** login attempt per
  Homebridge start — no retry loop hammering the account. Verified in the
  source before running it.

  The real password was swapped out and restored by copying a file backup, so
  it was never read or printed. Host verified healthy afterwards: 6 rooms, no
  leftover config artefacts.
- Still outstanding and *doable* without extra hardware: Eve history on the
  default path (needs Eve.app).

---

### v3.12.0 — 2026-08-28

Host: Raspberry Pi 5, Homebridge 2.4.0 (HAP 2.2.2), Node 24.20.0, plugin
running in a child bridge. 6 rooms. Released SHA `3c5e97f`.

**Passed**

- Pre-flight: clean tree, tag/version match enforced by CI, `CHANGELOG.md`
  dated, `repository.url` matches the repo, `npm run lint` clean,
  145 offline tests green, `npm audit` 0 vulnerabilities.
- Startup (§1): `Registering platform 'homebridge-warmup4ie-v2.warmup4ie'`,
  `Child bridge started successfully (plugin v3.12.0)`, `Logging into
  warmup4ie...` → `Found 6 room(s)` in ~1 s. Zero occurrences of
  `Warmup API:`, `Warmup HTTP`, `Warmup GraphQL:`, `TypeError`,
  `ReferenceError`, unhandled rejection, or HAP `illegal value`.
- Control (§3): **Off/On** confirmed against the physical thermostat.
  **27 °C setpoint** applied and matched.
- **Write-ordering (§5b): passed.** 20 °C then 24 °C in quick succession
  ended at 24 °C, read from the Warmup app; no errors. This exercises
  `enqueueAccessoryWrite`, the serialization added in this release — the
  fix for a race that would otherwise have left the device on the older
  setpoint silently. Note the readout came from the Warmup app: the wall
  unit displays ambient temperature and never shows the target, so it
  cannot be used to verify a setpoint.
- Implicit confirmation of the v3.12.0 temperature-normalization rewrite:
  HomeKit rejects setpoints outside `TargetTemperature`'s
  `minValue`/`maxValue`, so 27 °C being accepted and applied proves
  `minTemp`/`maxTemp` normalized to a sane range from real device data.

**Weak evidence — do not treat as passed**

- No `Warmup room list changed` line appeared, which is what a stable 6-room
  account should produce. But the exported log ends ~1 s after startup, so
  almost no steady-state runtime was actually observed. Re-check the
  no-churn item in §5b over a window of at least 10 minutes before ticking
  it.

**Not run — carried forward**

- **Live API test** (`WARMUP_LIVE_TEST=1`). No credentials were available in
  the session that cut the release, so **v3.12.0 shipped to npm without it.**
  It was subsequently run against the v3.12.1 staging HEAD — which contains
  everything 3.12.0 shipped — and passed. See the v3.12.1 entry below. The
  gap was real at the time and is recorded here rather than erased.
- Live room add/remove, `disableHistory` memory saving, Eve history on the
  default path, the decoded bad-password message, §2 Home-app visual smoke.

**Observations (pre-existing, on v3.11.0 — not introduced by this release)**

- 7 × `Warmup network error: The operation was aborted due to timeout` across
  26–28 Aug — the client's 10 s `AbortSignal.timeout` firing. Each costs one
  poll cycle. **Addressed in v3.12.1:** timeout raised to 20 s, plus an
  in-flight guard so the longer timeout cannot let polls overlap.
- A 50-minute block of `fetch failed` on 26 Aug (15:30–16:20) ending in a
  restart. Unknown whether it would have self-recovered; if it recurs,
  determine that before assuming the poll loop recovers on its own.
