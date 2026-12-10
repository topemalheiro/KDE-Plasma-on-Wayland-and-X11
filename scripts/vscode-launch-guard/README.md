# vscode-launch-guard

Stops VS Code from starting while the previous VS Code is still shutting down.

**Why:** VS Code takes 3–5 s to quit. A VS Code opened in that time starts next to
the dying one. The old one still holds port 9222, so the new one has no debugging
port, and Reprompty's sash snapping and zoom stop working until the next full
restart. Both also use the same profile at once, which breaks webviews ("Could not
register service worker: InvalidStateError").

**What it does:** it is installed as `~/.local/bin/code`, ahead of `/usr/bin/code`.
- A VS Code running normally gets the request straight away.
- A VS Code still starting gets it as soon as it's ready.
- A VS Code shutting down is waited for (a notification says so, up to 30 s).
  Then `/usr/bin/code` starts a new one, which gets port 9222.

VS Code's own restarts (updates, "Restart" buttons) already wait for the old
process, so they don't need it.

**Install:** `./install.sh`. It puts the guard in front of `code` in PATH (terminals,
Reprompty, `spite-macros`), the desktop entry and taskbar icon, and the jump list
(`code-open-folder`, and the jump-list manager's desktop-entry template). Re-run it
after reinstalling the jump-list integration.

**Check:** `code --guard-status` shows the VS Code main process, its helpers, and
whether it accepts new windows.
