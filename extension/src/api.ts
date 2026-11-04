import { createClerkClient } from "@clerk/chrome-extension/client";
import type { Enrollment } from "./types";

const API_BASE_URL = process.env.API_BASE_URL.replace(/\/$/, "");
const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const clerkFrontendHost = process.env.CLERK_FRONTEND_HOST;

export async function rememberBearer(token?: string) {
  if (!token) return;
  await chrome.storage.local.set({ monitorBearer: token });
}

export async function getSessionToken() {
  const clerk = await createClerkClient({
    publishableKey,
    background: true,
    syncHost: clerkFrontendHost ? `https://${clerkFrontendHost}` : undefined,
  });
  if (clerk.session) {
    const fresh = await clerk.session.getToken();
    if (fresh) {
      await rememberBearer(fresh);
      return fresh;
    }
  }
  const stored = await chrome.storage.local.get("monitorBearer");
  return typeof stored.monitorBearer === "string" ? stored.monitorBearer : null;
}

async function apiFetch(path: string, init: RequestInit = {}, tokenOverride?: string) {
  const token = tokenOverride ?? (await getSessionToken());
  if (!token) {
    throw new Error("Sign in with the extension first.");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }
  return data;
}

export async function joinClass(joinCode: string, token?: string): Promise<Enrollment> {
  const data = (await apiFetch(
    "/api/join",
    {
      method: "POST",
      body: JSON.stringify({ joinCode }),
    },
    token,
  )) as Enrollment;
  return {
    classId: data.classId,
    className: data.className,
    joinCode: data.joinCode,
    netacadCourseId: data.netacadCourseId,
  };
}

export async function fetchEnrollment() {
  const data = (await apiFetch("/api/enrollment")) as {
    enrollment: Enrollment | null;
  };
  return data.enrollment;
}

export async function postHeartbeat(body: {
  classId: string;
  url: string;
  tabVisible: boolean;
  windowFocused: boolean;
  idle: boolean;
  intervalSeconds: number;
}) {
  return apiFetch("/api/events", {
    method: "POST",
    body: JSON.stringify(body),
  }) as Promise<{
    credited: boolean;
    status: "tracking" | "idle" | "paused" | "warning";
    pauseReason: "wrong_course" | "off_site" | "idle" | "tab_hidden" | "window_blur" | null;
    activeSeconds: number;
  }>;
}
