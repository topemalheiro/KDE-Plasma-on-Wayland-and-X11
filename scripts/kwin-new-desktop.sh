#!/usr/bin/env bash
# Create a virtual desktop after the last one and switch to it (like Win+Ctrl+D).
M=org.kde.KWin; P=/VirtualDesktopManager; I=org.kde.KWin.VirtualDesktopManager
n=$(qdbus6 $M $P $I.count)
qdbus6 $M $P $I.createDesktop "$n" "Desktop $((n + 1))" >/dev/null
id=$(busctl --user call $M $P org.freedesktop.DBus.Properties Get ss $I desktops | grep -oE '"[0-9a-f-]{36}"' | tail -1 | tr -d '"')
[ -n "$id" ] && qdbus6 $M $P org.freedesktop.DBus.Properties.Set $I current "$id"
