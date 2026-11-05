import type { Enrollment, StoredState } from "./types";
import { pickActiveEnrollment } from "../../web/lib/enrollment";

const DEFAULT_STATE: StoredState = {
  consented: false,
  enrollment: null,
  enrollments: [],
  status: "needs_setup",
  pauseReason: null,
  lastMessage: "",
};

export async function getState(): Promise<StoredState> {
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  const enrollments = Array.isArray(stored.enrollments) ? stored.enrollments : [];
  return {
    consented: Boolean(stored.consented),
    enrollment: stored.enrollment ?? null,
    enrollments,
    status: stored.status ?? "needs_setup",
    pauseReason: stored.pauseReason ?? null,
    lastMessage: stored.lastMessage ?? "",
  };
}

export function classesForPopup(state: StoredState): Enrollment[] {
  const list = state.enrollments ?? [];
  if (state.enrollment && !list.some((item) => item.classId === state.enrollment?.classId)) {
    return [state.enrollment, ...list];
  }
  return list;
}

export { pickActiveEnrollment };

export async function patchState(patch: Partial<StoredState>) {
  const current = await getState();
  const next = { ...current, ...patch };
  if (JSON.stringify(current) === JSON.stringify(next)) return current;
  await chrome.storage.local.set(next);
  return next;
}
