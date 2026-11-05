import {
  canCountWatch,
  isForwardSkip,
  isSpedUp,
  mergeWatchRanges,
  SKIP_SECONDS,
  VIDEO_TOAST,
  type WatchRange,
} from "../../web/lib/video-metrics";

export type PlayerMessage = {
  source: string;
  event: "play" | "pause" | "seeking" | "seeked" | "ratechange" | "ended" | "timeupdate";
  videoId: string;
  currentTime: number;
  duration: number | null;
  playbackRate: number;
  paused: boolean;
  seeking?: boolean;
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
  seekOrigin: number | null;
  duration: number | null;
  watched: WatchRange[];
  maxRate: number;
  lastRateFlag: number;
  skipLogged: boolean;
  armed: boolean;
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
    seekOrigin: null,
    duration,
    watched: [],
    maxRate: 1,
    lastRateFlag: 1,
    skipLogged: false,
    armed: false,
  };
  videos.set(videoId, created);
  return created;
}

function skipTo(message: PlayerMessage) {
  if (message.event === "ended") {
    return Math.max(message.currentTime, message.duration ?? message.currentTime);
  }
  return message.currentTime;
}

function flagSkip(
  state: VideoState,
  events: VideoSignal["events"],
  videoId: string,
  from: number,
  to: number,
): string | null {
  if (!isForwardSkip(from, to, state.watched)) return null;
  if (state.skipLogged) return VIDEO_TOAST.skip;
  state.skipLogged = true;
  events.push({
    type: "video_skip",
    videoId,
    metadata: { from, to },
  });
  events.push({
    type: "warning_shown",
    videoId,
    metadata: { kind: "skip" },
  });
  return VIDEO_TOAST.skip;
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

  if (!state.armed) {
    if (
      message.event === "play" ||
      (message.event === "timeupdate" && Math.abs(message.currentTime - state.lastTime) < SKIP_SECONDS)
    ) {
      state.armed = true;
    } else {
      if (message.event !== "seeking") state.lastTime = message.currentTime;
      return {
        toast: null,
        events,
        progress: {
          videoId: message.videoId,
          durationSeconds: state.duration,
          watchedRanges: state.watched,
          maxRate: state.maxRate,
        },
      };
    }
  }

  if (message.event === "seeking" && state.seekOrigin === null) {
    state.seekOrigin = state.lastTime;
  }

  const jump = message.currentTime - state.lastTime;
  const to = skipTo(message);
  const from = state.seekOrigin ?? state.lastTime;
  const jumpedAhead =
    message.event === "seeked" ||
    message.event === "ended" ||
    (message.event === "timeupdate" && jump >= SKIP_SECONDS);

  if (jumpedAhead) {
    toast = flagSkip(state, events, message.videoId, from, to);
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

  const inSeek = Boolean(message.seeking) || state.seekOrigin !== null;
  const largeJump = jump >= SKIP_SECONDS || jump <= -SKIP_SECONDS;
  if (
    Number.isFinite(message.currentTime) &&
    message.event !== "seeking" &&
    !(message.event === "timeupdate" && (inSeek || largeJump))
  ) {
    state.lastTime = message.currentTime;
  }
  if (largeJump && message.event !== "seeking") {
    state.lastTime = to;
  }

  if (message.event === "timeupdate" && !message.seeking && jump > 0.2 && jump < 2.5) {
    state.seekOrigin = null;
    state.skipLogged = false;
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
