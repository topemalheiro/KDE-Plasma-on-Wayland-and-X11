#!/usr/bin/env bash
# Install rgb-tray for the current user (no sudo): the tray app, the OpenRGB
# server unit, an app-menu entry and login autostart. Needs `openrgb` installed
# (sudo pacman -S openrgb) and ~/.config/OpenRGB set up with the detector
# allow-list described in README.md.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
install -Dm755 "$HERE/rgb-tray"                "$HOME/.local/bin/rgb-tray"
install -Dm644 "$HERE/openrgb-server.service"  "$HOME/.config/systemd/user/openrgb-server.service"
install -Dm644 "$HERE/rgb-tray.desktop"        "$HOME/.local/share/applications/rgb-tray.desktop"
install -Dm644 "$HERE/rgb-tray.desktop"        "$HOME/.config/autostart/rgb-tray.desktop"
systemctl --user daemon-reload
systemctl --user enable openrgb-server.service
systemctl --user restart openrgb-server.service
echo "installed. Start it now from the app menu ('RGB Lights') or run: rgb-tray &"
