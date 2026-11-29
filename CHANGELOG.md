# Changelog

## 3.2.0
- Added live mode, with a rebindable key (default F6)
- Added aim mode and target info
- Added quick copy: `/coords <format>`
- Added a saved list with "copy all" as a Lua table
- Added custom copy formats
- Added a height offset toggle and mount/vehicle warning
- Added teleport to pasted coordinates with server checks and logging
- Push-to-talk now works while the window is open
- ESC closes on key release

## 3.1.0
- Removed the ox_lib dependency (uses rsg-core locales)
- Added number keys 1-9 to copy and R to refresh
- Ground Z row is always shown (disabled if not found), so row numbers stay the same
- Added messages for failed copy and failed refresh; at most 3 toasts, cleared on close
- Window now scrolls on low resolutions; position restore no longer waits a frame
- Tool closes on character logout; command ignores the server console
- Fixed "-0.00" values; `Config.Decimals` is limited to 0-6
- Simplified the version checker and fixed its download link
- Added Russian locale; renamed `sv_lang_1` to `sv_command_help`
- Removed unused CSS and duplicate rules; added DOCS.md
