#!/usr/bin/env bash
# Roll back install.sh. NVRAM is not touched: a restored rEFInd entry stays.
#
#   sudo ./uninstall.sh            put back what was there before the first install
#   sudo ./uninstall.sh --remove   remove the guard and the systemd-boot hand-off entirely
#
# Uses the earliest backup in /var/lib/refind-boot-order-guard/install-*/ (the
# state before v2 was first installed). The Windows side is removed from
# Windows with uninstall.ps1.
set -uo pipefail
[ "$(id -u)" = 0 ] || { echo "run with sudo: sudo $0" >&2; exit 1; }

STATE_DIR=/var/lib/refind-boot-order-guard
GUARD=/usr/local/sbin/refind-boot-order-guard
UNIT=refind-boot-order-guard.service
UNIT_FILE=/etc/systemd/system/$UNIT
SDBOOT_ENTRY=/efi/loader/entries/refind.conf
SDBOOT_CONF=/efi/loader/loader.conf

case ${1:-} in
    "")       mode=restore ;;
    --remove) mode=remove ;;
    *)        echo "usage: sudo $0 [--remove]" >&2; exit 2 ;;
esac
orig=$(ls -d "$STATE_DIR"/install-* 2>/dev/null | sort | head -n1)
if [ "$mode" = restore ] && [ -z "$orig" ]; then
    echo "no backup in $STATE_DIR/install-*; use --remove" >&2; exit 1
fi

# 1. Guard: swap the files BEFORE stopping, so the v2 shutdown re-check
#    (ExecStop) is gone by the time the unit stops and nothing writes NVRAM.
if [ "$mode" = restore ] && [ -f "$orig/refind-boot-order-guard" ]; then
    install -m 0755 -o root -g root "$orig/refind-boot-order-guard" "$GUARD"
    [ -f "$orig/$UNIT" ] && install -m 0644 -o root -g root "$orig/$UNIT" "$UNIT_FILE"
    echo "guard restored from $orig"
else
    systemctl disable "$UNIT" 2>/dev/null
    rm -f "$GUARD" "$UNIT_FILE"
    echo "guard removed"
fi
systemctl daemon-reload
systemctl stop "$UNIT" 2>/dev/null
systemctl reset-failed "$UNIT" 2>/dev/null
[ -f "$UNIT_FILE" ] && systemctl enable "$UNIT" >/dev/null 2>&1

# 2. systemd-boot hand-off to rEFInd.
rm -f "$SDBOOT_ENTRY"
if [ "$mode" = restore ] && [ -n "$orig" ] && [ -f "$orig/loader.conf" ]; then
    cp -f "$orig/loader.conf" "$SDBOOT_CONF"
elif [ -f "$SDBOOT_CONF" ]; then
    sed -i '/^default refind\.conf$/d' "$SDBOOT_CONF"
fi
echo "systemd-boot hand-off removed"

echo
echo "Desktop notifier (user level), if you want it gone too:"
echo "  systemctl --user disable refind-guard-notify.service"
echo "  rm ~/.local/bin/refind-guard-notify ~/.config/systemd/user/refind-guard-notify.service"
echo
echo "NVRAM was not changed:"
efibootmgr
