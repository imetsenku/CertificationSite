const SOURCE = "monitor-player";
const SKIP_SECONDS = 5;
const hooked = new WeakSet<HTMLVideoElement>();
const lastTimeupdateAt = new WeakMap<HTMLVideoElement, number>();
const lastCurrent = new WeakMap<HTMLVideoElement, number>();

type MediaEventName = "play" | "pause" | "seeking" | "seeked" | "ratechange" | "ended" | "timeupdate";

let lastEmitKey = "";
let lastEmitAt = 0;

function videoIdFor(video: HTMLVideoElement) {
  const brightcove =
    video.getAttribute("data-video-id") ||
    video.closest("[data-video-id]")?.getAttribute("data-video-id");
  const src = video.currentSrc || video.src || "";
  return (brightcove || src || "unknown-video").slice(0, 500);
}

function emit(video: HTMLVideoElement, event: MediaEventName) {
  const currentTime = video.currentTime;
  const key = `${event}:${videoIdFor(video)}:${currentTime.toFixed(2)}:${video.playbackRate}`;
  const now = Date.now();
  if (key === lastEmitKey && now - lastEmitAt < 50) return;
  lastEmitKey = key;
  lastEmitAt = now;

  window.postMessage(
    {
      source: SOURCE,
      event,
      videoId: videoIdFor(video),
      currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : null,
      playbackRate: video.playbackRate,
      paused: video.paused,
      seeking: video.seeking,
    },
    "*",
  );
}

function onVideoEvent(video: HTMLVideoElement, event: MediaEventName) {
  if (event === "timeupdate") {
    const prev = lastCurrent.get(video) ?? video.currentTime;
    const jump = Math.abs(video.currentTime - prev);
    const now = Date.now();
    const prevAt = lastTimeupdateAt.get(video) ?? 0;
    if (!video.seeking && jump < SKIP_SECONDS && now - prevAt < 800) return;
    lastTimeupdateAt.set(video, now);
  }
  lastCurrent.set(video, video.currentTime);
  emit(video, event);
}

function hookVideo(video: HTMLVideoElement) {
  if (hooked.has(video)) return;
  hooked.add(video);

  const on = (event: MediaEventName) => onVideoEvent(video, event);
  video.addEventListener("play", () => on("play"));
  video.addEventListener("pause", () => on("pause"));
  video.addEventListener("seeking", () => on("seeking"));
  video.addEventListener("seeked", () => on("seeked"));
  video.addEventListener("ratechange", () => on("ratechange"));
  video.addEventListener("ended", () => on("ended"));
  video.addEventListener("timeupdate", () => on("timeupdate"));
}

type VjsPlayer = {
  el?: () => Element | null;
  on?: (event: string, fn: () => void) => void;
};

const hookedPlayers = new WeakSet<object>();

function hookVideojs(player: VjsPlayer) {
  if (hookedPlayers.has(player)) return;
  hookedPlayers.add(player);
  const emitFromPlayer = (event: MediaEventName) => {
    const el = player.el?.();
    const video = el?.querySelector("video");
    if (video) onVideoEvent(video, event);
  };
  player.on?.("seeking", () => emitFromPlayer("seeking"));
  player.on?.("seeked", () => emitFromPlayer("seeked"));
  player.on?.("ended", () => emitFromPlayer("ended"));
  player.on?.("ratechange", () => emitFromPlayer("ratechange"));
}

function walk(root: Document | ShadowRoot) {
  Array.from(root.querySelectorAll("video")).forEach((video) => hookVideo(video));
  Array.from(root.querySelectorAll("*")).forEach((el) => {
    if (el.shadowRoot) walk(el.shadowRoot);
  });
}

function scan() {
  walk(document);
  const videojs = (window as unknown as { videojs?: { getPlayers?: () => Record<string, VjsPlayer> } })
    .videojs;
  const players = videojs?.getPlayers?.();
  if (!players) return;
  for (const player of Object.values(players)) {
    hookVideojs(player);
    const el = player.el?.();
    const video = el?.querySelector("video");
    if (video) hookVideo(video);
  }
}

scan();
const observer = new MutationObserver(() => scan());
if (document.documentElement) {
  observer.observe(document.documentElement, { childList: true, subtree: true });
}
window.setInterval(scan, 2000);
