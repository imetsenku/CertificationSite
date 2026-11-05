const SOURCE = "monitor-player";
const hooked = new WeakSet<HTMLVideoElement>();

type MediaEventName = "play" | "pause" | "seeked" | "ratechange" | "ended" | "timeupdate";

function videoIdFor(video: HTMLVideoElement) {
  const brightcove =
    video.getAttribute("data-video-id") ||
    video.closest("[data-video-id]")?.getAttribute("data-video-id");
  const src = video.currentSrc || video.src || "";
  return (brightcove || src || "unknown-video").slice(0, 500);
}

function emit(video: HTMLVideoElement, event: MediaEventName) {
  window.postMessage(
    {
      source: SOURCE,
      event,
      videoId: videoIdFor(video),
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : null,
      playbackRate: video.playbackRate,
      paused: video.paused,
    },
    "*",
  );
}

function hookVideo(video: HTMLVideoElement) {
  if (hooked.has(video)) return;
  hooked.add(video);

  let lastTimeupdate = 0;
  const on = (event: MediaEventName) => {
    if (event === "timeupdate") {
      const now = Date.now();
      if (now - lastTimeupdate < 800) return;
      lastTimeupdate = now;
    }
    emit(video, event);
  };

  video.addEventListener("play", () => on("play"));
  video.addEventListener("pause", () => on("pause"));
  video.addEventListener("seeked", () => on("seeked"));
  video.addEventListener("ratechange", () => on("ratechange"));
  video.addEventListener("ended", () => on("ended"));
  video.addEventListener("timeupdate", () => on("timeupdate"));
}

function walk(root: Document | ShadowRoot) {
  Array.from(root.querySelectorAll("video")).forEach((video) => hookVideo(video));
  Array.from(root.querySelectorAll("*")).forEach((el) => {
    if (el.shadowRoot) walk(el.shadowRoot);
  });
}

function scan() {
  walk(document);
  const videojs = (window as unknown as { videojs?: { getPlayers?: () => Record<string, { el?: () => Element | null }> } }).videojs;
  const players = videojs?.getPlayers?.();
  if (players) {
    for (const player of Object.values(players)) {
      const el = player.el?.();
      const video = el?.querySelector("video");
      if (video) hookVideo(video);
    }
  }
}

scan();
const observer = new MutationObserver(() => scan());
if (document.documentElement) {
  observer.observe(document.documentElement, { childList: true, subtree: true });
}
window.setInterval(scan, 2000);
