import {
  canCountWatch,
  isForwardSkip,
  isSpedUp,
  mergeWatchRanges,
  VIDEO_TOAST,
  type WatchRange,
} from "../../web/lib/video-metrics";

export type PlayerMessage = {
  source: string;
  event: "play" | "pause" | "seeked" | "ratechange" | "ended" | "timeupdate";
  videoId: string;
  currentTime: number;
  duration: number | null;
  playbackRate: number;
  paused: boolean;
};

export type VideoSignal = {
  toast: string | null;
  events: Array<{
    type: "video_skip" | "video_rate" | "warning_shown";
    videoId: string;
    metadata: Record<string, unknown>;
  }>;
  progress: {
    videoId: string;
    durationSeconds: number | null;
    watchedRanges: WatchRange[];
    maxRate: number;
  };
};

type VideoState = {
  lastTime: number;
  duration: number | null;
  watched: WatchRange[];
  maxRate: number;
  lastRateFlag: number;
};

const videos = new Map<string, VideoState>();

function stateFor(videoId: string, duration: number | null): VideoState {
  const existing = videos.get(videoId);
  if (existing) {
    if (duration && !existing.duration) existing.duration = duration;
    return existing;
  }
  const created: VideoState = {
    lastTime: 0,
    duration,
    watched: [],
    maxRate: 1,
    lastRateFlag: 1,
  };
  videos.set(videoId, created);
  return created;
}

export function handlePlayerMessage(
  message: PlayerMessage,
  context: { tabVisible: boolean; idle: boolean },
): VideoSignal | null {
  if (message.source !== "monitor-player") return null;
  if (!message.videoId || !Number.isFinite(message.currentTime)) return null;

  const state = stateFor(message.videoId, message.duration);
  const events: VideoSignal["events"] = [];
  let toast: string | null = null;

  if (message.playbackRate > state.maxRate) state.maxRate = message.playbackRate;

  if (message.event === "seeked" && isForwardSkip(state.lastTime, message.currentTime, state.watched)) {
    events.push({
      type: "video_skip",
      videoId: message.videoId,
      metadata: {
        from: state.lastTime,
        to: message.currentTime,
      },
    });
    events.push({
      type: "warning_shown",
      videoId: message.videoId,
      metadata: { kind: "skip" },
    });
    toast = VIDEO_TOAST.skip;
  }

  if (message.event === "ratechange" && isSpedUp(message.playbackRate)) {
    if (message.playbackRate > state.lastRateFlag + 0.04) {
      events.push({
        type: "video_rate",
        videoId: message.videoId,
        metadata: { playbackRate: message.playbackRate },
      });
      events.push({
        type: "warning_shown",
        videoId: message.videoId,
        metadata: { kind: "rate", playbackRate: message.playbackRate },
      });
      toast = VIDEO_TOAST.rate;
      state.lastRateFlag = message.playbackRate;
    }
  }

  if (message.event === "timeupdate" || message.event === "pause" || message.event === "ended") {
    const count = canCountWatch({
      tabVisible: context.tabVisible,
      idle: context.idle,
      playbackRate: message.playbackRate,
      paused: message.event === "timeupdate" ? message.paused : false,
    });
    const delta = message.currentTime - state.lastTime;
    if (count && delta > 0.2 && delta < 2.5) {
      state.watched = mergeWatchRanges([
        ...state.watched,
        { start: state.lastTime, end: message.currentTime },
      ]);
    }
  }

  if (Number.isFinite(message.currentTime)) {
    state.lastTime = message.currentTime;
  }

  return {
    toast,
    events,
    progress: {
      videoId: message.videoId,
      durationSeconds: state.duration,
      watchedRanges: state.watched,
      maxRate: state.maxRate,
    },
  };
}

export function resetVideoTracker() {
  videos.clear();
}
