export type WatchRange = { start: number; end: number };

export const SKIP_SECONDS = 5;
/** Treat as 1x for watch %; also the integrity "honest speed" band. */
export const SPEED_HONEST = 1.05;

export function mergeWatchRanges(ranges: WatchRange[]): WatchRange[] {
  const cleaned = ranges
    .map((range) => ({
      start: Math.max(0, Math.min(range.start, range.end)),
      end: Math.max(range.start, range.end),
    }))
    .filter((range) => range.end - range.start >= 0.2)
    .sort((a, b) => a.start - b.start);

  const merged: WatchRange[] = [];
  for (const range of cleaned) {
    const last = merged[merged.length - 1];
    if (!last || range.start > last.end + 0.35) {
      merged.push({ ...range });
    } else {
      last.end = Math.max(last.end, range.end);
    }
  }
  return merged;
}

export function watchedSeconds(ranges: WatchRange[]) {
  return mergeWatchRanges(ranges).reduce((sum, range) => sum + (range.end - range.start), 0);
}

export function watchPercent(ranges: WatchRange[], durationSeconds: number | null) {
  if (!durationSeconds || durationSeconds <= 0) return 0;
  const pct = (watchedSeconds(ranges) / durationSeconds) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

export function rangeMostlyWatched(
  ranges: WatchRange[],
  from: number,
  to: number,
) {
  const start = Math.min(from, to);
  const end = Math.max(from, to);
  const span = end - start;
  if (span <= 0) return true;
  let covered = 0;
  for (const range of mergeWatchRanges(ranges)) {
    const lo = Math.max(start, range.start);
    const hi = Math.min(end, range.end);
    if (hi > lo) covered += hi - lo;
  }
  return covered / span >= 0.5;
}

/** Jump forward more than ~5s over a span the student had not already watched. */
export function isForwardSkip(
  previousTime: number,
  nextTime: number,
  watched: WatchRange[],
) {
  const jump = nextTime - previousTime;
  if (jump <= SKIP_SECONDS) return false;
  return !rangeMostlyWatched(watched, previousTime, nextTime);
}

export function isSpedUp(playbackRate: number) {
  return Number.isFinite(playbackRate) && playbackRate > SPEED_HONEST;
}

export function canCountWatch(input: {
  tabVisible: boolean;
  idle: boolean;
  playbackRate: number;
  paused: boolean;
}) {
  if (!input.tabVisible || input.idle || input.paused) return false;
  if (!Number.isFinite(input.playbackRate)) return false;
  return Math.abs(input.playbackRate - 1) <= SPEED_HONEST - 1;
}

export const VIDEO_TOAST = {
  skip: "Skipped ahead — this was logged for your instructor.",
  rate: "Playback faster than 1x — this was logged for your instructor.",
} as const;
