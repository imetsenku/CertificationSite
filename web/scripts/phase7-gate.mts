/**
 * Phase 7 ingest gate for video skip / rate / watch %. Does not print secrets.
 * Live NetAcad player calibration is separate.
 */
import { and, desc, eq } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "../db";
import { events, videoProgress } from "../db/schema";

const COURSE_ID = "abb5810f-a745-4fbd-a1c1-414f3335cadd";
const JOIN_CODE = "A4T-294G";
const MATCHING_URL = `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=81e23b77-ff5a-574a-891e-56bcfdfc1498`;
const WRONG_COURSE_URL = `https://www.netacad.com/launch?id=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee&tab=curriculum`;
const STUDENT_EMAIL = "phase6.student@example.com";
const VIDEO_ID = "phase7-gate-video";

function parseEnv(text: string) {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const cut = line.replace(/^export\s+/, "");
    const eqSign = cut.indexOf("=");
    if (eqSign === -1) continue;
    const key = cut.slice(0, eqSign);
    let val = cut.slice(eqSign + 1);
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const env = parseEnv(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local"), "utf8"),
);
for (const [key, value] of Object.entries(env)) {
  if (!process.env[key]) process.env[key] = value;
}
const secret = env.CLERK_SECRET_KEY;
if (!secret) throw new Error("CLERK_SECRET_KEY missing");
const apiBase = process.env.API_BASE_URL ?? "http://localhost:3000";

async function clerkFetch(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) throw new Error(`Clerk ${response.status}`);
  return data;
}

async function sessionJwt() {
  const existing = (await clerkFetch(
    `/users?email_address=${encodeURIComponent(STUDENT_EMAIL)}`,
  )) as { data?: Array<{ id: string }> } | Array<{ id: string }>;
  const users = Array.isArray(existing) ? existing : (existing.data ?? []);
  const userId = users[0]?.id;
  if (!userId) throw new Error("phase 6 student missing");
  const session = (await clerkFetch("/sessions", {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  })) as { id: string };
  const token = (await clerkFetch(`/sessions/${session.id}/tokens`, {
    method: "POST",
    body: JSON.stringify({}),
  })) as { jwt: string };
  if (!token.jwt) throw new Error("no jwt");
  return token.jwt;
}

async function api(path: string, jwt: string, init: RequestInit = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const data = (await response.json()) as Record<string, unknown>;
  return { status: response.status, data };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const jwt = await sessionJwt();
const joined = await api("/api/join", jwt, {
  method: "POST",
  body: JSON.stringify({ joinCode: JOIN_CODE }),
});
assert(joined.status === 200, `join failed: ${joined.status}`);
const classId = joined.data.classId as string;

const skip = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: MATCHING_URL,
    tabVisible: true,
    windowFocused: true,
    idle: false,
    videoEvents: [
      { type: "video_skip", videoId: VIDEO_ID, metadata: { from: 10, to: 40 } },
      { type: "warning_shown", videoId: VIDEO_ID, metadata: { kind: "skip" } },
    ],
    videoProgress: {
      videoId: VIDEO_ID,
      durationSeconds: 100,
      watchedRanges: [{ start: 0, end: 10 }],
      maxRate: 1,
    },
  }),
});
assert(skip.status === 200, `skip ingest failed: ${skip.status}`);
assert(skip.data.credited !== true, "video-only ingest should not add minutes");
assert(skip.data.activeSeconds === 0, "video-only ingest added session seconds");

const rate = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: MATCHING_URL,
    tabVisible: true,
    windowFocused: true,
    idle: false,
    videoEvents: [
      { type: "video_rate", videoId: VIDEO_ID, metadata: { playbackRate: 1.5 } },
    ],
    videoProgress: {
      videoId: VIDEO_ID,
      durationSeconds: 100,
      watchedRanges: [{ start: 0, end: 10 }],
      maxRate: 1.5,
    },
  }),
});
assert(rate.status === 200, `rate ingest failed: ${rate.status}`);

const db = getDb();
const beforeIgnore = await db.query.videoProgress.findFirst({
  where: and(eq(videoProgress.videoId, VIDEO_ID)),
});
assert(beforeIgnore, "video_progress row missing");
assert(
  (beforeIgnore.skipCount ?? 0) >= 1,
  `skipCount expected >= 1, got ${beforeIgnore.skipCount}`,
);
assert(
  (beforeIgnore.maxRate ?? 0) >= 1.5,
  `maxRate expected >= 1.5, got ${beforeIgnore.maxRate}`,
);
assert(
  (beforeIgnore.watchPercent ?? 0) >= 10,
  `watchPercent expected >= 10, got ${beforeIgnore.watchPercent}`,
);

const ignored = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: WRONG_COURSE_URL,
    tabVisible: true,
    windowFocused: true,
    idle: false,
    videoEvents: [
      { type: "video_skip", videoId: VIDEO_ID, metadata: { from: 1, to: 90 } },
    ],
  }),
});
assert(ignored.status === 200, "wrong-course video post failed");

const skipEvent = await db.query.events.findFirst({
  where: and(eq(events.classId, classId), eq(events.type, "video_skip")),
  orderBy: desc(events.createdAt),
});
const rateEvent = await db.query.events.findFirst({
  where: and(eq(events.classId, classId), eq(events.type, "video_rate")),
  orderBy: desc(events.createdAt),
});
const warningEvent = await db.query.events.findFirst({
  where: and(eq(events.classId, classId), eq(events.type, "warning_shown")),
  orderBy: desc(events.createdAt),
});
assert(
  (skipEvent?.metadata as { videoId?: string } | null)?.videoId === VIDEO_ID,
  "video_skip event missing",
);
assert(
  (rateEvent?.metadata as { videoId?: string } | null)?.videoId === VIDEO_ID,
  "video_rate event missing",
);
assert(
  (warningEvent?.metadata as { videoId?: string } | null)?.videoId === VIDEO_ID,
  "warning_shown event missing",
);

const afterIgnore = await db.query.videoProgress.findFirst({
  where: and(eq(videoProgress.videoId, VIDEO_ID)),
});
assert(
  afterIgnore?.skipCount === beforeIgnore.skipCount,
  "wrong-course skip must not bump assigned-course skipCount",
);

console.log("Phase 7 ingest gate passed");
console.log(`video_id=${VIDEO_ID}`);
console.log(`skip_count=${beforeIgnore.skipCount}`);
console.log(`max_rate=${beforeIgnore.maxRate}`);
console.log(`watch_percent=${beforeIgnore.watchPercent}`);
console.log("wrong-course skip did not replace assigned-course progress");
