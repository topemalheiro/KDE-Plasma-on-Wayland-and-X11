#!/usr/bin/env bash
# Launch the Insightful (Workpuls) agent.
#
# ELECTRON_RUN_AS_NODE MUST be unset. VS Code sets it in its integrated terminal
# for its own tooling, and it makes any Electron binary run as plain Node --
# the app exits 0 immediately with no window and no error. Launching from a
# VS Code terminal without unsetting it silently does nothing.
unset ELECTRON_RUN_AS_NODE ELECTRON_NO_ATTACH_CONSOLE
export DISPLAY="${DISPLAY:-:0}"

# Bring the tray icon proxy up with the agent. It only autostarts at login, so
# without this, launching Insightful from the menu after the proxy had exited
# left the agent with no visible icon. Starting it again is harmless: systemd
# keeps a single instance, and the proxy hides itself while the agent is gone.
PROXY_UNIT='app-insightful\x2dtray\x2dproxy@autostart.service'
if ! systemctl --user start "$PROXY_UNIT" 2>/dev/null; then
    pgrep -f insightful-tray-proxy.py >/dev/null ||
        setsid -f "$HOME/.local/bin/insightful-tray-proxy.py" >/dev/null 2>&1
fi

# Kept out of ~/Downloads: a Downloads cleanup trashed it once, and launching
# from the menu then failed with nothing on screen. Say so instead.
APPIMAGE="${WORKPULS_APPIMAGE:-$HOME/.local/opt/workpuls/Workpuls.AppImage}"
# Patched copy (2026-12-01): on Wayland the agent's native X11 screenshot grab
# segfaults under XWayland, crashing the agent whenever a project has screenshots
# on. patched/ is the AppImage unpacked, with getScreenshot using Spectacle instead
# (resources/app/node_modules/@insightfulio/tracker/dist/os/linux/index.js).
# Re-apply it after an agent update, or delete patched/ to go back.
PATCHED="$HOME/.local/opt/workpuls/patched/AppRun"
if [ -z "$WORKPULS_APPIMAGE" ] && [ -x "$PATCHED" ]; then
    APPIMAGE="$PATCHED"
    export APPDIR="${PATCHED%/AppRun}"   # AppRun expects the AppImage runtime to set it
fi
if [ ! -x "$APPIMAGE" ]; then
    notify-send -a Insightful -i insightful "Insightful can't start" \
        "$APPIMAGE is missing or not executable." 2>/dev/null
    exit 1
fi

# Dark mode. Workpuls has no theme setting and hardcodes a white page, so let
# Chromium darken it. --enable-features=WebContentsForceDark and
# --force-dark-mode do nothing in Electron; only this blink setting works.
# Don't also invert the window with Meta+Ctrl+U, or it turns light again.
exec "$APPIMAGE" --no-sandbox --blink-settings=forceDarkModeEnabled=true "$@"
