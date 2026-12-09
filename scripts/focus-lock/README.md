# Focus Lock

A commitment device for Instagram, Facebook and YouTube on this machine, installed on
2026-12-09 at the user's request. It is meant to stay. Changes may make it
stricter or fix something it broke, never looser. There is deliberately no
uninstall script.

## The rules

**Instagram (always)**

- Home feed: no posts, For you or Following. Stories stay.
- Reels tab, Explore and other people's Reels tabs send you back to where you
  were, like the phone's Reels blocker.
- A reel plays only if it is yours: `chainshock.ofc`, or whichever account you
  are logged in with.
- Still work: DMs, stories, notifications, posting, live producer, profiles and
  single posts.

**Facebook (always)**

- Home feed: no posts. Stories and the "What's on your mind" box stay.
- Reels, Watch, Gaming, video pages, shared video links, the groups feed and
  every profile's or page's Reels and Videos tabs send you back to where you
  were. Stricter than Instagram: your own reels are blocked too.
- Still work: messages, stories, notifications, profile, pages, groups,
  Marketplace, posting and single posts. `m.`, `mbasic.` and `touch.` redirect
  to `www.facebook.com`; `fb.watch` links do not open.

**YouTube**

- 12:00–13:00 and 18:00–19:00 (local time): normal YouTube.
- Outside those windows:
  - Home, search, subscriptions, history, other channels, playlists, Shorts and
    other people's videos are covered by a lock panel. A playing video pauses
    when a window ends.
  - Your own channel (`@chainshock`) and your own videos still work, without
    recommendations. So do Studio, upload, go live, live chat and the account
    pages.

## How it is enforced

| Layer | What it does | Files |
|---|---|---|
| Extension | Does all of the above in the page. | `extension/` (rules and settings in `common.js`) |
| Chromium policies | Edge, Chrome and Chromium force-install the extension, so it cannot be switched off or removed. No private windows or guest mode, because extensions do not run there. Instagram, Facebook and YouTube go through the proxy (PAC). | `/etc/opt/edge/…`, `/etc/opt/chrome/…`, `/etc/chromium/policies/managed/focus-lock.json` |
| Firefox policy | Arch's Firefox loads the unsigned extension from its own folder. The policy stops it being disabled or removed, keeps it on in private windows, removes safe mode and sets the proxy. | `/usr/lib/firefox/browser/extensions/focus-lock@tope.local.xpi`, `/etc/firefox/policies/policies.json` |
| Network | `/etc/hosts` points the Instagram, Facebook and YouTube web hosts at 0.0.0.0. The proxy tunnels them only for the four covered browser binaries, and refuses them when started without extensions (`--disable-extensions`, headless, safe mode, Marionette). Any other browser, including one installed later, cannot open those sites. | `focus-lock-proxy` → `/opt/focus-lock/`, `focus-lock-proxy.service` |
| Guard | Every minute, as root, puts back any installed file that was changed or deleted. Also restores the hosts block and keeps the proxy and itself running. Installed files are immutable (`chattr +i`). | `focus-lock-guard` → `/usr/local/sbin/`, `focus-lock-guard.timer` |

The extension's signing key is `/var/lib/focus-lock/extension-key.pem` (root
only). It fixes the Chromium extension ID, `gonkeagmojfjjnibndigjkjjdbdfihcd`.

## Changing it

The only allowed changes make it stricter or fix breakage.

1. Edit the files here. The settings (own accounts, time windows) are at the
   top of `extension/common.js`.
2. Bump `version` in `extension/manifest.json`, otherwise installed browsers
   keep the old copy.
3. Run `node --test test/common.test.js`, then `sudo ./install.sh`. It
   rebuilds, reinstalls and relocks everything.

Instagram, Facebook and YouTube change their pages now and then. If a rule
stops working, the selectors to look at are in `instagram.js` (`hideFeed`,
`reelAuthor`), `facebook.css` (`role="feed"`) and `youtube-main.js` (the players' `getPlayerResponse`).

## Checking it

```
systemctl status focus-lock-proxy focus-lock-guard.timer
journalctl -u focus-lock-proxy -u focus-lock-guard     # refusals and repairs
getent hosts www.instagram.com                          # 0.0.0.0 / ::
```

In a browser, `edge://policy` (or `chrome://policy`, `about:policies`) lists
the policies.
