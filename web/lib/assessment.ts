import type { EventType } from "./event-types";
import type { HeartbeatDecision, HeartbeatStatus } from "./heartbeat";

export type AssessmentKind = "quiz" | "exam";

export type AssessmentSignals = {
  title?: string;
  /** Current lesson only (`aria-current` + main h1). Preferred over `headings`. */
  current?: string[];
  /** Fallback when `current` is omitted (tests / older callers). */
  headings?: string[];
};

export const ASSESSMENT_LEAVE_DEDUPE_MS = 15_000;
export const ASSESSMENT_TITLE_MAX = 120;

export const ASSESSMENT_TOAST: Record<AssessmentKind, string> = {
  quiz: "You left this quiz — this was logged for your instructor.",
  exam: "You left this exam — this was logged for your instructor.",
};

const GENERIC_TITLE = /cisco networking academy/i;
const CYU = /check\s+your\s+understanding/i;
const PACKET_TRACER = /packet\s+tracer/i;
const LAB = /\blab(?:oratory)?\b/i;
const RESULTS =
  /quiz\s+results|your\s+score|review\s+answers|\bsubmitted\b|\bpassed\b|score\s*:/i;
const MODULE_QUIZ = /\b(?:module|topic|chapter)\s+quiz\b/i;
const NUMBERED_QUIZ = /\b\d+(?:\.\d+)+\s+\S.*\bquiz\b/i;
const QUIZ_HEADING =
  /^(?:\d+(?:\.\d+)*\s+)?(?:(?:module|chapter|topic)\s+\d+\s*[:.\-]?\s*)?quiz\b/i;
const QUALIFIED_EXAM =
  /\b(?:final|chapter|checkpoint|course|module|practice|skills)\s+(?:skills\s+)?exam\b/i;
const EXAM_HEADING =
  /^(?:\d+(?:\.\d+)*\s+)?(?:the\s+)?(?:(?:module|chapter|course)\s+\d+\s*[:.\-]?\s*)?(?:final\s+|practice\s+|checkpoint\s+|skills\s+)?exam\b/i;

function textsOf(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const texts: string[] = [];
  for (const value of values) {
    const text = value?.replace(/\s+/g, " ").trim() ?? "";
    if (!text || seen.has(text)) continue;
    seen.add(text);
    texts.push(text);
  }
  return texts;
}

function lessonTexts(signals: AssessmentSignals): string[] {
  const lesson = signals.current ?? signals.headings ?? [];
  const title = signals.title?.replace(/\s+/g, " ").trim() ?? "";
  const usableTitle = title && !GENERIC_TITLE.test(title) ? title : undefined;
  return textsOf([usableTitle, ...lesson]);
}

function classifyOne(text: string): AssessmentKind | "ignore" | "results" | null {
  if (RESULTS.test(text)) return "results";
  if (CYU.test(text) || PACKET_TRACER.test(text) || LAB.test(text)) {
    return "ignore";
  }
  if (QUALIFIED_EXAM.test(text) || EXAM_HEADING.test(text)) return "exam";
  if (MODULE_QUIZ.test(text) || NUMBERED_QUIZ.test(text) || QUIZ_HEADING.test(text)) {
    return "quiz";
  }
  return null;
}

/** Current lesson only. Never pass question bodies or sidebar leftovers. */
export function classifyAssessment(signals: AssessmentSignals): AssessmentKind | null {
  const texts = lessonTexts(signals);
  let found: AssessmentKind | null = null;
  for (const text of texts) {
    const kind = classifyOne(text);
    if (kind === "results") return null;
    if (kind === "exam") return "exam";
    if (kind === "quiz") found = "quiz";
  }
  return found;
}

export function assessmentTitle(
  signals: AssessmentSignals,
  kind: AssessmentKind | null = classifyAssessment(signals),
): string | null {
  if (!kind) return null;
  for (const text of lessonTexts(signals)) {
    if (classifyOne(text) === kind) {
      return text.slice(0, ASSESSMENT_TITLE_MAX);
    }
  }
  const fallback = lessonTexts(signals)[0];
  return fallback ? fallback.slice(0, ASSESSMENT_TITLE_MAX) : null;
}

export function parseAssessmentKind(value: unknown): AssessmentKind | null {
  return value === "quiz" || value === "exam" ? value : null;
}

/**
 * Explicit `null` from the live client means not a quiz now.
 * Learned rows apply only when the client omitted the field.
 */
export function resolveLiveAssessmentKind(input: {
  sent: unknown;
  learned: AssessmentKind | null;
}): AssessmentKind | null {
  if (input.sent === undefined) return input.learned;
  return parseAssessmentKind(input.sent);
}

export function shouldDropStaleAssessment(input: {
  previousViewId: string | null;
  nextViewId: string | null;
  pageLoad: boolean;
}): boolean {
  if (input.pageLoad) return true;
  if (
    input.previousViewId &&
    input.nextViewId &&
    input.previousViewId !== input.nextViewId
  ) {
    return true;
  }
  return false;
}

const LEAVE_REASONS: EventType[] = [
  "tab_hidden",
  "window_blur",
  "off_site",
  "wrong_course",
];

export function shouldLogAssessmentLeave(
  decision: HeartbeatDecision,
  input: { kind: AssessmentKind | null; popupOpen: boolean },
): boolean {
  if (!input.kind) return false;
  if (decision.pauseReason === "idle") return false;
  if (input.popupOpen && decision.pauseReason === "window_blur") return false;
  if (!decision.pauseReason) return false;
  return LEAVE_REASONS.includes(decision.pauseReason);
}

export function assessmentHeartbeatStatus(
  decision: HeartbeatDecision,
  input: { kind: AssessmentKind | null; popupOpen: boolean },
): HeartbeatStatus {
  if (!input.kind) return decision.status;
  if (decision.pauseReason === "idle") return "idle";
  if (shouldLogAssessmentLeave(decision, input)) {
    return input.kind === "exam" ? "left_exam" : "left_quiz";
  }
  if (decision.status === "tracking") {
    return input.kind === "exam" ? "on_exam" : "on_quiz";
  }
  if (input.popupOpen && decision.pauseReason === "window_blur") {
    return input.kind === "exam" ? "on_exam" : "on_quiz";
  }
  return decision.status;
}

export function leaveReasonLabel(reason: string | null | undefined) {
  switch (reason) {
    case "tab_hidden":
      return "Tab hidden";
    case "window_blur":
      return "Chrome unfocused";
    case "off_site":
      return "Left NetAcad";
    case "wrong_course":
      return "Wrong course";
    default:
      return "Left the assessment tab";
  }
}
