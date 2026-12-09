// Focus Lock for Instagram: the home feed shows no posts (stories stay), the Reels
// tab and Explore send you back, and a reel plays only if it is yours.
(() => {
  "use strict";
  const html = document.documentElement;
  const own = new Set(FL.igOwn.map((u) => u.toLowerCase()));
  let lastPath = null;
  let routeSince = 0;
  let firstRun = true;
  let meCheckedAt = 0;
  let leftPath = null;

  // The nav's "Profile" link points at the account you are logged in with.
  function learnMe() {
    for (const a of document.querySelectorAll('a[href^="/"]')) {
      const t = a.textContent.trim();
      if (t !== "Profile" && t !== "Perfil") continue;
      const m = a.getAttribute("href").match(/^\/([A-Za-z0-9._]+)\/$/);
      if (m) own.add(m[1].toLowerCase());
    }
  }

  // Whose reel is open: the first profile link in the post header (a dialog when
  // it was opened over a profile, otherwise the page).
  function reelAuthor() {
    const scope = document.querySelector('div[role="dialog"]') || document.querySelector("main");
    if (!scope) return null;
    const links = [...scope.querySelectorAll('header a[href^="/"]'), ...scope.querySelectorAll('a[href^="/"]')];
    for (const a of links) {
      const m = a.getAttribute("href").match(/^\/([A-Za-z0-9._]+)\/$/);
      if (m && a.textContent.trim().toLowerCase().startsWith(m[1].toLowerCase())) return m[1].toLowerCase();
    }
    return null;
  }

  // Go back to where you were, like the phone's Reels blocker; on a fresh page
  // load (nothing to go back to inside Instagram) go to the home page instead.
  function leave(reason) {
    html.classList.add("fl-ig-blocked");
    flPause("video");
    flNote("fl-ig-toast", reason);
    setTimeout(() => flNote("fl-ig-toast", null), 2500);
    const from = location.pathname;
    if (leftPath === from) return;
    leftPath = from;
    if (firstRun) {
      location.replace("/");
      return;
    }
    history.back();
    setTimeout(() => {
      if (location.pathname === from) location.replace("/");
    }, 700);
  }

  // Hide the post list and everything after it, at each level up to <main>: the
  // loader (so no more posts load), suggested posts and the "Suggested for you"
  // column. Stories come before the posts, so they stay.
  function hideFeed() {
    const main = document.querySelector("main");
    const first = main && main.querySelector("article");
    if (!first) return;
    const list = first.parentElement;
    if (list && list !== main && !list.querySelector("canvas")) list.classList.add("fl-hide");
    for (let n = first; n && n !== main; n = n.parentElement)
      for (let s = n.nextElementSibling; s; s = s.nextElementSibling) s.classList.add("fl-hide");
  }

  // Other people's Reels tabs on their profiles.
  function hideOthersReelsTabs() {
    for (const a of document.querySelectorAll('a[href$="/reels/"]')) {
      const m = a.getAttribute("href").match(/^\/([A-Za-z0-9._]+)\/reels\/$/);
      if (m && !own.has(m[1].toLowerCase())) a.classList.add("fl-gone");
    }
  }

  function apply() {
    const path = location.pathname;
    if (path !== lastPath) {
      if (lastPath === "/") for (const el of document.querySelectorAll(".fl-hide")) el.classList.remove("fl-hide");
      lastPath = path;
      routeSince = Date.now();
      leftPath = null;
      html.classList.remove("fl-ig-blocked", "fl-ig-pending");
    }
    if (Date.now() - meCheckedAt > 3000) {
      meCheckedAt = Date.now();
      learnMe();
    }

    const r = flIgRoute(path);
    let verdict = "open";
    if (r.kind === "blocked") verdict = "Reels and Explore are blocked by Focus Lock";
    else if (r.kind === "profileReels" && !own.has(r.user)) verdict = "Only your own reels are open";
    else if (r.kind === "reel") {
      const author = r.user || reelAuthor();
      if (author) verdict = own.has(author) ? "open" : "Only your own reels are open";
      else verdict = Date.now() - routeSince > 8000 ? "Only your own reels are open" : "pending";
    }

    html.classList.toggle("fl-ig-home", r.kind === "home");
    html.classList.toggle("fl-ig-pending", verdict === "pending");
    if (verdict === "pending") flPause("video");
    else if (verdict !== "open") leave(verdict);

    if (r.kind === "home") hideFeed();
    flNote("fl-ig-note", r.kind === "home" ? "Feed hidden by Focus Lock · stories, DMs, your profile and posting still work" : null);
    hideOthersReelsTabs();
    firstRun = false;
  }

  apply();
  setInterval(apply, 250);
  addEventListener("popstate", apply);
})();
