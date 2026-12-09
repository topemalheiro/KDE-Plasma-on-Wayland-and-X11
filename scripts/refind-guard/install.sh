#!/usr/bin/env bash
# Install the rEFInd boot guard, repair the boot order right now, chain the
# systemd-boot fallback into rEFInd, and stage the Windows-side guard on the
# Windows ESP so it can be installed from Windows.
#
#   sudo ./install.sh
#
# Idempotent: safe to re-run. Everything it replaces, plus `efibootmgr -v`, is
# saved to /var/lib/refind-boot-order-guard/install-<time>/ first; uninstall.sh
# uses that to roll back. Never touches Windows Boot Manager's NVRAM entry or
# \EFI\Microsoft; on the Windows ESP it only writes the \EFI\refind-guard folder.
set -uo pipefail
umask 022
[ "$(id -u)" = 0 ] || { echo "run with sudo: sudo $0" >&2; exit 1; }

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
STATE_DIR=/var/lib/refind-boot-order-guard
BACKUP=$STATE_DIR/install-$(date +%Y%m%d-%H%M%S)
WIN_ESP_PARTUUID=ad12d8bb-5afa-4c89-a816-093162c1d5c3   # Windows ESP (nvme0n1p1)
GUARD=/usr/local/sbin/refind-boot-order-guard
UNIT=refind-boot-order-guard.service
UNIT_FILE=/etc/systemd/system/$UNIT
SDBOOT_ENTRY=/efi/loader/entries/refind.conf
SDBOOT_CONF=/efi/loader/loader.conf

step() { printf '\n== %s ==\n' "$*"; }
warn() { printf '  !! %s\n' "$*" >&2; }
die()  { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

command -v efibootmgr >/dev/null || die "efibootmgr is not installed"
[ -d /sys/firmware/efi/efivars ] || die "not booted in UEFI mode"
bash -n "$HERE/refind-boot-order-guard" || die "syntax error in the guard script"

step "0. Saving the current state to $BACKUP"
install -d -m 0755 "$STATE_DIR" "$BACKUP" || die "cannot create $BACKUP"
efibootmgr -v > "$BACKUP/efibootmgr-v.before.txt" 2>&1
for f in "$GUARD" "$UNIT_FILE" "$SDBOOT_CONF" "$SDBOOT_ENTRY"; do
    [ -e "$f" ] && cp -a "$f" "$BACKUP/" && echo "  saved $f"
done

step "1. Installing the Linux guard"
install -D -m 0755 -o root -g root "$HERE/refind-boot-order-guard" "$GUARD" || die "copy failed"
install -D -m 0644 -o root -g root "$HERE/refind-boot-order-guard.service" "$UNIT_FILE" || die "copy failed"
systemctl daemon-reload
systemctl enable "$UNIT" || die "cannot enable $UNIT"

step "2. Repairing the boot order now"
systemctl reset-failed "$UNIT" 2>/dev/null
# restart: with RemainAfterExit the unit stays active, so start alone would not re-run it
if systemctl restart "$UNIT"; then
    inv=$(systemctl show -P InvocationID "$UNIT")
    journalctl --no-pager -o cat "_SYSTEMD_INVOCATION_ID=$inv" | sed 's/^/  /'
else
    warn "the guard could not repair the boot order:"
    journalctl -b -u "$UNIT" --no-pager -o cat -n 15 | sed 's/^/  /'
fi

step "3. systemd-boot fallback hands off to rEFInd"
# If the rEFInd entry is ever deleted again, the firmware falls through to the
# Arch ESP's systemd-boot; defaulting that to rEFInd gives you the usual menu
# (Windows included) instead of a bare Linux boot.
if [ -f /efi/EFI/refind/refind_x64.efi ]; then
    install -d -m 0755 /efi/loader/entries
    cat > "$SDBOOT_ENTRY" <<'EOF'
title    rEFInd
efi      /EFI/refind/refind_x64.efi
sort-key 0-refind
EOF
    touch "$SDBOOT_CONF"
    if grep -qE '^[[:space:]]*default[[:space:]]' "$SDBOOT_CONF"; then
        warn "loader.conf already sets a default ($(grep -E '^[[:space:]]*default' "$SDBOOT_CONF")); left it alone"
    else
        [ -s "$SDBOOT_CONF" ] && [ -n "$(tail -c1 "$SDBOOT_CONF")" ] && echo >> "$SDBOOT_CONF"
        printf 'default refind.conf\n' >> "$SDBOOT_CONF"
    fi
    sync
    bootctl list --no-pager 2>/dev/null | grep -B1 -A3 'id: refind.conf' | sed 's/^/  /' \
        || warn "bootctl does not list the rEFInd entry"
else
    warn "/efi/EFI/refind/refind_x64.efi is missing; hand-off not added"
fi

step "4. Windows ESP: what is on it, and staging the Windows guard"
dev=/dev/disk/by-partuuid/$WIN_ESP_PARTUUID
mnt=$(mktemp -d /run/winesp.XXXXXX)
if mount -t vfat -o rw,noatime,umask=0022 "$dev" "$mnt"; then
    echo "  folders under \\EFI (anything besides Microsoft/Boot is a leftover worth knowing about):"
    find "$mnt/EFI" -maxdepth 2 -mindepth 1 -type d 2>/dev/null | sed "s|$mnt||; s|^|    |"
    for f in "$mnt/EFI/Microsoft/Boot/bootmgfw.efi" "$mnt/EFI/Microsoft/Boot/BCD"; do
        [ -e "$f" ] && printf '    %-34s %s\n' "${f#$mnt}" "$(date -r "$f" '+%Y-%m-%d %H:%M')"
    done
    if compgen -G "$HERE/windows/*.ps1" >/dev/null; then
        mkdir -p "$mnt/EFI/refind-guard"
        cp -f "$HERE"/windows/*.ps1 "$mnt/EFI/refind-guard/"
        sync
        echo "  staged on the Windows ESP in \\EFI\\refind-guard\\:"
        ls -1 "$mnt/EFI/refind-guard/" | sed 's/^/    /'
    else
        echo "  (no Windows files in $HERE/windows yet; nothing staged)"
    fi
    df -h "$mnt" | awk 'NR==2 {print "  Windows ESP free: " $4 " of " $2}'
    umount "$mnt"
else
    warn "could not mount the Windows ESP ($dev)"
fi
rmdir "$mnt"

step "5. Firmware boot table now"
efibootmgr
echo
echo "Saved state and backups: $BACKUP"
