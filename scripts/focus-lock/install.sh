#!/usr/bin/env bash
# Install or update Focus Lock (README.md says what it does). From this folder:
#
#   sudo ./install.sh
#
# Re-run it after changing anything here: it rebuilds the extension, puts every
# file in place, records them for the guard and locks them again.
set -euo pipefail
umask 022
[ "$(id -u)" = 0 ] || { echo "run with sudo: sudo $0" >&2; exit 1; }

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
STATE=/var/lib/focus-lock
OPT=/opt/focus-lock
KEY=$STATE/extension-key.pem
FIREFOX_ID=focus-lock@tope.local
PORT=47213
BLOCKED="www.instagram.com instagram.com www.youtube.com youtube.com m.youtube.com youtu.be www.youtube-nocookie.com youtube-nocookie.com www.facebook.com facebook.com web.facebook.com m.facebook.com mbasic.facebook.com touch.facebook.com free.facebook.com fb.watch"
CHROMIUM_POLICY_DIRS="/etc/opt/edge/policies/managed /etc/opt/chrome/policies/managed /etc/chromium/policies/managed"

step() { printf '\n== %s ==\n' "$*"; }

step "1. Checks"
node --test "$HERE/test/common.test.js" >/dev/null && echo "  rule tests pass"
python3 -I -c 'import ast, sys; [ast.parse(open(f).read(), f) for f in sys.argv[1:]]' \
    "$HERE/focus-lock-proxy" "$HERE/pack-extension.py"
bash -n "$HERE/focus-lock-guard"

step "2. Pausing the guard and lifting the immutable flags"
systemctl stop focus-lock-guard.timer 2>/dev/null || true
if [ -f "$STATE/files" ]; then
    chattr -i "$STATE/files" 2>/dev/null || true
    while IFS= read -r p; do [ -e "$p" ] && chattr -i "$p" 2>/dev/null || true; done < "$STATE/files"
fi
[ -d "$STATE/pristine" ] && chattr -R -i "$STATE/pristine" 2>/dev/null || true
[ -f "$KEY" ] && chattr -i "$KEY" 2>/dev/null || true

