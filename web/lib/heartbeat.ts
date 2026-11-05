import type { EventType } from "./event-types";
import { parseNetacadCourseId } from "./netacad-url";

export type HeartbeatPayload = {
  url: string;
  tabVisible: boolean;
  windowFocused: boolean;
  idle: boolean;
};

export type HeartbeatStatus =
  | "tracking"
  | "idle"
  | "paused"
  | "warning"
  | "on_quiz"
  | "on_exam"
  | "left_quiz"
  | "left_exam";

export type HeartbeatDecision = {
  courseId: string | null;
  viewId: string | null;
  credit: boolean;
  pauseReason: EventType | null;
  status: HeartbeatStatus;
};

/**
 * Credit time only when the student is on NetAcad, the launch `id=` matches
 * the class course, the tab is visible, the window is focused, and they are
 * not idle. `view=` is recorded but never required.
 */
export function evaluateHeartbeat(
  payload: HeartbeatPayload,
  classCourseId: string,
): HeartbeatDecision {
  const parsed = parseNetacadCourseId(payload.url);

  if (!parsed.ok) {
    if (parsed.reason === "missing_id") {
      return {
        courseId: null,
        viewId: null,
        credit: false,
        pauseReason: "wrong_course",
        status: "warning",
      };
    }
    return {
      courseId: null,
      viewId: null,
      credit: false,
      pauseReason: "off_site",
      status: "warning",
    };
  }

  if (parsed.courseId !== classCourseId) {
    return {
      courseId: parsed.courseId,
      viewId: parsed.viewId,
      credit: false,
      pauseReason: "wrong_course",
      status: "warning",
    };
  }

  if (payload.idle) {
    return {
      courseId: parsed.courseId,
      viewId: parsed.viewId,
      credit: false,
      pauseReason: "idle",
      status: "idle",
    };
  }

  if (!payload.tabVisible) {
    return {
      courseId: parsed.courseId,
      viewId: parsed.viewId,
      credit: false,
      pauseReason: "tab_hidden",
      status: "paused",
    };
  }

  if (!payload.windowFocused) {
    return {
      courseId: parsed.courseId,
      viewId: parsed.viewId,
      credit: false,
      pauseReason: "window_blur",
      status: "paused",
    };
  }

  return {
    courseId: parsed.courseId,
    viewId: parsed.viewId,
    credit: true,
    pauseReason: null,
    status: "tracking",
  };
}

export const WARNING_TOAST: Record<"wrong_course" | "off_site", string> = {
  wrong_course:
    "You are not on the assigned NetAcad course. Time is paused — this was logged.",
  off_site: "Time is paused because you left NetAcad. This was logged.",
};

/** Cap client-reported intervals so a bad client cannot dump minutes. */
export function clampHeartbeatSeconds(intervalSeconds: unknown) {
  const n = typeof intervalSeconds === "number" ? intervalSeconds : 10;
  if (!Number.isFinite(n)) return 10;
  return Math.min(15, Math.max(1, Math.round(n)));
}
