export type IntegrityBand = "solid" | "watch" | "risk";

export type IntegrityVideo = {
  watchPercent: number;
  skipCount: number;
  maxRate: number;
};

export type IntegrityResult = {
  score: number | null;
  band: IntegrityBand | null;
  bandLabel: string;
  watchAverage: number | null;
  skipCleanliness: number | null;
  skipCount: number;
  speedHonesty: number | null;
  maxRate: number | null;
  wrongCourseCount: number;
  wrongCoursePenalty: number;
  title: string;
};

const EMPTY: IntegrityResult = {
  score: null,
  band: null,
  bandLabel: "—",
  watchAverage: null,
  skipCleanliness: null,
  skipCount: 0,
  speedHonesty: null,
  maxRate: null,
  wrongCourseCount: 0,
  wrongCoursePenalty: 0,
  title: "No video started yet",
};

/** 100 at or under 1.05×, then 70, 40, and 10 as the max rate climbs. */
export function speedHonesty(maxRate: number) {
  if (maxRate <= 1.05) return 100;
  if (maxRate <= 1.25) return 70;
  if (maxRate <= 1.5) return 40;
  return 10;
}

export function integrityBand(score: number): IntegrityBand {
  if (score >= 80) return "solid";
  if (score >= 50) return "watch";
  return "risk";
}

export function integrityBandLabel(band: IntegrityBand | null) {
  if (band === "solid") return "Solid";
  if (band === "watch") return "Watch";
  if (band === "risk") return "At risk";
  return "—";
}

function rateLabel(rate: number) {
  const rounded = Math.round(rate * 100) / 100;
  const text = Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded);
  return `${text}×`;
}

/**
 * 0–100 score of how the student used videos on the assigned course.
 * Idle, focus, and last seen do not change it. No score until a video starts.
 */
export function computeIntegrity(input: {
  videos: IntegrityVideo[];
  wrongCourseCount: number;
}): IntegrityResult {
  if (input.videos.length === 0) {
    return { ...EMPTY, wrongCourseCount: input.wrongCourseCount };
  }

  const watchAverage =
    input.videos.reduce((sum, video) => sum + video.watchPercent, 0) / input.videos.length;
  const skipCount = input.videos.reduce((sum, video) => sum + video.skipCount, 0);
  const skipCleanliness = Math.max(0, 100 - 12 * skipCount);
  const maxRate = input.videos.reduce((max, video) => Math.max(max, video.maxRate), 1);
  const speed = speedHonesty(maxRate);
  const wrongCoursePenalty = Math.min(20, 8 * Math.max(0, input.wrongCourseCount));
  const raw = 0.5 * watchAverage + 0.3 * skipCleanliness + 0.2 * speed - wrongCoursePenalty;
  const score = Math.min(100, Math.max(0, Math.round(raw)));
  const band = integrityBand(score);
  const titleParts = [
    `Watch ${Math.round(watchAverage)}`,
    `${skipCount} skips`,
    rateLabel(maxRate),
  ];
  if (wrongCoursePenalty > 0) {
    titleParts.push(`wrong course −${wrongCoursePenalty}`);
  }

  return {
    score,
    band,
    bandLabel: integrityBandLabel(band),
    watchAverage,
    skipCleanliness,
    skipCount,
    speedHonesty: speed,
    maxRate,
    wrongCourseCount: input.wrongCourseCount,
    wrongCoursePenalty,
    title: titleParts.join(" · "),
  };
}
