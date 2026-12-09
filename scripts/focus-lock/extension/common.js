// Focus Lock: the settings and the logic shared by the Instagram, Facebook and
// YouTube scripts. The rules are plain functions so test/common.test.js runs them in Node.
"use strict";

const FL = {
  // Accounts whose own reels and videos stay open. The Instagram account you are
  // logged in with is added at runtime.
  igOwn: ["chainshock.ofc"],
  ytOwnChannels: ["UCNlCcUPK_7jX9UVt3d1BbFw"], // @chainshock
  ytOwnHandles: ["@chainshock"],
  // Facebook story buckets (your numeric profile id) that always play. Empty: your
  // own Facebook stories play when opened from your profile.
  fbOwn: [],
  // The break windows, local time, [start, end) in minutes after midnight. YouTube
  // videos and Instagram's stories row on Home open only inside them.
  windows: [[12 * 60, 13 * 60], [18 * 60, 19 * 60]],
};

function flMinuteOfDay(d) {
  return d.getHours() * 60 + d.getMinutes();
}

function flWindowOpen(d, windows = FL.windows) {
  const m = flMinuteOfDay(d);
  return windows.some(([start, end]) => m >= start && m < end);
}

// Minutes from d until a window opens; 0 while one is open.
function flMinutesUntilOpen(d, windows = FL.windows) {
  if (flWindowOpen(d, windows)) return 0;
  const m = flMinuteOfDay(d);
  return Math.min(...windows.map(([start]) => (start - m + 1440) % 1440));
}

