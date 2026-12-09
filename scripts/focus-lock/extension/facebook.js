// Focus Lock for Facebook: the home feed shows no posts (stories and the composer
// stay), and Reels, Watch, Gaming and every video page send you back.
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

  // Go back to where you were; on a fresh page load go to the home page, which
  // has no posts.
  function leave() {
    html.classList.add("fl-fb-blocked");
    flPause("video");
    flNote("fl-fb-toast", "Reels and videos are blocked by Focus Lock");
    setTimeout(() => flNote("fl-fb-toast", null), 2500);
    const from = location.pathname + location.search;
    if (leftPath === from) return;
    leftPath = from;
    if (firstRun) {
      location.replace("/");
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
    html.classList.toggle("fl-fb-home", r.kind === "home");
    if (r.kind === "blocked") leave();
    if (r.kind === "home") flPause("video");
    flNote("fl-fb-note", r.kind === "home" ? "Feed hidden by Focus Lock · stories, messages, your profile and posting still work" : null);
    hideLinks();
    firstRun = false;
  }

  apply();
  setInterval(apply, 250);
  addEventListener("popstate", apply);
})();
