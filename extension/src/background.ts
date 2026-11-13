import {
  ASSESSMENT_TOAST,
  parseAssessmentKind,
  shouldDropStaleAssessment,
  shouldLogAssessmentLeave,
  type AssessmentKind,
} from "../../web/lib/assessment";
import { evaluateHeartbeat, WARNING_TOAST, type HeartbeatStatus } from "../../web/lib/heartbeat";
import { parseNetacadCourseId } from "../../web/lib/netacad-url";
import { VIDEO_TOAST } from "../../web/lib/video-metrics";
import { PRODUCTION_WEB_URL } from "../../web/lib/extension-install";
import { fetchEnrollments, joinClass, leaveClass, postHeartbeat, rememberBearer } from "./api";
import { clearBearer, persistClerkCookies } from "./session";
import { setBadge } from "./badge";
import { getState, patchState, pickActiveEnrollment } from "./storage";
import type { Enrollment, ExtensionMessage } from "./types";

const IDLE_SECONDS = 60;
const HEARTBEAT_SECONDS = 10;

let lastTickAt = 0;
let lastWarning: "wrong_course" | "off_site" | null = null;
let lastAssessmentKind: AssessmentKind | null = null;
let lastAssessmentTitle: string | null = null;
let lastAssessmentToastAt = 0;
let lastTickViewId: string | null = null;
let assessmentHint: { kind: AssessmentKind; title: string; at: number } | null = null;

chrome.runtime.onInstalled.addListener(() => {
  chrome.idle.setDetectionInterval(IDLE_SECONDS);
  void setBadge("needs_setup");
});

chrome.idle.setDetectionInterval(IDLE_SECONDS);

const CLERK_TICKET_KEY = "clerkTicket";

function isExtensionAuthPage(url: string | undefined) {
  if (!url) return false;
  return (
    url.startsWith("http://localhost:3000/") ||
    url.startsWith("http://127.0.0.1:3000/") ||
    url.startsWith(`${PRODUCTION_WEB_URL}/`)
  );
}

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  const ticket = message as { type?: string; ticket?: string };
  if (
    ticket.type !== "CLERK_TICKET" ||
    !isExtensionAuthPage(sender.url) ||
    typeof ticket.ticket !== "string"
  ) {
    return;
  }
  void chrome.storage.local.set({ [CLERK_TICKET_KEY]: ticket.ticket }).then(() => {
    sendResponse({ ok: true });
  });
  return true;
});

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, sender, sendResponse) => {
    if (message.type === "GET_STATE") {
      getState()
        .then(sendResponse)
        .catch((error: unknown) => {
          sendResponse({
            error: error instanceof Error ? error.message : "Could not read state.",
          });
        });
      return true;
    }

    if (message.type === "SESSION") {
      void (async () => {
        await persistClerkCookies();
        await rememberBearer(message.token);
        await hydrateEnrollments();
        sendResponse({ ok: true });
      })();
      return true;
    }

    if (message.type === "JOIN") {
      void rememberBearer(message.token);
      joinClass(message.joinCode, message.token)
        .then(async (enrollment) => {
          const state = await rememberEnrollment(enrollment);
          await setBadge("paused");
          sendResponse({ ok: true, state });
        })
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not join.",
          });
        });
      return true;
    }

    if (message.type === "LEAVE_CLASS") {
      void rememberBearer(message.token);
      leaveClass(message.classId, message.token)
        .then(async () => {
          const current = await getState();
          const enrollments = current.enrollments.filter(
            (item) => item.classId !== message.classId,
          );
          const stillSelected = current.enrollment?.classId !== message.classId;
          const enrollment = stillSelected ? current.enrollment : (enrollments[0] ?? null);
          const state = await patchState({
            enrollments,
            enrollment,
            status: enrollment ? "paused" : "needs_setup",
            lastMessage: enrollment
              ? `Selected ${enrollment.className}`
              : "Removed from this popup. Enter the class code to use it again.",
          });
          await setBadge(enrollment ? "paused" : "needs_setup");
          sendResponse({ ok: true, state });
        })
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not remove that class.",
          });
        });
      return true;
    }

    if (message.type === "SELECT_CLASS") {
      void (async () => {
        const current = await getState();
        const enrollment =
          current.enrollments.find((item) => item.classId === message.classId) ??
          (current.enrollment?.classId === message.classId ? current.enrollment : undefined);
        if (!enrollment) {
          sendResponse({ ok: false, error: "That class is not on this account." });
          return;
        }
        const state = await patchState({
          enrollment,
          consented: true,
          status: "paused",
          lastMessage: `Selected ${enrollment.className}`,
        });
        await setBadge("paused");
        sendResponse({ ok: true, state });
      })();
      return true;
    }

    if (message.type === "SIGN_OUT") {
      void clearBearer();
      patchState({
        consented: false,
        enrollment: null,
        enrollments: [],
        status: "signed_out",
        pauseReason: null,
        lastMessage: "",
      })
        .then(async () => {
          await setBadge("signed_out");
          sendResponse({ ok: true });
        })
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not sign out.",
          });
        });
      return true;
    }

    if (message.type === "ASSESSMENT_HINT") {
      assessmentHint = {
        kind: message.assessmentKind,
        title: message.assessmentTitle,
        at: Date.now(),
      };
      return false;
    }

    if (message.type === "NETACAD_TICK") {
      void handleTick({
        url: message.url,
        tabVisible: message.tabVisible,
        windowId: sender.tab?.windowId,
        tabId: sender.tab?.id,
        assessmentKind: message.assessmentKind,
        assessmentTitle: message.assessmentTitle,
        pageLoad: message.pageLoad,
      }).then(sendResponse);
      return true;
    }

    if (message.type === "TOAST_TOP") {
      void toastTopFrame(sender.tab?.id, message.text);
      return false;
    }

    if (message.type === "VIDEO_SIGNAL") {
      void handleVideoSignal({
        url: netacadUrlForIngest(sender.tab?.url, message.url),
        tabVisible: message.tabVisible,
        videoEvents: message.videoEvents,
        videoProgress: message.videoProgress,
        windowId: sender.tab?.windowId,
        tabId: sender.tab?.id,
      }).then(sendResponse);
      return true;
    }

    return false;
  },
);

