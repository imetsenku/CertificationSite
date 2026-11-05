/**
 * After Encio skips / speeds on a real NetAcad lesson, confirm those rows
 * landed in Neon. Ignores the synthetic phase7-gate-video. No secrets.
 */
import { inArray } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getDb } from "../db";
import { events, videoProgress } from "../db/schema";

const GATE_VIDEO = "phase7-gate-video";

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

function videoIdOf(metadata: Record<string, unknown> | null | undefined) {
  return typeof metadata?.videoId === "string" ? metadata.videoId : "";
}

const db = getDb();
const flags = await db.query.events.findMany({
  where: inArray(events.type, ["video_skip", "video_rate", "warning_shown"]),
});
const liveFlags = flags.filter((row) => videoIdOf(row.metadata) !== GATE_VIDEO);
const types = [...new Set(liveFlags.map((row) => row.type))].sort();
const liveProgress = (await db.query.videoProgress.findMany()).filter(
  (row) => row.videoId !== GATE_VIDEO,
);

if (!types.includes("video_skip")) {
  throw new Error("no live video_skip yet — skip ahead on a NetAcad lesson with Monitor 0.7.0 loaded");
}
if (!types.includes("video_rate")) {
  throw new Error("no live video_rate yet — set playback faster than 1x on that lesson");
}
if (!types.includes("warning_shown")) {
  throw new Error("no live warning_shown yet");
}
if (liveProgress.length === 0) {
  throw new Error("no live video_progress row yet");
}

const sample = liveProgress[0];
console.log("Phase 7 live player check passed");
console.log(`live_video_events=${types.join(",")}`);
console.log(`live_progress_rows=${liveProgress.length}`);
console.log(`sample_skip_count=${sample?.skipCount}`);
console.log(`sample_max_rate=${sample?.maxRate}`);
console.log(`sample_watch_percent=${sample?.watchPercent}`);
