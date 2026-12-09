// Run: node --test scripts/focus-lock/test/common.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fl = require("../extension/common.js");

const at = (h, m) => new Date(2026, 11, 9, h, m);

test("YouTube windows are 12:00-13:00 and 18:00-19:00, end exclusive", () => {
  for (const [h, m, open] of [
    [0, 0, false], [11, 59, false], [12, 0, true], [12, 59, true], [13, 0, false],
    [17, 59, false], [18, 0, true], [18, 59, true], [19, 0, false], [23, 59, false],
  ])
    assert.equal(fl.flWindowOpen(at(h, m)), open, `${h}:${m}`);
});

test("minutes until the next window", () => {
  assert.equal(fl.flMinutesUntilOpen(at(1, 3)), 10 * 60 + 57);
  assert.equal(fl.flMinutesUntilOpen(at(12, 30)), 0);
  assert.equal(fl.flMinutesUntilOpen(at(13, 0)), 5 * 60);
  assert.equal(fl.flMinutesUntilOpen(at(19, 0)), 17 * 60);
  assert.equal(fl.flClock(12 * 60), "12:00");
  assert.equal(fl.flDuration(657), "10 h 57 min");
  assert.equal(fl.flWindowsText(), "12:00–13:00 and 18:00–19:00");
});

test("Instagram routes", () => {
  const kind = (p) => fl.flIgRoute(p);
  assert.deepEqual(kind("/"), { kind: "home" });
  assert.deepEqual(kind("/reels/"), { kind: "blocked" });
  assert.deepEqual(kind("/reels/DAbc123/"), { kind: "blocked" });
  assert.deepEqual(kind("/explore/"), { kind: "explore" });
  assert.deepEqual(kind("/explore/search/"), { kind: "explore" });
  assert.deepEqual(kind("/explore/search/keyword/"), { kind: "blocked" });
  assert.deepEqual(kind("/explore/tags/cats/"), { kind: "blocked" });
  assert.deepEqual(kind("/reel/DAbc123/"), { kind: "reel", user: null });
  assert.deepEqual(kind("/Chainshock.ofc/reel/DAbc123/"), { kind: "reel", user: "chainshock.ofc" });
  assert.deepEqual(kind("/someone/reels/"), { kind: "profileReels", user: "someone" });
  assert.deepEqual(kind("/stories/Someone/3512345678901234567/"), { kind: "story", user: "someone" });
  assert.deepEqual(kind("/stories/chainshock.ofc/"), { kind: "story", user: "chainshock.ofc" });
  assert.deepEqual(kind("/stories/highlights/17912345678901234/"), { kind: "highlight" });
  for (const p of ["/direct/inbox/", "/p/DAbc123/", "/someone/", "/accounts/edit/", "/chainshock.ofc/"])
    assert.deepEqual(kind(p), { kind: "open" }, p);
});

test("Instagram stories: yours always, the Home row only in the windows, one person from elsewhere", () => {
  const own = new Set(["chainshock.ofc"]);
  const v = (user, origin, first, windowOpen) => fl.flStoryVerdict({ user, origin, first, own, windowOpen });
  // Outside the windows
  assert.equal(v("chainshock.ofc", "home", "chainshock.ofc", false), "open"); // your story from the row
  assert.equal(v("someone", "home", "chainshock.ofc", false), "home"); // the row moved on from yours
  assert.equal(v("someone", "home", "someone", false), "home"); // someone's, from the row
  assert.equal(v("someone", "other", "someone", false), "open"); // from their profile
  assert.equal(v("another", "other", "someone", false), "moved"); // viewer moved on to someone else
  assert.equal(v("chainshock.ofc", "other", "someone", false), "open"); // yours, any time
  // Inside a window everything plays
  assert.equal(v("someone", "home", "someone", true), "open");
  assert.equal(v("another", "other", "someone", true), "open");
});

test("YouTube routes", () => {
  const r = (p, s = "") => fl.flYtRoute(p, s);
  assert.deepEqual(r("/watch", "?v=dQw4w9WgXcQ&t=10"), { kind: "video", id: "dQw4w9WgXcQ" });
  assert.deepEqual(r("/shorts/abcDEF12345"), { kind: "video", id: "abcDEF12345" });
  assert.deepEqual(r("/live/abcDEF12345"), { kind: "video", id: "abcDEF12345" });
  assert.deepEqual(r("/embed/abcDEF12345"), { kind: "video", id: "abcDEF12345" });
  for (const p of ["/@chainshock", "/@ChainShock/videos", "/channel/UCNlCcUPK_7jX9UVt3d1BbFw/live"])
    assert.equal(r(p).kind, "own", p);
  for (const p of ["/live_chat", "/account", "/account_notifications", "/upload", "/signin", "/t/terms"])
    assert.equal(r(p).kind, "neutral", p);
  for (const p of ["/", "/results", "/feed/subscriptions", "/feed/history", "/feed/you", "/playlist", "/@someoneelse", "/@chainshockfan", "/channel/UCother", "/gaming", "/watch_videos"])
    assert.equal(r(p).kind, "blocked", p);
});

test("Facebook routes", () => {
  const kind = (p, q = "") => fl.flFbRoute(p, q).kind;
  assert.equal(kind("/"), "home");
  assert.equal(kind("/", "?sk=h_chr"), "home");
  assert.equal(kind("/home.php"), "home");
  for (const p of [
    "/reel/123", "/reels/123", "/reel/", "/watch", "/watch/", "/watch/live/", "/videos/123", "/gaming/",
    "/video.php", "/plugins/video.php", "/share/v/abc/", "/share/r/abc/", "/groups/feed/", "/search/videos/",
    "/someone/videos", "/someone/reels/", "/page/videos/123", "/groups/123/videos",
  ])
    assert.equal(kind(p), "blocked", p);
  assert.deepEqual(fl.flFbRoute("/stories/100012345678901/UzpfSVNDOjE/", "?view_single=false"), { kind: "story", user: "100012345678901" });
  assert.equal(kind("/stories/create/"), "open");
  assert.equal(kind("/profile.php", "?id=1&sk=reels_tab"), "blocked");
  assert.equal(kind("/profile.php", "?id=1&sk=videos"), "blocked");
  for (const p of [
    "/messages/t/123", "/marketplace/", "/groups/123/", "/groups/123/posts/456", "/someone",
    "/someone/posts/123", "/photo.php", "/live/producer/", "/friends", "/settings", "/login",
  ])
    assert.equal(kind(p), "open", p);
});
