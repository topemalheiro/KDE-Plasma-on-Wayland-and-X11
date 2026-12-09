// Focus Lock for Facebook: the home feed shows no posts (the composer stays), Reels,
// Watch, Gaming and every video page send you back, and stories follow the same
// rule as Instagram's (flStoryVerdict): the row on Home only in the break windows,
// anyone's opened from their profile for that one person.
(() => {
  "use strict";
  const html = document.documentElement;

  // The mobile and basic sites have no way to be covered here: use the main one.
  if (/^(?:m|mbasic|touch|free)\.facebook\.com$/.test(location.hostname)) {
    location.replace("https://www.facebook.com" + location.pathname + location.search + location.hash);
    return;
  }

  let lastPath = null;
  let firstRun = true;
  let leftPath = null;
  let lastPlainPath = null; // the last page that wasn't a story
  const own = new Set(FL.fbOwn.map((u) => String(u).toLowerCase()));

  // Where the story viewer that's open was opened from, and on whose story.
  const STORY_KEY = "fl-fb-story";
  let story = null;
  try {
    story = JSON.parse(sessionStorage.getItem(STORY_KEY) || "null");
  } catch (e) {}
  function setStory(value) {
    story = value;
    try {
      if (value) sessionStorage.setItem(STORY_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(STORY_KEY);
    } catch (e) {}
  }

  // Go back to where you were; on a fresh page load go to the home page, which
  // has no posts.
  function leave(reason, target) {
    html.classList.add("fl-fb-blocked");
    flPause("video");
    flNote("fl-fb-toast", reason);
    setTimeout(() => flNote("fl-fb-toast", null), 2500);
    const from = location.pathname + location.search;
    if (leftPath === from) return;
    leftPath = from;
    if (firstRun || target) {
      location.replace(target || "/");
      return;
    }
    history.back();
    setTimeout(() => {
      if (location.pathname + location.search === from) location.replace("/");
    }, 700);
  }

  // Nav buttons and links that lead to blocked pages (Watch, Gaming, a profile's
  // Reels and Videos tabs, video links in posts).
  function hideLinks() {
    for (const a of document.querySelectorAll('a[href*="reel"], a[href*="watch"], a[href*="video"], a[href*="gaming"], a[href*="/share/"]')) {
      let u;
      try {
        u = new URL(a.getAttribute("href"), location.href);
      } catch (e) {
        continue;
      }
      if (/(^|\.)facebook\.com$/.test(u.hostname) && flFbRoute(u.pathname, u.search).kind === "blocked") a.classList.add("fl-gone");
    }
  }

  function apply() {
    const path = location.pathname;
    const key = path + location.search;
    if (key !== lastPath) {
      lastPath = key;
      leftPath = null;
      html.classList.remove("fl-fb-blocked");
    }
    const r = flFbRoute(path, location.search);
    if (r.kind === "story") {
      if (!story) setStory({ origin: lastPlainPath === "/" || lastPlainPath === "/home.php" ? "home" : "other", first: r.user });
    } else {
      if (story) setStory(null);
      lastPlainPath = path;
    }
    const windowOpen = flWindowOpen(new Date());
    html.classList.toggle("fl-fb-home", r.kind === "home");
    if (r.kind === "blocked") leave("Reels and videos are blocked by Focus Lock");
    else if (r.kind === "story") {
      const v = flStoryVerdict({ user: r.user, origin: story.origin, first: story.first, own, windowOpen });
      if (v === "home") leave(`Stories from Home open ${flWindowsText()}`, r.user !== story.first ? "/" : undefined);
      else if (v === "moved") leave(`Only this person's stories; the rest open ${flWindowsText()}`, "/");
    }
    if (r.kind === "home") flPause("video");
    flNote(
      "fl-fb-note",
      r.kind !== "home"
        ? null
        : windowOpen
          ? "Feed hidden by Focus Lock · stories are open now"
          : `Feed hidden by Focus Lock · stories here open ${flWindowsText()} · messages, your profile and posting work any time`,
    );
    hideLinks();
    firstRun = false;
  }

  apply();
  setInterval(apply, 250);
  addEventListener("popstate", apply);
})();
