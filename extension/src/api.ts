import { createClerkClient } from "@clerk/chrome-extension/client";
import {
  clerkPublishableKey,
  persistClerkCookies,
  persistClerkClientJwt,
  readBearer,
  rememberBearer,
} from "./session";
import type { AssessmentKind } from "../../web/lib/assessment";
import { PRODUCT_NAME } from "../../web/lib/brand";
import { PRODUCTION_WEB_URL } from "../../web/lib/extension-install";
import type { Enrollment, VideoSignalMessage } from "./types";

const API_BASE_URL = process.env.API_BASE_URL.replace(/\/$/, "");
const API_BASES = [
  ...new Set(
    [
      API_BASE_URL,
      PRODUCTION_WEB_URL,
      "http://127.0.0.1:3000",
      "http://localhost:3000",
    ].filter(Boolean),
  ),
];

export { rememberBearer };

type BackgroundClerk = Awaited<ReturnType<typeof createClerkClient>>;
let backgroundClerk: BackgroundClerk | null = null;
let backgroundClerkLoading: Promise<BackgroundClerk> | null = null;

async function getBackgroundClerk() {
  if (backgroundClerk) return backgroundClerk;
  if (backgroundClerkLoading) return backgroundClerkLoading;
  backgroundClerkLoading = createClerkClient({
    publishableKey: clerkPublishableKey(),
    background: true,
  })
    .then((clerk) => {
      backgroundClerk = clerk;
      return clerk;
    })
    .finally(() => {
      backgroundClerkLoading = null;
    });
  return backgroundClerkLoading;
}

export async function getSessionToken() {
  await persistClerkCookies();
  try {
    const clerk = await getBackgroundClerk();
    if (clerk.session) {
      const fresh = await clerk.session.getToken();
      if (fresh) {
        await rememberBearer(fresh);
        return fresh;
      }
    }
  } catch {
    // Fall through to the last token the popup stored.
  }
  return readBearer();
}

function isUnreachable(error: unknown) {
  return error instanceof TypeError && /Failed to fetch|NetworkError|Load failed/i.test(error.message);
}

async function apiFetch(path: string, init: RequestInit = {}, tokenOverride?: string) {
  const token = tokenOverride ?? (await getSessionToken());
  if (!token) {
    throw new Error("Sign in with the extension first.");
  }

  for (const base of API_BASES) {
    try {
      const response = await fetch(`${base}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...(init.headers ?? {}),
        },
      });

      const header =
        response.headers.get("Clerk-Db-Jwt") ?? response.headers.get("Authorization");
      if (header) await persistClerkClientJwt(header);

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 401) {
          backgroundClerk = null;
        }
        throw new Error(data.error ?? `Request failed (${response.status})`);
      }
      return data;
    } catch (error) {
      if (!isUnreachable(error)) throw error;
    }
  }

  throw new Error(
    `Could not reach ${PRODUCT_NAME}. Check you are online, then click the NetAcad lesson tab.`,
  );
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

export async function leaveClass(classId: string, token?: string) {
  await apiFetch(
    "/api/enrollment/leave",
    {
      method: "POST",
      body: JSON.stringify({ classId }),
    },
    token,
  );
}

export async function fetchEnrollments() {
  const data = (await apiFetch("/api/enrollment")) as {
    enrollments?: Enrollment[];
    enrollment: Enrollment | null;
  };
  if (Array.isArray(data.enrollments)) return data.enrollments;
  return data.enrollment ? [data.enrollment] : [];
}

export async function postHeartbeat(body: {
  classId: string;
  url: string;
  tabVisible: boolean;
  windowFocused: boolean;
  idle: boolean;
  intervalSeconds?: number;
  assessmentKind?: AssessmentKind | null;
  assessmentTitle?: string | null;
  popupOpen?: boolean;
  videoEvents?: VideoSignalMessage["videoEvents"];
  videoProgress?: VideoSignalMessage["videoProgress"];
}) {
  return apiFetch("/api/events", {
    method: "POST",
    body: JSON.stringify(body),
  }) as Promise<{
    credited: boolean;
    status:
      | "tracking"
      | "idle"
      | "paused"
      | "warning"
      | "on_quiz"
      | "on_exam"
      | "left_quiz"
      | "left_exam";
    pauseReason: "wrong_course" | "off_site" | "idle" | "tab_hidden" | "window_blur" | null;
    activeSeconds: number;
  }>;
}
