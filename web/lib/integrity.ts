import { timeTowardEstimateBonus } from "./estimated-hours";

export type IntegrityBand = "solid" | "watch" | "risk";

export type IntegrityVideo = {
  watchPercent: number;
  skipCount: number;
  maxRate: number;
  updatedAt?: Date;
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
  timeBonus: number;
  estimatedHours: number | null;
  activeSeconds: number;
  title: string;
};

export const WRONG_COURSE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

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
  timeBonus: 0,
  estimatedHours: null,
  activeSeconds: 0,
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

function skipCleanlinessFor(skipCount: number) {
  return Math.max(0, 100 - 12 * skipCount);
}

function weightedAverage(values: number[], weights: number[]) {
  let valueSum = 0;
  let weightSum = 0;
  for (let i = 0; i < values.length; i += 1) {
    const weight = weights[i] ?? 1;
    valueSum += (values[i] ?? 0) * weight;
    weightSum += weight;
  }
  return weightSum === 0 ? 0 : valueSum / weightSum;
}

function recencyWeights(videos: IntegrityVideo[]) {
  const dated = videos.every((video) => video.updatedAt instanceof Date);
  if (!dated) return videos.map(() => 1);
  const order = videos
    .map((video, index) => ({ index, at: video.updatedAt!.getTime() }))
    .sort((a, b) => a.at - b.at || a.index - b.index);
  const weights = Array.from({ length: videos.length }, () => 1);
  order.forEach((item, rank) => {
    weights[item.index] = rank + 1;
  });
  return weights;
}

export function recentWrongCourseCount(at: Date[], now: Date) {
  const cutoff = now.getTime() - WRONG_COURSE_WINDOW_MS;
  return at.filter((when) => when.getTime() >= cutoff).length;
}

/**
 * 0–100 score of how the student used videos, plus credited time toward estimated hours.
 * No score until a video starts.
 */
export function computeIntegrity(input: {
  videos: IntegrityVideo[];
  wrongCourseAt?: Date[];
  wrongCourseCount?: number;
  now?: Date;
  activeSeconds?: number;
  estimatedHours?: number | null;
}): IntegrityResult {
  const estimatedHours = input.estimatedHours ?? null;
  const activeSeconds = Math.max(0, input.activeSeconds ?? 0);
  const timeBonus = timeTowardEstimateBonus({ activeSeconds, estimatedHours });
  const wrongCourseCount =
    input.wrongCourseAt && input.now
      ? recentWrongCourseCount(input.wrongCourseAt, input.now)
      : Math.max(0, input.wrongCourseCount ?? 0);
  const wrongCoursePenalty = Math.min(20, 8 * wrongCourseCount);

  if (input.videos.length === 0) {
    return {
      ...EMPTY,
      wrongCourseCount,
      wrongCoursePenalty,
      timeBonus: 0,
      estimatedHours,
      activeSeconds,
    };
  }

  const weights = recencyWeights(input.videos);
  const watchAverage = weightedAverage(
    input.videos.map((video) => video.watchPercent),
    weights,
  );
  const skipCleanliness = weightedAverage(
    input.videos.map((video) => skipCleanlinessFor(video.skipCount)),
    weights,
  );
  const speed = weightedAverage(
    input.videos.map((video) => speedHonesty(video.maxRate)),
    weights,
  );
  const skipCount = input.videos.reduce((sum, video) => sum + video.skipCount, 0);
  const maxRate = input.videos.reduce((max, video) => Math.max(max, video.maxRate), 1);
  const raw = 0.5 * watchAverage + 0.3 * skipCleanliness + 0.2 * speed - wrongCoursePenalty + timeBonus;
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
  if (timeBonus > 0) {
    titleParts.push(`time +${timeBonus}`);
  }

  return {
    score,
    band,
    bandLabel: integrityBandLabel(band),
    watchAverage,
    skipCleanliness: Math.round(skipCleanliness),
    skipCount,
    speedHonesty: Math.round(speed),
    maxRate,
    wrongCourseCount,
    wrongCoursePenalty,
    timeBonus,
    estimatedHours,
    activeSeconds,
    title: titleParts.join(" · "),
  };
}
