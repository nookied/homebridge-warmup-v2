# homebridge-warmup4ie-v2

[![verified-by-homebridge](https://img.shields.io/badge/homebridge-verified-blueviolet?color=%23491F59&style=flat)](https://github.com/homebridge/homebridge/wiki/Verified-Plugins)
[![npm](https://img.shields.io/npm/v/homebridge-warmup4ie-v2.svg)](https://www.npmjs.com/package/homebridge-warmup4ie-v2)
[![Apache 2.0](https://img.shields.io/npm/l/homebridge-warmup4ie-v2.svg)](LICENSE)

Homebridge plugin for **[Warmup Wi-Fi underfloor-heating thermostats](https://www.warmup.com/thermostats)**.

Despite the legacy name (the original plugin was authored in 2019 when the 4iE was Warmup's only smart thermostat), this works with every Warmup Wi-Fi thermostat that connects to the `my.warmup.com` cloud / MyHeating app. See [Supported thermostats](#supported-thermostats) below.

This is a **maintained fork** of [`homebridge-warmup4ie`](https://github.com/NorthernMan54/homebridge-warmup4ie) (NorthernMan54), which became broken at version 0.1.0–0.1.1 in late 2024 and has not been updated since. The original silently rejected the `Off` HomeKit command (location turn-off API was sending the wrong body) and overrode temperatures in UTC instead of local time. This fork restores the working behaviour, replaces the deprecated `request` HTTP library with native `fetch`, and adds a real test suite.

That plugin is the reason this one exists. [NorthernMan54](https://github.com/NorthernMan54) reverse-engineered the Warmup cloud API in 2019, worked out the room-to-Thermostat mapping this plugin still uses, and maintained it for five years. The regressions described above are why the fork was made — they are not a verdict on the work they broke. This repository's git history begins with those commits and keeps them intact, and the Apache-2.0 licence and copyright are carried forward in [LICENSE](LICENSE) and [NOTICE](NOTICE).

If you have `homebridge-warmup4ie` installed, **uninstall it first** before installing this package — see [Migration](#migration) below.

## Supported thermostats

Anything that pairs with the **MyHeating app** (or signs into [my.warmup.com](https://my.warmup.com)) goes through the same cloud API and is supported:

| Model | Status | Notes |
|---|---|---|
| **[4iE Smart Wi-Fi](https://www.warmup.com/warmupedia/products/4ie-smart-wifi-thermostat)** | Discontinued (replaced by 6iE) | First Warmup Wi-Fi thermostat (~2014). Dual floor probes (`floor1Temp` + `floor2Temp`). |
| **[6iE Smart Wi-Fi](https://www.warmup.com/6ie-smart-wifi)** | Discontinued (replaced by 7iE) | Colour touch screen. Single floor probe. Existing installed units remain supported through MyHeating. |
| **[7iE Smart Matter Wi-Fi](https://www.warmup.com/7ie-smart-matter-wifi-thermostat)** | Active (flagship) | Latest model; supports Matter natively (you may not need this plugin if you pair via Matter). |
| **[Element Wi-Fi](https://www.warmup.co.uk/thermostats/smart/element-wifi-thermostat)** | Active | Touch-button entry-level smart thermostat. |
| **[Terra Wi-Fi](https://www.warmup.com/thermostats/terra-wifi-thermostat)** | Active | Eco-line smart thermostat. |
| Rebadged OEM units | Active | Laticrete, Rointe, Porcelanosa, Equus, Savant — same firmware, same API. |
| **Tempo** (programmable, non-Wi-Fi) | — | **Not supported** — no cloud connectivity. |

The Warmup cloud API uses a single thermostat shape internally (the GraphQL schema's type is named `Thermostat4iE` for legacy reasons). Model-specific features like the 4iE's second floor probe simply return null on single-probe units; the plugin treats them uniformly.

## Why this fork exists

The 0.1.0 rewrite of the original plugin (PR #7, "Beta 0.1.0 - HB 2.0 support") simplified two wire-format details that the Warmup cloud API silently rejects:

- The `setModes locMode: "off"` body lost five required filler keys (`holEnd`, `holStart`, `holTemp`, `fixedTemp`, `geoMode`). The API responds with `200 OK` + `{status:{result:"error"}}` — the plugin treated that as success, so HomeKit reported "Off" while the thermostats kept heating.
- The override `until` time switched from local-time `HH:MM` to UTC, making boost overrides expire at the wrong wall-clock time.

Both regressions were verified byte-for-byte against the [Python reference implementation](https://github.com/alex-0103/warmup4IE) and fixed in this fork's first release. See [CHANGELOG.md](CHANGELOG.md) for the full restoration story.

## Install

**Requires** Node.js 22, 24, or 26 and Homebridge 1.6+ or 2.x. Node 18 and 20
are past end-of-life and Homebridge 2.4 no longer runs on them; if you are
still on one, upgrade Node before installing.

```bash
sudo npm install -g homebridge-warmup4ie-v2
```

Or via the Homebridge UI: search for **homebridge-warmup4ie-v2** in the plugin browser. Works for any model in the [Supported thermostats](#supported-thermostats) table.

To install straight from git instead of npm (e.g. to pin a specific commit):

```bash
sudo npm install -g github:nookied/homebridge-warmup-v2#<sha>
```

### The 4.0 beta

4.0 is in beta. Install it with `sudo npm install -g homebridge-warmup4ie-v2@beta` and restart Homebridge. Read [Upgrading from 3.x](#upgrading-from-3x) first, expect rough edges, and please report them in [GitHub issues](https://github.com/nookied/homebridge-warmup-v2/issues).

To go back: set held rooms to Auto and, if you turned the [Screen light](#screen-brightness) on, set `enableScreenBrightness` to `false` and restart Homebridge. Then run `sudo npm install -g homebridge-warmup4ie-v2@latest` and restart again. A scene saved in 4.0 from the tile of a room that was Off can carry a real temperature, such as 21 °C. In 3.x a scene that turns a room Off and carries a temperature can turn the heating on for `duration` minutes, so after going back, save such scenes again or delete them. After 4.0.0 is out, `beta` still points at the last beta, so move on with `@latest`.

## Configuration

Add a platform entry to your Homebridge `config.json`:

```jsonc
{
  "platforms": [
    {
      "platform": "warmup4ie",
      "name": "WarmUP",
      "username": "you@example.com",
      "password": "your-my.warmup.com-password",
      "refresh": 60,
      "holdMode": "permanent"
    }
  ]
}
```

| Key | Required | Default | Notes |
|---|---|---|---|
| `platform` | yes | — | Must be exactly `"warmup4ie"` (the platform identifier — same as the original plugin, so existing configs migrate without edits) |
| `name` | yes | — | Display name in Homebridge logs |
| `username` | yes | — | Your my.warmup.com email |
| `password` | yes | — | Your my.warmup.com password |
| `refresh` | no | `60` | API polling interval, seconds. A change made from HomeKit is also read back about 2 seconds later, and again about 15 seconds later |
| `holdMode` | no | `"permanent"` | What a temperature set in HomeKit does. `"permanent"`: it stays until Auto, Off or another temperature. `"timed"`: it lasts `duration` minutes, then the schedule resumes. Any other value counts as `"permanent"` and is warned about once at startup. See [Temperature changes](#temperature-changes) |
| `duration` | no | `60` | Only with `"holdMode": "timed"` — override duration, minutes: how long a temperature change stays active before the schedule resumes |
| `disableChildLock` | no | `false` | Hide the per-thermostat **Lock** tile, if you don't want it or your thermostat ignores the lock command. Removes any cached lock services on next launch. |
| `disableVacationSwitch` | no | `false` | Hide the location-wide **Vacation Mode** switch. Removes the cached accessory on next launch. |
| `disableFrostSwitch` | no | `false` | Hide the location-wide **Frost Protection** switch. Removes the cached accessory on next launch. |
| `disableHistory` | no | `false` | Turn off the Eve.app history graphs. **Worth enabling if you don't use Eve** — it skips a history service per room, its timer, and the history files written periodically to the Homebridge storage directory, which is worth having on an SD-card host. See [Memory use](#memory-use) below. No HomeKit characteristic changes either way. |
| `disableAirSensor` | no | `false` | Hide the standalone **"Air"** temperature-sensor tile. See [Which temperature am I looking at?](#which-temperature-am-i-looking-at) — if your thermostat is in **air** mode the tile duplicates the Thermostat exactly and you can safely turn it off; in **floor** mode it is the only place to see air temperature. Removes any cached air-sensor services on next launch. |
| `enableScreenBrightness` | no | `false` | Add a dimmable light per thermostat for the brightness of its screen. See [Screen brightness](#screen-brightness). Turning it off again removes the lights on next launch. |
| `screenLevelInUse` | no | empty | How bright every thermostat's screen is while in use, `1` to `10`. Sent once when set or changed; empty, the plugin does not touch it. See [Screen brightness levels](#screen-brightness-levels) |
| `screenLevelStandby` | no | empty | The same while nobody is using the screen, `0` to `10`; on the one thermostat tried, `0` was blank and woke on touch. See [Screen brightness levels](#screen-brightness-levels) |

### Which temperature am I looking at?

The Thermostat tile's **Current** reading is whatever your device *regulates
on* — which depends on how the thermostat was commissioned:

| Device sensor mode | Thermostat tile shows | The `Air` tile shows |
|---|---|---|
| **Air** | air temperature | the same value — redundant, safe to hide |
| **Floor** | floor temperature | air temperature — the only place to see it |

**Since v3.13 the plugin tells you**, once per startup, in the Homebridge log:

```
[WarmUP] Thermostat temperature is the air reading for: Living Room, Bedroom, ...
[WarmUP] The separate Air tile duplicates the Thermostat reading for 6 room(s) —
         set "disableAirSensor": true to hide it
```

The separate temperature tile always shows the reading the Thermostat is
**not** showing, named from the device's own word for it:

| Device sensor mode | Second probe fitted? | The extra tile |
|---|---|---|
| Air | yes | **`<room> Floor`** — floor temperature |
| Air | no | `<room> Air` — duplicates the Thermostat; safe to hide |
| Floor | yes | `<room> Air` — air temperature |

A device with no second probe reports a placeholder rather than a real
temperature. The plugin recognises it and falls back to the air reading, so
you never see a fictitious value.

### Energy graphs may show nothing

If you use Eve.app, the cumulative energy figure comes from Warmup's own
`total` field. On at least one real account that field returns **zero for
every room**, so the graph stays flat regardless of usage. It may require
tariff details to be configured in the MyHeating app first. Nothing in the
plugin can work around it — the number simply is not being reported.

### Memory use

This plugin has **one** runtime dependency (`debug`) and installs in well
under a megabyte. The Eve.app history support that would normally pull in a
Google APIs client — around 228 MB of `node_modules` — is vendored with that
backend removed, so you never download or load it.

If you don't use Eve.app you can skip the history service entirely:

```json
"disableHistory": true
```

That saves a few more MB of memory and a little startup time. Nothing else
changes — every HomeKit control and reading behaves identically, and history
already written to disk is left untouched, so you can turn it back on later.

**A config change only reaches a plugin running in a child bridge after a full
Homebridge restart.** Restarting just the child bridge respawns it from the
config the parent already holds in memory, so the edit appears to do nothing.

## Recommended: enable Child Bridge

The Warmup cloud API is occasionally slow (2–5 s for write operations). Running this plugin in a Homebridge **Child Bridge** isolates it from your other plugins, so a slow Warmup API call can't block the main bridge or affect other accessories.

In the Homebridge UI: **Plugins** tab → click the gear icon on `homebridge-warmup4ie-v2` → **Bridge Settings** → enable **Child Bridge**. Restart when prompted. Each Child Bridge appears as a separate accessory in the Home app and will need its own pairing pin (shown in the UI).

This is optional but recommended for any account with multiple thermostats.

## Behaviour

### Temperature changes
What a temperature change does is set by `holdMode`.

**`permanent`, the default.** The temperature is held: the room stays at it until you choose **Auto** (back to the schedule), **Off**, or another temperature. Turning [Frost Protection](#vacation-mode-and-frost-protection) off ends it too.

- In a room that is **Off** — or under Frost Protection or Vacation, which HomeKit shows as Off — a temperature does not turn the heating on. It is kept for the next **Heat**. The tile of a room that is Off shows the temperature Heat would hold, so a temperature set there stays on it; under Frost Protection or Vacation the tile goes back to the temperature Warmup reports, raised to the room's minimum. The room's minimum, or anything below it, is the exception and is ignored there: a tile can show the minimum, and a scene saved before 4.0 can carry it, without anyone having chosen it.
- A temperature sent together with **Heat** is held, unless it is the room's minimum or below (see [Modes](#modes)).
- A temperature sent together with **Off** or **Auto**, as a scene can do, is dropped (see [Modes](#modes)).

**`timed`.** A temperature change creates a Warmup **override** lasting `duration` minutes. After that the room returns to its schedule. A temperature sent together with **Off** is dropped; one sent with Heat or Auto follows as an override.

Slider drags in the Home app are debounced to 300 ms — the plugin sends one API call after you stop, not one per finger movement. As of v3.9 every HomeKit caller waiting on a slider drag resolves cleanly; earlier 3.x versions could leave a HomeKit caller hanging on the spinner if you nudged the slider mid-debounce.

### Screen brightness

Off unless you set `"enableScreenBrightness": true`. Each thermostat that reports a level then has a dimmable light, `<room> Screen`, for how bright its screen is while nobody is using it (standby). The brightness while in use is not a HomeKit control: it has a [setting](#screen-brightness-levels).

- **HomeKit treats it as any other light.** "Turn off all the lights", a room's lights or a scene that switches lights off turns the standby screens off too.
- Brightness moves in steps of 10 %, which are Warmup's levels 0 to 10. A brightness of 1 to 4 % is sent as level 1.
- **Off**, or 0 %, sends level 0. On the one thermostat tried, the standby screen was then blank, and a touch woke it.
- **On** returns to the last level above 0, or 50 % if none is known. A brightness sent together with On is used instead.
- A level changed on the thermostat should show in Home at a poll after it reaches Warmup, which took about a minute in one test.
- A thermostat that reports no level gets no light. One that reports none when Homebridge starts does not get one while running, unless a room is added or removed; a later restart adds it if a level is reported by then.
- **Some models may accept the command and ignore it**, so check the screen itself. It has been checked on one thermostat only.

### Screen brightness levels

Two settings give every thermostat the same screen brightness. They work with or without the light above.

| Key | The screen | Levels |
|---|---|---|
| `screenLevelInUse` | while somebody is using it | 1 to 10 |
| `screenLevelStandby` | while nobody is using it | 0 to 10; 0 was blank, and woke on touch, on the one thermostat tried |

- **A level is sent once**, to every thermostat, at the next start of Homebridge after you set or change it. A level set later on a thermostat or from the light stays.
- **Left empty**, that brightness is not touched.
- **To send a level again:** empty the setting, restart, set it and restart. The plugin has to start once with the setting empty.
- **A new tile gets the levels again.** The plugin remembers them with the tile, so they are sent again after Homebridge's accessory cache is cleared, after the plugin is moved into or out of a child bridge, or when a room disappears from Warmup and comes back.
- A room added while the plugin runs gets the levels once, when it appears, if it has a thermostat by then; otherwise at the next start after one is paired.
- If a send fails, the log names the room and the setting, and the level is sent again at the next start. With the light on, a standby level you set from Home in the meantime stays instead.
- With the light on, a standby level above 0 is the one **On** returns to, and 0 shows the light off.
- A value that is not a whole number in its range is warned about at startup and not sent.
- **Some models may accept the command and ignore it**, so check the screen itself. These settings have been tried on one installation only.

### Modes
HomeKit thermostats expose four modes; this plugin only uses three:

| HomeKit | `permanent` (default) | `timed` |
|---|---|---|
| **Off** | Turns off **only that room** (`deviceOff`), matching the Warmup mobile app's per-room Off button | The same |
| **Heat** | Holds a temperature (see below). On a room already held, Heat alone changes nothing | Leaves an override or a held temperature alone; otherwise resumes the schedule |
| **Auto** | Resumes the schedule | Resumes the schedule |
| **Cool** | Not used — Warmup is a heating-only system | Not used |

In `permanent` mode **Heat** holds the first of these that exists:

1. a temperature sent with it;
2. the temperature of an override running now, such as a boost started in the Warmup app;
3. the last temperature chosen for the room — held by the plugin, sent to it while it was Off, or seen held in the Warmup app;
4. the room's comfort temperature in Warmup.

The room's minimum, usually 5 °C, never counts as any of these: a scene saved before 4.0 while a tile showed Off sends it with Heat, and a tile can still show it, so it would be held without anyone having chosen it. A temperature below it, sent with Heat, does not count either: after a minimum is raised in Warmup, HomeKit can still send the old one. Set on its own in a heated room, the minimum is held like any other temperature.

If none of them is inside the room's temperature range and above its minimum, Heat resumes the schedule and the log says why. The last chosen temperature is saved with Homebridge's accessory cache; after a crash, or if the cache is cleared, Heat may hold an older one or the comfort temperature.

In `permanent` mode **the tile of a room that is Off** shows the temperature Heat would hold, in the order above. The room still shows Off and nothing heats. A scene saved from that tile records the number: with Heat it holds that temperature, even after another has been chosen for the room. A tile is as old as the last reading, so after a change in the Warmup app, Heat on its own may hold a newer temperature than the tile shows. With nothing to hold, under Frost Protection or Vacation, and in `timed` mode, the tile shows the temperature Warmup reports, raised to the room's minimum if it is lower.

**Off** wins over a temperature sent with it: a temperature still waiting to be sent when Off arrives is dropped. So is one that arrives within 300 ms after Off, unless Heat or Auto has been chosen again. In `permanent` mode **Auto** drops temperatures the same way.

### When the plugin asks Warmup first

A tile can be a polling interval old, and a room can be changed in the Warmup app or on the wall in between. So before a change that depends on what the room is doing, the plugin asks Warmup:

| `holdMode` | What looks first |
|---|---|
| `permanent` | A temperature on its own, Heat without a temperature, and Frost Protection off |
| `timed` | Heat, and Frost Protection off |

- It does not ask when it changed the room itself less than 15 seconds ago: it goes by that change.
- Rooms changed together share one reading.
- After a change that failed, or that Warmup answered with `false`, it asks again, no sooner than 1.5 seconds later. A change that failed may still have been made.
- **If Warmup cannot be read**, or no longer lists the room, the change that needed the reading is not sent, the Home app shows an error and the log says why. In `timed` mode a temperature sent with that Heat is still sent.
- If Warmup reports no mode for a room, `permanent` mode refuses a temperature on its own with an error. Heat still holds a temperature (`timed`: resumes the schedule).

A setting changed on the wall thermostat (its brightness, in one test) took about a minute to reach Warmup, so a change made there just before may not be seen.

### Rooms sync without a restart (since v3.12)
Add or delete a room in the MyHeating app and it appears or disappears in
HomeKit within one polling interval — no Homebridge restart needed. Earlier
versions only discovered rooms at startup.

Renaming is the exception: a room renamed in the Warmup app still picks up its
new name on the next restart, not on the next poll. That's deliberate — the
plugin would otherwise overwrite any rename you make in the Home app every 60
seconds.

### If the start fails

At startup the plugin logs in to Warmup and reads your rooms. Until that has worked once, every change made in the Home app is refused with an error and nothing is changed in Warmup. Tiles from an earlier run stay in HomeKit.

- A failed start — Warmup cannot be reached, answers with an error, or returns no rooms — is tried again after 30 seconds, then after 1, 2, 4 and 8 minutes, then every 15 minutes. No restart is needed.
- A **refused email or password** is not tried again. Correct it in `config.json` and restart Homebridge; the log says so.
- With the email or password missing from `config.json`, the plugin does not contact Warmup at all.

### Vacation Mode and Frost Protection

Both switches are for the whole house, not one room. A switch shows on when any room reports that mode.

- **Frost Protection off is one command that returns the whole house to its schedule**, rooms that were held or Off included. In `permanent` mode a later Heat then holds the last temperature chosen for the room. When, as far as the plugin can tell, no room is in Frost Protection, it sends nothing.
- **The plugin recognises Frost Protection by a name that has not been checked on a real account.** If its switch goes back to Off by itself while the house is in Frost Protection, turn it off in the Warmup app.
- **After Vacation Mode off, Warmup decides** what each room returns to.
- To take one room out of either mode, choose **Heat** or **Auto** on it: the plugin sends that room a hold or its schedule. In `timed` mode a temperature also takes a room out of Frost Protection or Vacation. What Warmup does with any of these has not been checked on a real account.

With other changes:

- A switch waits for changes to rooms that are already being sent, and later changes wait for it. If Warmup is not answering, the switch goes out only after those requests have timed out, and the Home app can show **No Response** meanwhile.
- Changes to one room go in order too: if Warmup is not answering, an Off waits for the change before it, and the Home app can show an error although the Off is still sent.
- When a scene reaches the plugin as one request, the switch is sent first and then the rooms; of two switches, the one going off goes first. With a switch going **on**, a room set to Off in that scene is not sent once Warmup has accepted the switch, as the room is shown as Off already; if the switch fails, the Off is sent. A room set to Heat or Auto still gets its change. Whether the Home app sends a scene as one request has not been checked on a real home.

### Off is per-room (since v3.0)
Tapping Off on one HomeKit thermostat affects only that room. v2 (and the upstream original) used a REST endpoint that turned off the entire location regardless of which room you tapped — v3 switched to the GraphQL transport which exposes a real per-room `deviceOff` operation. If you want the old whole-house off behaviour, build a HomeKit Scene that sets every thermostat to Off at once.

## Upgrading from 3.x

4.0 changes what a temperature change does. With no `holdMode` in your config you get `permanent` from the first start:

- A temperature set in HomeKit stays until Auto, Off or another temperature. `duration` no longer has any effect.
- **A temperature alone no longer heats a room that is Off.** It is kept for the next Heat (the room's minimum or below is ignored), so add Heat to any scene or automation that relied on the temperature alone.
- **Heat no longer resumes the schedule** — use Auto for that. In a room where nothing has been chosen yet, Heat holds the room's comfort temperature, if it has a usable one.
- The tile of a room that is Off shows the temperature Heat would hold, instead of the room's minimum, usually 5 °C. The room stays Off. A scene with Heat saved from the tile holds the number it recorded, and an automation that took a target of 5 °C as a sign of Off should look at the mode instead.
- An override already running is left to finish on its own timer, unless you change the room: Heat turns it into a held temperature.
- **A held temperature ends when Frost Protection is turned off**, as every room goes back to its schedule.
- A temperature on its own, and Heat without one, can take a moment longer: the plugin first [asks Warmup](#when-the-plugin-asks-warmup-first) what the room is doing, and shows an error if it cannot.
- Accessories, services and names are unchanged.
- **Going back to 3.x does not release held rooms.** Set them to Auto first, or release them in the MyHeating app.
- **After going back to 3.x, save scenes made from an Off tile again, or delete them.** A scene saved in 4.0 from the tile of a room that was Off can carry a real temperature, and in 3.x a scene that turns a room Off and carries a temperature can turn the heating on for `duration` minutes.
- Going back to 3.x leaves the thermostats at their [screen brightness levels](#screen-brightness-levels). The two settings do nothing there.
- 3.x does not remove the [Screen light](#screen-brightness). If you turned it on, set `enableScreenBrightness` to `false` and restart Homebridge before going back, or the lights stay and do nothing.

To keep temperature changes timed, set `"holdMode": "timed"`. Temperatures and modes then work as in 3.x, except that Off wins over a temperature sent with it, and Heat goes by what the room is doing now, not by the last poll. A scene with Heat or Auto that was saved in `permanent` mode from the tile of an Off room then starts an override at the number it recorded. The other fixes apply in both modes; see the [CHANGELOG](CHANGELOG.md).

## Migration

If you're moving from the original `homebridge-warmup4ie`:

```bash
sudo npm uninstall -g homebridge-warmup4ie
sudo npm install -g homebridge-warmup4ie-v2
sudo systemctl restart homebridge   # or: hb-service restart
```

**Your `config.json` does not need changes.** The platform identifier (`"platform": "warmup4ie"`) is unchanged for compatibility — only the npm package name differs.

If accessories appear duplicated after migration, clear Homebridge's cached accessories from the UI (Settings → Remove Single Cached Accessory) for the orphaned ones from the old plugin.

## Troubleshooting

### Plugin won't start, error mentions `fakegato-history`
You're still on `homebridge-warmup4ie@0.0.14` or older. Uninstall it (`sudo npm uninstall -g homebridge-warmup4ie`) and install this fork.

### "Off" doesn't actually stop the heat
On `homebridge-warmup4ie@0.1.0` or `0.1.1`? That version has the broken `setRoomOff` body. Switch to this fork.

### "Not Responding" in Home app after a control action
The Warmup API rejected the call (e.g. invalid credentials, expired token, server error). Check the Homebridge log for `Warmup API: ...` errors. A change is also refused while the plugin has not managed to start (see [If the start fails](#if-the-start-fails)), and when the plugin has to look at a room first and cannot (see [When the plugin asks Warmup first](#when-the-plugin-asks-warmup-first)). This plugin surfaces API-level errors instead of swallowing them; that's intentional — the original plugin would silently report success.

### Multi-location accounts
This plugin uses the **first** Warmup location returned by the GraphQL `user.owned[]` query. If you have e.g. a primary residence + a holiday home on the same Warmup account, only the first one is exposed. Run a second Homebridge instance/child bridge with a different account to expose the other location.

If you switch the active Warmup account/location after the plugin has run, the Vacation Mode and Frost Protection switches that were created for the previous location are auto-removed at the next reconcile (since v3.9). Earlier versions would leave the old switches lingering in HomeKit until you removed them manually.

### "Wi-Fi Thermostat" shows as the model in Home app
We currently set `Model = "Wi-Fi Thermostat"` because Warmup's cloud payload is still legacy-shaped around `Thermostat4iE` and does not give this plugin a reliable marketing model name for every supported device. A future GraphQL metadata pass may use firmware/device fields where available. If you want the actual model badge today, you can edit the accessory in the Home app.

### `floor2Temp` is always 0 / null on my 6iE / Element / Terra
That's expected — only the 4iE has dual floor probes. Single-probe models return null/zero for the unused channel.

### The thermostat screen asks for a code after locking it from HomeKit
This was seen on one thermostat. The plugin sets no code and does not know it. Unlock from the Home app.

### Child lock tile in HomeKit doesn't actually lock my thermostat
Versions up to 3.13.2 send a lock command that Warmup refuses, so locking and unlocking from HomeKit end in an error. Update to 4.0 or later.

Before 4.0, one user reported that a **Warmup Element Wi-Fi** accepted the command but its screen stayed unlocked. Check the screen itself before you rely on the lock.

If you don't want the lock tile, or your thermostat ignores the command (no `Set ChildLock … failed` in the log, yet the screen still accepts touch), set `"disableChildLock": true` in your config to hide it — it'll be removed on next restart. There's no reliable per-model capability flag in the Warmup API yet, so the toggle is opt-out.

### I don't want the Vacation Mode / Frost Protection switches in HomeKit
Set `"disableVacationSwitch": true` and/or `"disableFrostSwitch": true` in your config. The cached accessories are unregistered on the next reconcile and disappear from the Home app.

### Live API debugging
```bash
DEBUG=warmup4ie* sudo -E systemctl restart homebridge
sudo journalctl -u homebridge -f
```

## Privacy & data

- Your my.warmup.com **email and password** are kept locally in `config.json` and sent only to `api.warmup.com` (login) and `apil.warmup.com` (data). They never leave your Homebridge host except over TLS to Warmup.
- After login, a per-user **access token** is held in memory (not on disk) and refreshed on 401.
- The `app-token` header value baked into the source (`src/lib/warmup4ie.js`) is the **static token that ships with the Warmup mobile app** — extracted from public traffic captures. It identifies the client to Warmup's gateway; it is not a per-user secret and is the same value every Warmup app installation sends. Its presence in the public repository is intentional and not a credential leak.
- This plugin does not phone home to any third-party telemetry; the only network calls are to Warmup.

## Development

```bash
git clone https://github.com/nookied/homebridge-warmup-v2.git
cd homebridge-warmup-v2
npm install
npm run lint                  # ESLint
npm test                      # Jest — unit + integration (no network)
npm run watch                 # Run plugin against test/hbConfig sandbox

WARMUP_LIVE_TEST=1 \
WARMUP_USERNAME=you@example.com \
WARMUP_PASSWORD=... \
  npm test                    # Adds the live-API test suite
```

See [QA_TESTS.md](QA_TESTS.md) for the manual pre-release checklist.

## Versioning

This fork starts at **2.0.0** as a tribute to the original v1 lineage. From here, the fork follows [Semantic Versioning](https://semver.org/):

| Bump | When |
|---|---|
| **MAJOR** (`X.0.0`) | Breaking change to config keys, HomeKit accessory shape or behaviour |
| **MINOR** (`X.Y.0`) | New feature (e.g. multi-location config, new HomeKit service) |
| **PATCH** (`X.Y.Z`) | Bug fix, dependency bump, doc-only change |

Releases are tag-driven: `npm version patch && git push --follow-tags` triggers the publish workflow.

## License

[Apache 2.0](LICENSE), preserved from the original. Copyright 2019–2024 NorthernMan54 (original `homebridge-warmup4ie`) and 2026 Karol Nowacki (this fork). Attribution for both, and for the vendored copy of `fakegato-history`, is in [NOTICE](NOTICE).

## Credits

- **[NorthernMan54](https://github.com/NorthernMan54)** — author of the original [`homebridge-warmup4ie`](https://github.com/NorthernMan54/homebridge-warmup4ie), maintained 2019–2024. They reverse-engineered the Warmup cloud API, established the room-to-Thermostat mapping this plugin still uses, and their commits are the base of this repository's history. Everything here builds on that work.
- **[simont77](https://github.com/simont77)** — [`fakegato-history`](https://github.com/simont77/fakegato-history), which provides the Eve history graphs. A copy of it ships inside this plugin (`src/vendor/fakegato-history/`, MIT, with the Google Drive backend removed), so it is not merely a dependency — it is their code running in your Homebridge.
- **[alex-0103](https://github.com/alex-0103)** — [`warmup4IE`](https://github.com/alex-0103/warmup4IE) Python reference implementation, the source of truth for the Warmup cloud API wire format.
- **[jondarrer](https://github.com/jondarrer)** — [`warmup-api`](https://github.com/jondarrer/warmup-api), whose introspected GraphQL schema made the v3 transport rewrite possible.