function flClock(minutes) {
  const h = Math.floor(minutes / 60) % 24;
  return String(h).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

function flDuration(minutes) {
  const h = Math.floor(minutes / 60);
  return h ? `${h} h ${minutes % 60} min` : `${minutes} min`;
}

function flWindowsText(windows = FL.windows) {
  return windows.map(([a, b]) => flClock(a) + "–" + flClock(b)).join(" and ");
}

// What an Instagram path is, for the rules in instagram.js.
//   home          the feed (posts are hidden, stories stay)
//   explore       Explore and its search page: the posts are hidden, the search
//                 box stays (Instagram merged Search into Explore)
//   blocked       the Reels tab, keyword results, tags and places under /explore
//   reel          one reel; open only if it is yours (user is null when the URL
//                 does not say whose it is)
//   profileReels  someone's Reels tab; open only if it is yours
//   story         someone's stories; see flStoryVerdict
//   highlight     a highlight, opened from a profile: open
//   open          everything else: DMs, posts, profiles, settings, live
function flIgRoute(path) {
  if (path === "/" || path === "") return { kind: "home" };
  if (/^\/stories\/highlights(?:\/|$)/.test(path)) return { kind: "highlight" };
  let s = path.match(/^\/stories\/([A-Za-z0-9._]+)(?:\/|$)/);
  if (s) return { kind: "story", user: s[1].toLowerCase() };
  if (/^\/explore(?:\/search)?\/?$/.test(path)) return { kind: "explore" };
  if (/^\/(?:reels|explore)(?:\/|$)/.test(path)) return { kind: "blocked" };
  let m = path.match(/^\/(?:([A-Za-z0-9._]+)\/)?reel\/[^/]+/);
  if (m) return { kind: "reel", user: m[1] ? m[1].toLowerCase() : null };
  m = path.match(/^\/([A-Za-z0-9._]+)\/reels\/?$/);
  if (m) return { kind: "profileReels", user: m[1].toLowerCase() };
  return { kind: "open" };
}

// Whether a story may play (Instagram and Facebook). Your own always do, and so does everything inside the
// break windows. Outside them, stories opened from the row on Home are closed
// ("home"); stories opened anywhere else (someone's profile, a DM, a link) play
// for that one person, and are closed once the viewer moves on to someone else
// ("moved").
//   user        whose story is on screen
//   origin      "home" if the viewer was opened from Home, otherwise "other"
//   first       whose story the viewer was opened on
//   own         Set of your accounts, lower case
//   windowOpen  whether a break window is open now
function flStoryVerdict({ user, origin, first, own, windowOpen }) {
  if (windowOpen || own.has(user)) return "open";
  if (origin === "home") return "home";
  if (first && user !== first) return "moved";
  return "open";
}

// What a Facebook path is:
//   home     the news feed: no posts (stories and the composer stay)
//   story    someone's stories (user is the story bucket); see flStoryVerdict
//   blocked  Reels, Watch, Gaming, video pages and video tabs of any profile or
//            page, shared video links, the groups feed
//   open     everything else (messages, profile, groups, marketplace, posting)
function flFbRoute(path, search) {
  path = path || "/";
  search = search || "";
  if (path === "/" || path === "" || /^\/(?:home|index)\.php\/?$/.test(path)) return { kind: "home" };
  if (/^\/stories\/create(?:\/|$)/.test(path)) return { kind: "open" };
  const st = path.match(/^\/stories\/([^/]+)(?:\/|$)/);
  if (st) return { kind: "story", user: st[1].toLowerCase() };
  if (
    /^\/(?:reel|reels|watch|videos?|gaming)(?:\/|$)/.test(path) ||
    /^\/(?:video|plugins\/video)\.php\/?$/.test(path) ||
    /^\/share\/[vr](?:\/|$)/.test(path) ||
    /^\/groups\/feed(?:\/|$)/.test(path) ||
    /^\/search\/videos(?:\/|$)/.test(path) ||
    /^\/(?:[^/]+\/){1,2}(?:reels|videos)(?:\/|$)/.test(path) ||
    /[?&]sk=(?:reels_tab|videos)/.test(search)
  )
    return { kind: "blocked" };
  return { kind: "open" };
}

function flYtOwnPath(path) {
  const p = path.toLowerCase();
  return (
    FL.ytOwnHandles.some((h) => p === "/" + h.toLowerCase() || p.startsWith("/" + h.toLowerCase() + "/")) ||
    FL.ytOwnChannels.some((c) => path === "/channel/" + c || path.startsWith("/channel/" + c + "/"))
  );
}

// What a YouTube path is, outside the windows:
//   video    a watch, Shorts, live or embed page; open only if the video is yours
//   own      your channel
//   neutral  pages without videos (live chat, account, sign-in, upload, terms)
//   blocked  everything else that lists videos: home, search, subscriptions, ...
function flYtRoute(path, search) {
  if (path === "/watch") return { kind: "video", id: new URLSearchParams(search).get("v") || "" };
  const m = path.match(/^\/(?:shorts|live|embed)\/([\w-]+)/);
  if (m) return { kind: "video", id: m[1] };
  if (flYtOwnPath(path)) return { kind: "own" };
  if (
    /^\/(?:live_chat(?:_replay)?|account(?:_\w+)?|signin|logout|upload|live_dashboard|paid_memberships|premium|reporthistory|about|creators|howyoutubeworks|new|t)(?:\/|$)/.test(
      path,
    )
  )
    return { kind: "neutral" };
  return { kind: "blocked" };
}

// --- page helpers (not used in Node) ---------------------------------------------

function flPause(selector) {
  for (const v of document.querySelectorAll(selector)) if (!v.paused) v.pause();
}

// A centred panel: { title, text, links: [[label, href], ...] }, or null to remove
// it. Built with DOM calls only, because YouTube enforces Trusted Types.
function flPanel(id, spec) {
  let el = document.getElementById(id);
  if (!spec) {
    if (el) el.remove();
    return;
  }
  const key = JSON.stringify(spec);
  if (el && el.dataset.key === key) return;
  if (!el) {
    el = document.createElement("div");
    el.id = id;
    el.className = "fl-panel";
    (document.body || document.documentElement).appendChild(el);
  }
  el.dataset.key = key;
  el.replaceChildren();
  const h = document.createElement("div");
  h.className = "fl-title";
  h.textContent = spec.title;
  const p = document.createElement("div");
  p.className = "fl-text";
  p.textContent = spec.text;
  el.append(h, p);
  if (spec.links && spec.links.length) {
    const row = document.createElement("div");
    row.className = "fl-links";
    for (const [label, href] of spec.links) {
      const a = document.createElement("a");
      a.href = href;
      a.textContent = label;
      row.append(a);
    }
    el.append(row);
  }
}

// A small pill at the bottom of the window, or null to remove it.
function flNote(id, text) {
  let el = document.getElementById(id);
  if (!text) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = id;
    el.className = "fl-note";
    (document.body || document.documentElement).appendChild(el);
  }
  if (el.textContent !== text) el.textContent = text;
}

if (typeof module !== "undefined")
  module.exports = { FL, flWindowOpen, flMinutesUntilOpen, flClock, flDuration, flWindowsText, flIgRoute, flStoryVerdict, flFbRoute, flYtRoute, flYtOwnPath };
