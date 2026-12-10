# Prioritize — Future Standalone Desktop App (macOS & Windows)

## Status
Allocated for future standalone Desktop release so computer users can run Prioritize natively outside Chrome (with menu bar / system tray presence, native OS notifications, and global quick-capture shortcut). Today desktop users run Prioritize in Chrome or install it as a Chrome Desktop PWA.

## Recommended Packaging
- **Tauri v2** (lightweight ~10 MB native shell wrapping the compiled `dist/` bundle using the OS webview) — starter config template included in `tauri.conf.template.json`.

## Future Desktop Capabilities
- [ ] Global quick-capture hotkey (e.g. `Cmd/Ctrl + Shift + P`) from anywhere on the OS
- [ ] System tray / macOS menu bar mini-countdown for active Focus blocks
- [ ] Native desktop notifications & auto-updater signed builds (`.dmg`, `.msi`)