step "3. Building the extension"
install -d -m 0700 "$STATE"
[ -f "$KEY" ] || openssl genrsa -out "$KEY" 2048 2>/dev/null
chmod 0600 "$KEY"
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
ID=$(python3 -I "$HERE/pack-extension.py" "$HERE/extension" "$KEY" "$build/pkg")
VERSION=$(python3 -I -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$HERE/extension/manifest.json")
echo "  version $VERSION, Chromium extension ID $ID"

step "4. Staging"
root=$build/root
put() { mkdir -p "$(dirname "$root$2")"; cat > "$root$2"; chmod "$1" "$root$2"; }   # put MODE PATH < content
cpf() { install -D -m "$1" "$2" "$root$3"; }                                          # cpf MODE SRC PATH

cpf 0644 "$build/pkg/focus-lock.crx" $OPT/focus-lock.crx
cpf 0755 "$HERE/focus-lock-proxy" $OPT/focus-lock-proxy
put 0644 $OPT/updates.xml <<EOF
<?xml version='1.0' encoding='UTF-8'?>
<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>
  <app appid='$ID'>
    <updatecheck codebase='http://127.0.0.1:$PORT/focus-lock.crx' version='$VERSION' />
  </app>
</gupdate>
EOF
put 0644 $OPT/hosts-block <<EOF
# >>> focus-lock: these open only in the browsers that carry the Focus Lock extension
0.0.0.0 $BLOCKED
:: $BLOCKED
# <<< focus-lock
EOF
# The proxy's private view of name resolution (focus-lock-proxy.service).
put 0644 $OPT/net/hosts <<'EOF'
127.0.0.1 localhost
::1 localhost
EOF
put 0644 $OPT/net/nsswitch.conf <<'EOF'
passwd: files
group: files
shadow: files
hosts: files dns
networks: files
protocols: files
services: files
EOF
put 0644 $OPT/net/resolv.conf <<'EOF'
nameserver 1.1.1.1
nameserver 8.8.8.8
nameserver 2606:4700:4700::1111
nameserver 2001:4860:4860::8888
EOF

# Chromium family (Edge, Chrome, Chromium): force-install the extension, no
# private windows or guest mode (extensions do not run there), and send the
# blocked hosts through the proxy.
for dir in $CHROMIUM_POLICY_DIRS; do
    put 0644 "$dir/focus-lock.json" <<EOF
{
  "ExtensionInstallForcelist": ["$ID;http://127.0.0.1:$PORT/updates.xml"],
  "IncognitoModeAvailability": 1,
  "InPrivateModeAvailability": 1,
  "BrowserGuestModeEnabled": false,
  "ProxySettings": {"ProxyMode": "pac_script", "ProxyPacUrl": "http://127.0.0.1:$PORT/proxy.pac"}
}
EOF
done

# Firefox: Arch's build loads unsigned add-ons from its own folder (app scope);
# the policy keeps it switched on (also in private windows) and stops it being
# disabled or removed, and safe mode (which turns add-ons off) is gone.
cpf 0644 "$build/pkg/focus-lock.xpi" /usr/lib/firefox/browser/extensions/$FIREFOX_ID.xpi
put 0644 /etc/firefox/policies/policies.json <<EOF
{
  "policies": {
    "ExtensionSettings": {
      "$FIREFOX_ID": {
        "installation_mode": "force_installed",
        "install_url": "file:///usr/lib/firefox/browser/extensions/$FIREFOX_ID.xpi",
        "private_browsing": true
      }
    },
    "Preferences": {
      "extensions.autoDisableScopes": {"Value": 0, "Status": "locked"},
      "extensions.startupScanScopes": {"Value": 15, "Status": "locked"}
    },
    "Proxy": {"Mode": "autoConfig", "AutoConfigURL": "http://127.0.0.1:$PORT/proxy.pac", "Locked": true},
    "DisableSafeMode": true
  }
}
EOF

cpf 0755 "$HERE/focus-lock-guard" /usr/local/sbin/focus-lock-guard
for unit in focus-lock-proxy.service focus-lock-guard.service focus-lock-guard.timer; do
    cpf 0644 "$HERE/systemd/$unit" /etc/systemd/system/$unit
done

find "$root" -name '*.json' -print0 | xargs -0 -n1 python3 -I -m json.tool >/dev/null
(cd "$root" && find . -type f | sed 's|^\.||' | sort) > "$build/files"

step "5. Installing"
if [ -f "$STATE/files" ]; then
    comm -23 <(sort "$STATE/files") "$build/files" | while IFS= read -r p; do
        rm -f "$p" && echo "  removed $p (no longer part of Focus Lock)"
    done
fi
rm -rf "$STATE/pristine"
install -d -m 0700 "$STATE/pristine"
while IFS= read -r p; do
    mode=$(stat -c %a "$root$p")
    install -D -m "$mode" -o root -g root "$root$p" "$p"
    install -D -m "$mode" -o root -g root "$root$p" "$STATE/pristine$p"
    echo "  $p"
done < "$build/files"
install -m 0600 "$build/files" "$STATE/files"

step "6. Services"
systemctl daemon-reload
systemctl enable --quiet focus-lock-proxy.service focus-lock-guard.timer
systemctl restart focus-lock-proxy.service
/usr/local/sbin/focus-lock-guard   # /etc/hosts block, immutable flags
systemctl start focus-lock-guard.timer
chattr -R +i "$STATE/pristine"
chattr +i "$STATE/files" "$KEY"

step "7. Check"
sleep 1
systemctl is-active focus-lock-proxy.service focus-lock-guard.timer | paste -sd' ' | sed 's/^/  proxy, guard timer: /'
curl -s --max-time 5 "http://127.0.0.1:$PORT/proxy.pac" | grep -q FindProxyForURL && echo "  PAC served"
getent hosts www.instagram.com | sed 's/^/  www.instagram.com resolves to /'
code=$(curl -s -o /dev/null -w '%{http_connect}' --max-time 5 -x "http://127.0.0.1:$PORT" https://www.youtube.com/ || true)
echo "  a program that is not a covered browser gets: $code (403 = refused)"
echo
echo "Done. Edge, Chrome and Chromium pick up the policies within a minute (or at"
echo "the next start); reload open Instagram/Facebook/YouTube tabs. Firefox needs a restart."
