/**
 * Add course_assessments without drizzle-kit push --force.
 * Does not print secrets.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { getDb } from "../db";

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

const db = getDb();
await db.execute(sql`
  CREATE TABLE IF NOT EXISTS course_assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    netacad_course_id text NOT NULL,
    view_id text NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT course_assessments_course_view UNIQUE (netacad_course_id, view_id)
  )
`);
console.log("course_assessments ready");
