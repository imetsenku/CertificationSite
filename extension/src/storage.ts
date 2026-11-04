import type { StoredState } from "./types";

const DEFAULT_STATE: StoredState = {
  consented: false,
  enrollment: null,
  status: "needs_setup",
  pauseReason: null,
  lastMessage: "",
};

export async function getState(): Promise<StoredState> {
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  return {
    consented: Boolean(stored.consented),
    enrollment: stored.enrollment ?? null,
    status: stored.status ?? "needs_setup",
    pauseReason: stored.pauseReason ?? null,
    lastMessage: stored.lastMessage ?? "",
  };
}

export async function patchState(patch: Partial<StoredState>) {
  const current = await getState();
  const next = { ...current, ...patch };
  await chrome.storage.local.set(next);
  return next;
}
