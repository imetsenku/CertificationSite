import {
  assessmentTitle,
  classifyAssessment,
  type AssessmentKind,
} from "../../web/lib/assessment";
import { handlePlayerMessage, type PlayerMessage } from "./video-tracker";

const TICK_MS = 10_000;

let idle = false;
let lastProgressAt = 0;

function isTopFrame() {
  return window === window.top;
}

let sentPageLoad = false;

function pushLessonText(el: Element | null, into: string[]) {
  if (!el) return;
  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  if (text && text.length <= 160 && !into.includes(text)) into.push(text);
}

function collectCurrentLesson(
  root: ParentNode,
  into: string[],
  depth: number,
  state: { foundH1: boolean },
) {
  if (depth > 8 || into.length >= 8) return;
  if (!("querySelectorAll" in root)) return;
  for (const el of Array.from(root.querySelectorAll("[aria-current='page']"))) {
    pushLessonText(el, into);
  }
  if (!state.foundH1) {
    const h1 = root.querySelector("h1");
    if (h1) {
      pushLessonText(h1, into);
      state.foundH1 = true;
    }
  }
  let scanned = 0;
  for (const el of Array.from(root.querySelectorAll("*"))) {
    if (scanned++ > 80) break;
    if (el.shadowRoot) collectCurrentLesson(el.shadowRoot, into, depth + 1, state);
    if (into.length >= 8) return;
  }
}

function collectSignals() {
  const current: string[] = [];
  collectCurrentLesson(document, current, 0, { foundH1: false });
  return { title: document.title, current, headings: current };
}

function assessmentPayload(): {
  assessmentKind: AssessmentKind | null;
  assessmentTitle: string | null;
} {
  const signals = collectSignals();
  const kind = classifyAssessment(signals);
  return {
    assessmentKind: kind,
    assessmentTitle: assessmentTitle(signals, kind),
  };
}

function tick(pageLoad = false) {
  const payload = assessmentPayload();
  if (!isTopFrame()) {
    if (payload.assessmentKind && payload.assessmentTitle) {
      void chrome.runtime.sendMessage({
        type: "ASSESSMENT_HINT",
        assessmentKind: payload.assessmentKind,
        assessmentTitle: payload.assessmentTitle,
      });
    }
    return;
  }
  const load = pageLoad || !sentPageLoad;
  sentPageLoad = true;
  void chrome.runtime.sendMessage({
    type: "NETACAD_TICK",
    url: location.href,
    tabVisible: document.visibilityState === "visible",
    assessmentKind: payload.assessmentKind,
    assessmentTitle: payload.assessmentTitle,
    pageLoad: load,
  });
}

tick(true);
setInterval(() => tick(false), TICK_MS);
document.addEventListener("visibilitychange", () => tick(false));
window.addEventListener("pageshow", () => {
  sentPageLoad = false;
  tick(true);
});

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
    if (isTopFrame()) showToast(signal.toast);
    else void chrome.runtime.sendMessage({ type: "TOAST_TOP", text: signal.toast });
  }

  void chrome.runtime.sendMessage({
    type: "VIDEO_SIGNAL",
    url: location.href,
    tabVisible: document.visibilityState === "visible",
    videoEvents: signal.events,
    videoProgress: signal.progress,
  });
});

function showToast(text: string) {
  if (!isTopFrame()) return;
  const existing = document.getElementById("monitor-toast");
  existing?.remove();

  const el = document.createElement("div");
  el.id = "monitor-toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  el.style.cssText = [
    "position:fixed",
    "z-index:2147483647",
    "left:50%",
    "top:16px",
    "transform:translateX(-50%)",
    "max-width:min(360px, calc(100% - 24px))",
    "padding:12px 14px",
    "background:#0f1011",
    "color:#f7f8f8",
    "border:1px solid #23252a",
    "border-radius:8px",
    "font:500 13px/1.4 Inter,system-ui,sans-serif",
    "box-shadow:0 8px 24px rgba(0,0,0,.4)",
    "pointer-events:none",
  ].join(";");
  document.documentElement.appendChild(el);
  window.setTimeout(() => el.remove(), 8000);
}
