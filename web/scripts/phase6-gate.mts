/**
 * Phase 6 ingest gate. Uses Clerk + the local API. Does not print secrets.
 *
 * Run from web/: npx tsx scripts/phase6-gate.mts
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COURSE_ID = "abb5810f-a745-4fbd-a1c1-414f3335cadd";
const JOIN_CODE = "A4T-294G";
const MATCHING_URL = `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=81e23b77-ff5a-574a-891e-56bcfdfc1498`;
const WRONG_COURSE_URL = `https://www.netacad.com/launch?id=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee&tab=curriculum`;
const STUDENT_EMAIL = "phase6.student@example.com";

function parseEnv(text: string) {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const cut = line.replace(/^export\s+/, "");
    const eq = cut.indexOf("=");
    if (eq === -1) continue;
    const key = cut.slice(0, eq);
    let val = cut.slice(eq + 1);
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
  if (!response.ok) {
    const message =
      typeof data.errors === "object"
        ? JSON.stringify(data.errors)
        : `Clerk ${response.status}`;
    throw new Error(message);
  }
  return data;
}

async function ensureStudentUser() {
  const existing = (await clerkFetch(
    `/users?email_address=${encodeURIComponent(STUDENT_EMAIL)}`,
  )) as { data?: Array<{ id: string }> } | Array<{ id: string }>;
  const users = Array.isArray(existing) ? existing : (existing.data ?? []);
  if (users[0]?.id) {
    return users[0].id;
  }
  const password = `St${crypto.randomUUID().replaceAll("-", "").slice(0, 14)}!`;
  const created = (await clerkFetch("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [STUDENT_EMAIL],
      password,
      skip_password_checks: true,
    }),
  })) as { id: string };
  return created.id;
}

async function sessionJwt(userId: string) {
  const session = (await clerkFetch("/sessions", {
    method: "POST",
    body: JSON.stringify({ user_id: userId }),
  })) as { id: string };
  const token = (await clerkFetch(`/sessions/${session.id}/tokens`, {
    method: "POST",
    body: JSON.stringify({}),
  })) as { jwt: string };
  if (!token.jwt) throw new Error("Clerk did not return a session jwt");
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

const userId = await ensureStudentUser();
const jwt = await sessionJwt(userId);

const joined = await api("/api/join", jwt, {
  method: "POST",
  body: JSON.stringify({ joinCode: JOIN_CODE }),
});
assert(
  joined.status === 200,
  `join failed: ${joined.status} ${JSON.stringify(joined.data)}`,
);
assert(joined.data.netacadCourseId === COURSE_ID, "join did not return the Phase 5 course id");
const classId = joined.data.classId as string;

const credit = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: MATCHING_URL,
    tabVisible: true,
    windowFocused: true,
    idle: false,
    intervalSeconds: 10,
  }),
});
assert(credit.status === 200, `credited heartbeat failed: ${credit.status}`);
assert(credit.data.credited === true, "matching focused heartbeat was not credited");
const afterCredit = credit.data.activeSeconds as number;
assert(afterCredit >= 10, "active_seconds did not increase");

const unfocused = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: MATCHING_URL,
    tabVisible: true,
    windowFocused: false,
    idle: false,
    intervalSeconds: 10,
  }),
});
assert(unfocused.data.credited === false, "unfocused heartbeat was credited");
assert(unfocused.data.activeSeconds === 0, "unfocused heartbeat wrote active_seconds");

const wrong = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: WRONG_COURSE_URL,
    tabVisible: true,
    windowFocused: true,
    idle: false,
    intervalSeconds: 10,
  }),
});
assert(wrong.data.credited === false, "wrong-course heartbeat was credited");
assert(wrong.data.pauseReason === "wrong_course", "expected wrong_course");

const offSite = await api("/api/events", jwt, {
  method: "POST",
  body: JSON.stringify({
    classId,
    url: "https://example.com/",
    tabVisible: true,
    windowFocused: true,
    idle: false,
    intervalSeconds: 10,
  }),
});
assert(offSite.data.credited === false, "off-site heartbeat was credited");
assert(offSite.data.pauseReason === "off_site", "expected off_site");

console.log("Phase 6 ingest gate passed");
console.log(`student=${STUDENT_EMAIL}`);
console.log(`join=${JOIN_CODE}`);
console.log(`credited_active_seconds=${afterCredit}`);
console.log("unfocused/wrong-course/off-site did not add seconds");
