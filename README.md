# rex-coords

**Version 3.2.0** · Admin coordinate tool for RSG Framework (RedM). Copy your position, or the point or object you are looking at, in the format you need.

Requires `rsg-core` (3.5.0 or newer for the rebindable live-mode key). See [DOCS.md](DOCS.md) for technical details.

## Features
- Nine built-in formats, plus your own from the config
- Quick copy: `/coords v4` copies without opening the window
- Live mode: walk around while the values update
- Aim mode: capture the point you are looking at
- Target info: model hash, position, rotation and heading of a ped, vehicle or object
- Saved list: name points and copy them all as one Lua table
- Optional height offset, and a warning when mounted or in a vehicle
- Teleport to pasted coordinates, with a server-side permission check and logging
- Movable window; push-to-talk keeps working while it is open

## Installation
1. Put `rex-coords` in your resources folder.
2. Add `ensure rex-coords` to `server.cfg`, after `rsg-core`.

No items, images or database tables are needed.

## Configuration (`shared/config.lua`)
| Option | Default | Description |
|---|---|---|
| `Config.Command` | `'coords'` | Chat command |
| `Config.Permission` | `'admin'` | Permission needed to use the command |
| `Config.Decimals` | `2` | Decimal places (0-6) |
| `Config.UseKeyMapping` | `true` | Use a rebindable key to leave live mode |
| `Config.LiveKey` | `'F6'` | Default key to leave live mode |
| `Config.LiveInterval` | `200` | Milliseconds between live updates (minimum 50) |
| `Config.AimDistance` | `50.0` | Aim mode range |
| `Config.AimControls` | left mouse, Backspace | `confirm` and `cancel` control hashes |
| `Config.ZOffset` | `1.0` | Amount subtracted from your Z when the offset is on |
| `Config.MaxSavedPoints` | `100` | Saved list limit |
| `Config.CustomFormats` | `spawn`, `prop` | Extra formats |
| `Config.Teleport` | enabled, `'admin'` | `Enabled`, `Permission`, `Cooldown`, `MaxXY`, `MinZ`, `MaxZ`, `LogChannel` |
| `Config.AllowPushToTalkWhileOpen` | `true` | Keep push-to-talk working while the window is open |
| `Config.PushToTalkControls` | push-to-talk | Controls left enabled while the window is open |

## How to use
`/coords` opens the window.

| Input | Action |
|---|---|
| Click a row, or `1`-`9` | Copy that format (rows after the ninth are click only) |
| `R` | Refresh and return to your own position |
| `L` | Live mode. `F6` (rebindable in the game's key settings) or `/coords` gives the mouse back |
| `A` | Aim mode. Left click captures, Backspace cancels |
| `S` | Save the shown position to the list (Enter confirms) |
| `Z` | Height offset on or off |
| `T` | Go to the teleport box (Enter teleports) |
| `ESC` | Close |
| Drag / double-click the header | Move / centre the window |

After aiming at an entity, **Use object origin** switches the rows between the point you hit and the entity's own position, heading and rotation. Click a line in the info card to copy it.

### Quick copy
`/coords <format>` copies your own position: `v3`, `v4`, `ground`, `xyz`, `xyzw`, `table`, `json`, `heading`, `rot`, or a custom format id. It follows your height offset setting.

### Custom formats
```lua
{ id = 'camp', label = 'Camp entry', template = "{ pos = vector3({x}, {y}, {z}), heading = {h} }," },
```
Use a unique lowercase `id`. Tokens: `{x} {y} {z} {h} {groundz} {rx} {ry} {rz} {model}`.

## Languages
en, de, el, es, fr, ja, nl, pl, pt-br, ro, ru. Set with `setr rsg:locale de`.

Support: https://rexshack.tebex.store