chrome.idle.onStateChanged.addListener(() => {
  void broadcastIdle();
  void refreshFromActiveTab();
});

chrome.windows.onFocusChanged.addListener(() => {
  void refreshFromActiveTab();
});

chrome.tabs.onRemoved.addListener(() => {
  void handleOffSiteIfNoNetacad();
});
chrome.tabs.onUpdated.addListener(() => {
  void handleOffSiteIfNoNetacad();
});

chrome.alarms.create("watchdog", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "watchdog") return;
  if (Date.now() - lastTickAt < 25_000) return;
  void handleOffSiteIfNoNetacad();
});

async function handleTick(input: {
  url: string;
  tabVisible: boolean;
  windowId?: number;
  tabId?: number;
  assessmentKind?: AssessmentKind | null;
  assessmentTitle?: string | null;
  pageLoad?: boolean;
}) {
  lastTickAt = Date.now();
  const state = await getState();
  if (!state.consented || !state.enrollment) {
    await setBadge("needs_setup");
    return { skipped: true };
  }

  const idleState = await chrome.idle.queryState(IDLE_SECONDS);
  const idle = idleState !== "active";
  let windowFocused = false;
  if (typeof input.windowId === "number") {
    try {
      const win = await chrome.windows.get(input.windowId);
      windowFocused = Boolean(win.focused);
    } catch {
      windowFocused = false;
    }
  }
  const popupOpen = await isMonitorPopupOpen();
  const parsed = parseNetacadCourseId(input.url);
  const nextViewId = parsed.ok ? parsed.viewId : null;
  if (
    shouldDropStaleAssessment({
      previousViewId: lastTickViewId,
      nextViewId,
      pageLoad: input.pageLoad === true,
    })
  ) {
    assessmentHint = null;
    lastAssessmentKind = null;
    lastAssessmentTitle = null;
  }
  if (nextViewId) lastTickViewId = nextViewId;

  const assessmentKind = parseAssessmentKind(input.assessmentKind);
  const assessmentTitle = input.assessmentTitle ?? null;
  if (assessmentKind == null) {
    assessmentHint = null;
  }

  const decision = evaluateHeartbeat(
    {
      url: input.url,
      tabVisible: input.tabVisible,
      windowFocused,
      idle,
    },
    state.enrollment.netacadCourseId,
  );
  if (assessmentKind) {
    lastAssessmentKind = assessmentKind;
    lastAssessmentTitle = assessmentTitle;
  } else if (decision.status === "tracking" || input.pageLoad) {
    lastAssessmentKind = null;
    lastAssessmentTitle = null;
  }
  const kindForLeave = assessmentKind ?? lastAssessmentKind;
  if (
    shouldLogAssessmentLeave(decision, { kind: kindForLeave, popupOpen }) &&
    kindForLeave
  ) {
    await toastAssessmentLeave(input.tabId, kindForLeave);
  } else if (kindForLeave && (decision.status === "tracking" || decision.pauseReason === "idle")) {
    lastAssessmentToastAt = 0;
  }

  try {
    const result = await postHeartbeat({
      classId: state.enrollment.classId,
      url: input.url,
      tabVisible: input.tabVisible,
      windowFocused,
      idle,
      intervalSeconds: HEARTBEAT_SECONDS,
      assessmentKind,
      assessmentTitle,
      popupOpen,
    });

    await patchState({
      status: result.status,
      pauseReason: result.pauseReason,
      lastMessage: statusMessage(result.status, result.pauseReason),
    });
    await setBadge(result.status);
    await maybeToast(input.tabId, result.status, result.pauseReason);
    await sendIdleToTab(input.tabId);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Heartbeat failed.";
    await patchState({
      lastMessage: usableLastMessage(message) || "Time is paused.",
      status: "paused",
    });
    await setBadge("paused");
    return { error: message };
  }
}

