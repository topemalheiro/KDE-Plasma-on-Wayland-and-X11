// Focus Lock, YouTube page side: runs in the page's own JavaScript world (the
// players' API is not visible to extension scripts) and lists each loaded player's
// video and channel on <html> as data-fl-players="videoId:channelId ...", so
// youtube.js can tell your own videos from everyone else's.
(() => {
  "use strict";
  const html = document.documentElement;

  function read() {
    const seen = new Map();
    const add = (d) => {
      if (d && d.videoId && !seen.has(d.videoId)) seen.set(d.videoId, d.channelId || "");
    };
    try {
      add(window.ytInitialPlayerResponse && window.ytInitialPlayerResponse.videoDetails);
    } catch (e) {}
    for (const p of document.querySelectorAll(".html5-video-player")) {
      try {
        const r = typeof p.getPlayerResponse === "function" && p.getPlayerResponse();
        add(r && r.videoDetails);
      } catch (e) {}
    }
    const s = [...seen].map(([v, c]) => v + ":" + c).join(" ");
    if (html.getAttribute("data-fl-players") !== s) html.setAttribute("data-fl-players", s);
  }

  setInterval(read, 250);
  document.addEventListener("yt-navigate-finish", read);
})();
