# rex-coords 3.2.0 - Technical Documentation

## Summary
An admin tool that copies positions in several formats. It reads your own position or an aimed point or entity, keeps a saved list on the admin's PC, and can teleport. Only teleport has a server event, and the server checks it.

| | |
|---|---|
| Version | 3.2.0 |
| Dependencies | `rsg-core` |
| Optional | `rsg-log` (teleport log) |
| Database tables | None |
| Exports | None |
| Commands | `/coords [format]` |
| Interface | NUI window and aim overlay |

## Contents
1. [Installation](#1-installation)
2. [Architecture](#2-architecture)
3. [How it works](#3-how-it-works)
4. [Configuration](#4-configuration)
5. [Items and commands](#5-items-and-commands)
6. [Exports](#6-exports)
7. [Events and callbacks](#7-events-and-callbacks)
8. [Data and database](#8-data-and-database)
9. [Security](#9-security)
10. [Integration examples](#10-integration-examples)
11. [Localisation](#11-localisation)
12. [Server owner how-tos](#12-server-owner-how-tos)
13. [Troubleshooting](#13-troubleshooting)
14. [Known limitations](#14-known-limitations)

## 1. Installation
Put the folder in your resources and add `ensure rex-coords` after `rsg-core`. No items, images, assets or database.

## 2. Architecture
| File | Side | Purpose |
|---|---|---|
| `shared/config.lua` | shared | Settings |
| `client/client.lua` | client | Position data, NUI focus, push-to-talk, modes, live mode, quick copy |
| `client/aim.lua` | client | Camera ray, marker, entity details |
| `client/teleport.lua` | client | Sends the request and moves the player once approved |
| `server/server.lua` | server | Command and teleport checks |
| `server/versionchecker.lua` | server | Version check on start |
| `html/` | NUI | Formats, copying, saved list, hotkeys |
| `locales/*.json` | shared | Text |

## 3. How it works
**Modes:** `closed`, `panel` (NUI has focus), `live` (no focus, window visible), `aim` (no focus, overlay only). Each change increases a token so the previous loop stops.

**Live mode** sends your position every `Config.LiveInterval` ms. The key registered with rsg-core `RegisterKey` (`rexcoords_live`) returns to `panel`. If `Config.UseKeyMapping` is false or `RegisterKey` is missing, the key is polled during live mode only, using `RSGCore.Shared.Keybinds[Config.LiveKey]` (falls back to F6).

**Aim mode** casts a ray from the gameplay camera up to `Config.AimDistance`, ignoring your ped and your mount or vehicle. A hit on a ped, vehicle or object includes its details; map geometry gives a point only. For a hit point, heading is your ped's heading and rotation is `(0, 0, ped yaw)`.

**Height offset:** when on, `z` becomes `z - Config.ZOffset` for your own position, including quick copy and saved points. It does not change ground Z or aim results.

**Teleport:** the NUI reads 3 or 4 numbers from vector3/vector4, plain, Lua table or JSON text, in the order x, y, z, heading. The server checks the request and tells the client to move. A mounted player is moved with the mount; a driver with the vehicle. The client waits up to 5 seconds for collision. If ground is found and the target Z is less than 1.0 above it, Z is raised to ground + 1.0.

## 4. Configuration
| Option | Default | Description |
|---|---|---|
| `Config.Command` | `'coords'` | Chat command |
| `Config.Permission` | `'admin'` | Command permission |
| `Config.Decimals` | `2` | Decimal places, limited to 0-6 |
| `Config.UseKeyMapping` | `true` | Rebindable live-mode key, or polling |
| `Config.LiveKey` | `'F6'` | Default key name |
| `Config.LiveInterval` | `200` | Live update ms, minimum 50 |
| `Config.AimDistance` | `50.0` | Ray length |
| `Config.AimControls.confirm` | `0x07CE1E61` | Capture (left mouse) |
| `Config.AimControls.cancel` | `0x156F7119` | Cancel (Backspace) |
| `Config.ZOffset` | `1.0` | Height offset amount |
| `Config.MaxSavedPoints` | `100` | Saved list limit |
| `Config.CustomFormats` | `spawn`, `prop` | List of `{ id, label, template }`. Labels are not translated |
| `Config.Teleport.Enabled` | `true` | Turns teleport on or off |
| `Config.Teleport.Permission` | `'admin'` | Needed in addition to the command permission to see the box |
| `Config.Teleport.Cooldown` | `3` | Seconds between teleports |
| `Config.Teleport.MaxXY` | `16000.0` | Largest accepted absolute x or y |
| `Config.Teleport.MinZ` / `MaxZ` | `-500.0` / `3000.0` | Accepted Z range |
| `Config.Teleport.LogChannel` | `'default'` | rsg-log channel |
| `Config.AllowPushToTalkWhileOpen` | `true` | Keep input and allow only the listed controls while focused |
| `Config.PushToTalkControls` | `{ 0x4BC9DABB }` | Allowed controls |

## 5. Items and commands
No items.

| Command | Permission | Effect |
|---|---|---|
| `/coords` | `Config.Permission` | Opens the tool |
| `/coords <format>` | `Config.Permission` | Quick copy: `v3`, `v4`, `ground`, `xyz`, `xyzw`, `table`, `json`, `heading`, `rot`, or a custom id |

The command does nothing from the server console. Key: `rexcoords_live` (default F6, rebindable). Window keys: `1`-`9`, `R`, `L`, `A`, `S`, `Z`, `T`, `ESC`. No targets.

## 6. Exports
None. This resource has no exports.

## 7. Events and callbacks
All events are internal. Other resources should not call them.

| Name | Direction | Arguments | Notes |
|---|---|---|---|
| `rex-coords:client:open` | server → client | `allowTeleport` | Opens the window |
| `rex-coords:client:quick` | server → client | `format` | Quick copy |
| `rex-coords:server:teleport` | client → server | `x, y, z, h?` | Checks in section 9 |
| `rex-coords:client:teleport` | server → client | `x, y, z, h?` | Moves the player |
| `RSGCore:Client:OnPlayerUnload` | listened | - | Closes the tool |

| NUI callback | Data | Result |
|---|---|---|
| `refresh` | - | Position data |
| `live` | - | Starts live mode |
| `aim` | - | Starts aim mode |
| `teleport` | `x, y, z, h` | Closes and asks the server |
| `close` | - | Closes |

NUI messages sent by the client: `open`, `mode`, `update`, `aimhud`, `aimresult`, `quick`, `close`. No rsg-core callbacks.

## 8. Data and database
No database. Position data: `x, y, z, h, groundZ?, rx, ry, rz, riding? ('mount'|'vehicle'), decimals`. Aim data adds `entity?` with `type, hash, hashSigned, x, y, z, h, rx, ry, rz, groundZ?, networked`.

NUI `localStorage`, per player PC:

| Key | Content |
|---|---|
| `rex-coords:pos` | Window position |
| `rex-coords:points` | `[{ name, value }]`, where `value` is vector4 text |
| `rex-coords:zoffset` | Height offset on or off |

## 9. Security
- The command is restricted to `Config.Permission`.
- `rex-coords:server:teleport` checks: player exists, teleport enabled, `HasPermission(src, Config.Teleport.Permission)`, numeric values within limits (heading outside -360 to 360 is dropped) and a per-player cooldown.
- Accepted teleports go to rsg-log. Attempts without permission are printed to the server console. The script does not ban.
- A modified client can move itself without this script, so these checks are not an anti-cheat. Do not treat the open window as proof of admin rights.
- No money, items or database access. Names in the copied list are escaped for Lua.

## 10. Integration examples
Using a copied saved list (the table is what **Copy all** produces; the loop is an example):
```lua
Config.Points = {
    { name = 'point_1', coords = vector4(-300.12, 800.46, 118.50, 90.00) },
}

for _, point in ipairs(Config.Points) do
    print(point.name, point.coords.x, point.coords.y, point.coords.z, point.coords.w)
end
```

## 11. Localisation
en, de, el, es, fr, ja, nl, pl, pt-br, ro, ru in `locales/`. Set with `setr rsg:locale "de"`.

## 12. Server owner how-tos
- **Turn teleport off:** `Config.Teleport.Enabled = false`.
- **Limit teleport to fewer staff:** set `Config.Teleport.Permission` to a higher group.
- **Add a format:** add an entry to `Config.CustomFormats` with a unique lowercase id.
- **Change the live key:** each player can rebind it in the game's key settings; `Config.LiveKey` sets the default.

## 13. Troubleshooting
| Problem | Cause / fix |
|---|---|
| No command | Check your permission and that `rsg-core` starts first |
| No teleport box | Teleport is disabled or you lack its permission. Reopen after changing permissions |
| Stuck in live mode | Press the live key, or type `/coords` |
| Live key does nothing | Check the game's key settings, or set `Config.UseKeyMapping = false` |
| Ground or custom row disabled | No ground found, or `{model}` needs an aimed entity |
| Quick copy shows nothing on the clipboard | Open `/coords` and copy from the window |
| Teleport not logged | Install rsg-log and set a channel that exists |

## 14. Known limitations
- Version 3.2.0 has not been tested in game. The NUI was tested in a desktop browser with simulated messages. Lua was reviewed by reading only; it was not parsed or run.
- Quick copy writes to the clipboard without NUI focus, which needs in-game confirmation.
- The hint shows `Config.LiveKey`, even if a player has rebound the key.
- Model names cannot be recovered; only hashes are shown.
- Saved points are per PC and are not shared between admins.
- Teleport input is read by number order, so text with other numbers or keys in a different order will be misread.

Support: https://rexshack.tebex.store