async function handleOffSiteIfNoNetacad() {
  const tabs = await chrome.tabs.query({ url: "https://www.netacad.com/*" });
  if (tabs.length > 0) return;
  await postOffSite();
}

async function postOffSite() {
  const state = await getState();
  if (!state.enrollment || !state.consented) return;
  if (state.pauseReason === "off_site") return;

  try {
    if (lastAssessmentKind) {
      await toastAssessmentLeave(undefined, lastAssessmentKind);
    }
    const result = await postHeartbeat({
      classId: state.enrollment.classId,
      url: "https://example.com/",
      tabVisible: true,
      windowFocused: true,
      idle: false,
      intervalSeconds: HEARTBEAT_SECONDS,
      assessmentKind: lastAssessmentKind,
      assessmentTitle: lastAssessmentTitle,
      popupOpen: false,
    });
    await patchState({
      status: result.status,
      pauseReason: result.pauseReason,
      lastMessage: WARNING_TOAST.off_site,
    });
  } catch {
    await patchState({
      status: "warning",
      pauseReason: "off_site",
      lastMessage: WARNING_TOAST.off_site,
    });
  }
  await setBadge("warning");
}

async function refreshFromActiveTab() {
  const tabs = await chrome.tabs.query({
    active: true,
    url: "https://www.netacad.com/*",
  });
  const tab = tabs[0];
  if (!tab?.id || !tab.url) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "REQUEST_TICK" });
  } catch {
    // Content script not injected yet.
  }
}

async function rememberEnrollment(enrollment: Enrollment) {
  const current = await getState();
  const enrollments = [
    ...current.enrollments.filter((item) => item.classId !== enrollment.classId),
    enrollment,
  ];
  return patchState({
    enrollment,
    enrollments,
    consented: true,
    status: "paused",
    lastMessage: `Joined ${enrollment.className}`,
  });
}

async function hydrateEnrollments() {
  const current = await getState();
  try {
    const list = await fetchEnrollments();
    const active = pickActiveEnrollment(list, current.enrollment?.classId);
    const wasAway = current.status === "signed_out" || current.status === "needs_setup";
    const next = await patchState({
      enrollments: list,
      enrollment: active,
      consented: list.length > 0 ? true : current.consented,
      status: active ? (wasAway ? "paused" : current.status) : "needs_setup",
      lastMessage: active
        ? usableLastMessage(current.lastMessage) || `Joined ${active.className}`
        : usableLastMessage(current.lastMessage),
    });
    if (active && wasAway) await setBadge("paused");
    return next;
  } catch {
    return current;
  }
}

async function maybeToast(
  tabId: number | undefined,
  status: HeartbeatStatus,
  pauseReason: "wrong_course" | "off_site" | "idle" | "tab_hidden" | "window_blur" | null,
) {
  if (status === "left_quiz" || status === "left_exam") {
    lastWarning = null;
    return;
  }
  if (status !== "warning") {
    lastWarning = null;
    return;
  }
  if (pauseReason !== "wrong_course" && pauseReason !== "off_site") return;
  if (lastWarning === pauseReason) return;
  lastWarning = pauseReason;
  await toastTopFrame(tabId, WARNING_TOAST[pauseReason]);
}

