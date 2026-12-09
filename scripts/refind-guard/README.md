# rEFInd boot guard

Keeps rEFInd present and first in the UEFI boot order on this dual-boot machine
(ASUS ProArt Z790-CREATOR WIFI, Arch + Windows 11, rEFInd on the Arch ESP).

## What happened (2026-10-10)

The rEFInd NVRAM entry (`Boot0000`, first in `BootOrder`) was **deleted**, not
just moved, at some point after Linux shut down at 00:11 on Oct 10. The next
power-on at 05:28 booted through the firmware's `UEFI OS` fallback (systemd-boot
on the Arch ESP), and `BootOrder` was left as `0003,0002` (Windows, UEFI OS):
the old order minus rEFInd. Nothing promoted Windows.

Verified from Linux:

- no firmware flash (BIOS 3002 on every boot) and Secure Boot off;
- `db`/`KEK`/`PK` are byte-identical to the BIOS factory defaults, so the 2023
  Microsoft CAs came with the BIOS; only `dbx` has Windows-appended entries;
- rEFInd last ran at 23:21 on Oct 9 (`/efi/EFI/refind/vars/PreviousBoot`);
- the 05:28 session was ended by someone clicking Shut Down on the login screen
  (it was **not** an RTC wake: "RTC can wake from S4" is printed on every boot);
- that power-on had an unusually slow firmware stage (35.7 s, normal is ~14 s).

**Culprit not proven.** The candidates are the ASUS/AMI firmware pruning the
entry during a power-on, or Windows deleting it in a session started from the F8
menu in that window. Windows' own logs decide it: `forensics.txt` from the
Windows installer (below) covers that night.

The first guard (Aug 21) could not help: it only reordered an existing entry,
and a `grep` miss under `set -euo pipefail` made it exit 1 silently once the
entry was gone.

## How it is protected now

| Layer | What it does |
|---|---|
| Boot order | `rEFInd -> Arch ESP fallback (systemd-boot) -> Windows`. If anything deletes or breaks rEFInd's entry, the firmware falls into **Linux, not Windows**. |
| systemd-boot hand-off | `/efi/loader/entries/refind.conf` is systemd-boot's default, so that fallback still shows the normal rEFInd menu (after systemd-boot's 10 s timeout). |
| Linux guard | Every boot and before shutdown: recreates a missing rEFInd entry from the files on the ESP, re-activates it, removes duplicates, re-adds a systemd-boot entry if the firmware drops its own "UEFI OS", restores the order. Writes NVRAM only when something differs. |
| Notifier | At login, a desktop notification for any repair or failure; escalates if deletions repeat (that would mean a firmware rule). |
| Windows guard | Same repair from inside Windows: at startup, after Windows Update, daily. See `windows/`. |

The guard writes a snapshot of the boot table to the journal on every run, so
the next incident can be pinned to the gap between two runs:

```
journalctl -u refind-boot-order-guard -o short-iso | grep table
cat /var/lib/refind-boot-order-guard/events.log
```

## Files

| Repo | Installed to |
|---|---|
| `refind-boot-order-guard` | `/usr/local/sbin/` (root-owned copy, never a symlink) |
| `refind-boot-order-guard.service` | `/etc/systemd/system/` |
| `refind-guard-notify`, `refind-guard-notify.service` | `~/.local/bin/`, `~/.config/systemd/user/` |
| `install.sh`, `uninstall.sh` | run from here with sudo |
| `windows/*.ps1` | staged on the Windows ESP in `\EFI\refind-guard\` by `install.sh` |

## Install, update, roll back

```
sudo ./install.sh            # install/update, repair now, stage the Windows files
sudo ./uninstall.sh          # put back what was there before the first install
sudo ./uninstall.sh --remove # remove it entirely (NVRAM is never touched by either)
./refind-boot-order-guard --dry-run   # what it would do right now, no root
```

## Runbook

- **Boot menu:** F8 at power-on. **BIOS setup:** Del, then Boot -> Boot Override.
- **Reboot into BIOS setup:** `systemctl reboot --firmware-setup` (Linux),
  `shutdown /r /fw /t 0` (Windows, admin).
- **Restore by hand from Linux:**
  `sudo efibootmgr --create --disk /dev/nvme0n1 --part 7 --loader '\EFI\refind\refind_x64.efi' --label 'rEFInd Boot Manager'`
  (or just boot Linux once: the guard does it).
- **After a BIOS update or CMOS clear:** boot Linux (F8 -> UEFI OS) and run
  `sudo ./install.sh`.
- Never copy rEFInd over `\EFI\Microsoft\Boot\bootmgfw.efi` and never modify
  Windows' own boot entry: Windows feature updates overwrite both.

## BIOS settings worth checking (Del -> Advanced Mode)

- Boot -> CSM: **Disabled**.
- Boot -> Fast Boot: write down the current value, then leave it (it changes how
  the firmware enumerates disks at power-on, so changing it changes the evidence).
- Advanced -> APM: Power On By RTC **Disabled**, Restore AC Power Loss **Power Off**.
- Tool -> ASUS Armoury Crate "Download & Install": **Disabled**.
- Boot -> Secure Boot -> OS Type: **Other OS**. Do not use "Install default
  Secure Boot keys": it would drop the `dbx` updates Windows has applied.
- After any BIOS visit, check `efibootmgr` from Linux.
