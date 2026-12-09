// Focus Lock for YouTube: videos play only inside FL.ytWindows. Outside them your
// channel, your own videos, Studio and the account pages still work; every other
// page that shows videos is covered by a lock panel.
(() => {
  "use strict";
  if (location.hostname === "m.youtube.com") {
    location.replace("https://www.youtube.com" + location.pathname + location.search + location.hash);
    return;
  }
  const html = document.documentElement;
  let lastKey = null;
  let keySince = 0;

  // youtube-main.js lists the loaded players as "videoId:channelId ..." on <html>.
  function ownerOf(videoId) {
    for (const pair of (html.getAttribute("data-fl-players") || "").split(" ")) {
      const i = pair.indexOf(":");
      if (i > 0 && pair.slice(0, i) === videoId) return pair.slice(i + 1);
    }
    return undefined;
  }

  function panel(show, now) {
    if (!show) return flPanel("fl-yt-panel", null);
    const wait = flMinutesUntilOpen(now);
    const next = flClock((now.getHours() * 60 + now.getMinutes() + wait) % 1440);
    const ch = FL.ytOwnChannels[0];
    flPanel("fl-yt-panel", {
      title: "YouTube videos are locked",
      text: `Videos open ${flWindowsText()}. Next: ${next} (in ${flDuration(wait)}). Your channel, your own videos and Studio work any time.`,
      links: [
        ["Your channel", "https://www.youtube.com/channel/" + ch],
        ["YouTube Studio", "https://studio.youtube.com/channel/" + ch],
        ["Go live", "https://studio.youtube.com/channel/" + ch + "/livestreaming"],
      ],
    });
  }

  function apply() {
    const now = new Date();
    const key = location.pathname + location.search;
    if (key !== lastKey) {
      lastKey = key;
      keySince = Date.now();
    }
    const open = flWindowOpen(now);
    const r = flYtRoute(location.pathname, location.search);

    let state = "open";
    if (!open) {
      if (r.kind === "blocked") state = "block";
      else if (r.kind === "video") {
        const owner = ownerOf(r.id);
        if (owner !== undefined && FL.ytOwnChannels.includes(owner)) state = "ownvideo";
        else if (owner !== undefined || Date.now() - keySince > 10000) state = "block";
        else state = "pending";
      } else state = "allow";
    }

    html.classList.toggle("fl-yt-closed", !open);
    html.classList.toggle("fl-yt-block", state === "block");
    html.classList.toggle("fl-yt-pending", state === "pending");
    html.classList.toggle("fl-yt-ownvideo", state === "ownvideo");
    html.classList.toggle("fl-yt-embed", location.pathname.startsWith("/embed/"));
    if (state === "block" || state === "pending") flPause("video");
    else if (!open) flPause("ytd-miniplayer video");
    panel(state === "block", now);
  }

  apply();
  setInterval(apply, 300);
  document.addEventListener("yt-navigate-start", apply);
  document.addEventListener("yt-navigate-finish", apply);
})();
