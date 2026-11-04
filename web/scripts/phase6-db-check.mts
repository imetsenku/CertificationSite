/**
 * Confirm the Phase 6 gate actually landed in Neon. Does not print secrets.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { classes, enrollments, events, profiles, sessions } from "../db/schema.ts";

const envText = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", ".env.local"),
  "utf8",
);
for (const raw of envText.split(/\r?\n/)) {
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
  if (!process.env[key]) process.env[key] = val;
}

const JOIN_CODE = "A4T-294G";
const STUDENT_EMAIL_HINT = "phase6.student@example.com";

const db = getDb();

const klass = await db.query.classes.findFirst({
  where: eq(classes.joinCode, JOIN_CODE),
});
if (!klass) throw new Error("Phase 5 class A4T-294G missing");

const student = await db.query.profiles.findFirst({
  where: eq(profiles.role, "student"),
});
if (!student) throw new Error("No student profile in the database");

const enrollment = await db.query.enrollments.findFirst({
  where: eq(enrollments.studentId, student.id),
});
if (!enrollment) throw new Error("Student is not enrolled");

const openSessions = await db.query.sessions.findMany({
  where: eq(sessions.studentId, student.id),
});
const credited = openSessions.reduce((sum, row) => sum + row.activeSeconds, 0);
if (credited < 10) {
  throw new Error(`expected credited seconds >= 10, got ${credited}`);
}

const flags = await db.query.events.findMany({
  where: eq(events.studentId, student.id),
});
const types = [...new Set(flags.map((row) => row.type))].sort();
for (const needed of ["window_blur", "wrong_course", "off_site"]) {
  if (!types.includes(needed)) {
    throw new Error(`missing ${needed} event; have ${types.join(",") || "(none)"}`);
  }
}

console.log("db_class=A4T-294G");
console.log(`db_student_role=${student.role}`);
console.log(`db_student_name_set=${student.name.length > 0}`);
console.log(`db_hint_email=${STUDENT_EMAIL_HINT}`);
console.log(`db_active_seconds=${credited}`);
console.log(`db_event_types=${types.join(",")}`);
console.log("Phase 6 DB check passed");
