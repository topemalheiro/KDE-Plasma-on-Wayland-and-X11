#!/bin/bash
# Puts vscode-launch-guard in front of every way VS Code gets started on this
# machine: `code` in a terminal (and in Reprompty, which looks it up in PATH), the
# desktop entry / taskbar icon, and the jump list (code-open-folder). Re-run after
# reinstalling the jump-list integration. No root needed.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
BIN=$HOME/.local/bin
APPS=$HOME/.local/share/applications

install -Dm755 "$HERE/vscode-launch-guard" "$BIN/code"
echo "installed $BIN/code"

# The jump list's launcher and the generator of its desktop entry.
[ -f "$BIN/code-open-folder" ] && sed -i 's|^/usr/bin/code "\$@"$|"$HOME/.local/bin/code" "$@"  # through vscode-launch-guard|' "$BIN/code-open-folder"
[ -f "$BIN/code-jumplist-manager" ] && sed -i "s#^Exec=/usr/bin/code #Exec={Path.home() / '.local' / 'bin' / 'code'} #" "$BIN/code-jumplist-manager"

# The desktop entry the taskbar uses (the jump list's copy, or a new override).
[ -f "$APPS/code.desktop" ] || cp /usr/share/applications/code.desktop "$APPS/code.desktop"
sed -i "s#^Exec=/usr/bin/code #Exec=$BIN/code #" "$APPS/code.desktop"
command -v kbuildsycoca6 >/dev/null && kbuildsycoca6 >/dev/null 2>&1 || true

echo "checks:"
echo "  code in PATH:      $(command -v code)"
echo "  desktop entry:     $(grep -m1 '^Exec=' "$APPS/code.desktop")"
echo "  code-open-folder:  $(grep -c 'local/bin/code" "\$@"' "$BIN/code-open-folder" 2>/dev/null || echo missing) line(s) through the guard"
echo "  guard sees:        $("$BIN/code" --guard-status)"