async function toastTopFrame(tabId: number | undefined, text: string) {
  if (typeof tabId !== "number" || !text) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: "TOAST", text }, { frameId: 0 });
  } catch {
    try {
      await chrome.tabs.sendMessage(tabId, { type: "TOAST", text });
    } catch {
      // Content script not injected yet.
    }
  }
}

async function handleVideoSignal(input: {
  url: string;
  tabVisible: boolean;
  videoEvents: import("./types").VideoSignalMessage["videoEvents"];
  videoProgress: import("./types").VideoSignalMessage["videoProgress"];
  windowId?: number;
  tabId?: number;
}) {
  const state = await getState();
  if (!state.consented || !state.enrollment) return { skipped: true };

  const idleState = await chrome.idle.queryState(IDLE_SECONDS);
  const idle = idleState !== "active";
  let windowFocused = false;
  if (typeof input.windowId === "number") {
    try {
      const win = await chrome.windows.get(input.windowId);
      windowFocused = Boolean(win.focused);
    } catch {
      windowFocused = false;
    }
  }

  const flagged = input.videoEvents.some(
    (event) => event.type === "video_skip" || event.type === "video_rate",
  );
  const text = input.videoEvents.some((event) => event.type === "video_skip")
    ? VIDEO_TOAST.skip
    : VIDEO_TOAST.rate;

  if (flagged) {
    await setBadge("warning");
    await patchState({
      status: "warning",
      lastMessage: text,
    });
  }

  try {
    return await postHeartbeat({
      classId: state.enrollment.classId,
      url: input.url,
      tabVisible: input.tabVisible,
      windowFocused,
      idle,
      videoEvents: input.videoEvents,
      videoProgress: input.videoProgress,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Video ingest failed." };
  }
}

async function sendIdleToTab(tabId?: number) {
  if (typeof tabId !== "number") return;
  const idleState = await chrome.idle.queryState(IDLE_SECONDS);
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "MONITOR_STATE",
      idle: idleState !== "active",
    });
  } catch {
    // Content script not injected yet.
  }
}

async function broadcastIdle() {
  const tabs = [
    ...(await chrome.tabs.query({ url: "https://www.netacad.com/*" })),
    ...(await chrome.tabs.query({ url: "https://players.brightcove.net/*" })),
  ];
  for (const tab of tabs) {
    await sendIdleToTab(tab.id);
  }
}

function netacadUrlForIngest(tabUrl: string | undefined, frameUrl: string) {
  try {
    if (tabUrl && new URL(tabUrl).hostname === "www.netacad.com") return tabUrl;
  } catch {
    // Ignore malformed tab URLs and fall back to the frame URL.
  }
  return frameUrl;
}

function usableLastMessage(text: string) {
  if (!text) return "";
  if (
    /host permissions|Could not establish connection|Extension context invalidated|Failed to fetch/i.test(
      text,
    )
  ) {
    return "";
  }
  return text;
}

async function isMonitorPopupOpen() {
  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.POPUP],
    });
    return contexts.length > 0;
  } catch {
    return false;
  }
}

async function toastAssessmentLeave(
  tabId: number | undefined,
  kind: AssessmentKind,
) {
  if (Date.now() - lastAssessmentToastAt < 2000) return;
  lastAssessmentToastAt = Date.now();
  const text = ASSESSMENT_TOAST[kind];
  if (typeof tabId === "number") {
    await toastTopFrame(tabId, text);
    return;
  }
  const tabs = await chrome.tabs.query({ url: "https://www.netacad.com/*" });
  for (const tab of tabs) {
    await toastTopFrame(tab.id, text);
  }
}

function statusMessage(
  status: HeartbeatStatus,
  pauseReason: string | null,
) {
  if (status === "tracking") return "Tracking assigned NetAcad course.";
  if (status === "on_quiz") return "On quiz — stay on this tab.";
  if (status === "on_exam") return "On exam — stay on this tab.";
  if (status === "left_quiz") return "Left quiz — logged.";
  if (status === "left_exam") return "Left exam — logged.";
  if (pauseReason === "wrong_course") return WARNING_TOAST.wrong_course;
  if (pauseReason === "off_site") return WARNING_TOAST.off_site;
  if (pauseReason === "idle") return "Paused — idle.";
  if (pauseReason === "tab_hidden") return "Paused — tab not visible.";
  if (pauseReason === "window_blur") {
    return "Click the NetAcad lesson tab to start tracking. Time pauses while this popup is open.";
  }
  return "Time is paused.";
}
