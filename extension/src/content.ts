import { handlePlayerMessage, type PlayerMessage } from "./video-tracker";

const TICK_MS = 10_000;

let idle = false;
let lastProgressAt = 0;

function isTopFrame() {
  return window === window.top;
}

function tick() {
  if (!isTopFrame()) return;
  void chrome.runtime.sendMessage({
    type: "NETACAD_TICK",
    url: location.href,
    tabVisible: document.visibilityState === "visible",
  });
}

tick();
setInterval(tick, TICK_MS);
document.addEventListener("visibilitychange", tick);

chrome.runtime.onMessage.addListener(
  (message: { type?: string; text?: string; idle?: boolean }) => {
    if (message.type === "REQUEST_TICK") {
      tick();
      return;
    }
    if (message.type === "MONITOR_STATE" && typeof message.idle === "boolean") {
      idle = message.idle;
      return;
    }
    if (message.type === "TOAST" && message.text) {
      showToast(message.text);
    }
  },
);

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data as PlayerMessage | undefined;
  if (!data || data.source !== "monitor-player") return;

  const signal = handlePlayerMessage(data, {
    tabVisible: document.visibilityState === "visible",
    idle,
  });
  if (!signal) return;

  const now = Date.now();
  const flush =
    signal.events.length > 0 ||
    Boolean(signal.toast) ||
    data.event === "pause" ||
    data.event === "ended" ||
    data.event === "seeked" ||
    (data.event === "timeupdate" && now - lastProgressAt > 10_000);
  if (!flush) return;
  lastProgressAt = now;

  if (signal.toast) {
    showToast(signal.toast);
  }

  void chrome.runtime.sendMessage({
    type: "VIDEO_SIGNAL",
    url: location.href,
    tabVisible: document.visibilityState === "visible",
    videoEvents: signal.events,
    videoProgress: signal.progress,
  });
});

function toastHost(): { parent: Element; position: "fixed" | "absolute" } {
  const full = document.fullscreenElement;
  if (full instanceof HTMLElement && !(full instanceof HTMLMediaElement)) {
    return { parent: full, position: "absolute" };
  }
  const player =
    document.querySelector(".video-js") ||
    document.querySelector("[data-player]") ||
    document.querySelector("video")?.parentElement;
  if (
    player instanceof HTMLElement &&
    player !== document.body &&
    player !== document.documentElement
  ) {
    return { parent: player, position: "absolute" };
  }
  return { parent: document.documentElement, position: "fixed" };
}

function showToast(text: string) {
  const existing = document.getElementById("monitor-toast");
  existing?.remove();

  const { parent, position } = toastHost();
  const el = document.createElement("div");
  el.id = "monitor-toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  el.style.cssText = [
    `position:${position}`,
    "z-index:2147483647",
    "left:50%",
    "top:16px",
    "transform:translateX(-50%)",
    "max-width:min(320px, calc(100% - 24px))",
    "padding:12px 14px",
    "background:#0f1011",
    "color:#f7f8f8",
    "border:1px solid #23252a",
    "border-radius:8px",
    "font:500 13px/1.4 Inter,system-ui,sans-serif",
    "box-shadow:0 8px 24px rgba(0,0,0,.4)",
    "pointer-events:none",
  ].join(";");
  parent.appendChild(el);
  window.setTimeout(() => el.remove(), 8000);
}
