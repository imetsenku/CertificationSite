import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VIDEO_TOAST } from "../../web/lib/video-metrics";
import {
  handlePlayerMessage,
  resetVideoTracker,
  type PlayerMessage,
} from "./video-tracker";

const ctx = { tabVisible: true, idle: false };

function msg(partial: Partial<PlayerMessage> & Pick<PlayerMessage, "event" | "currentTime">): PlayerMessage {
  return {
    source: "monitor-player",
    videoId: "lesson-video",
    duration: 240,
    playbackRate: 1,
    paused: false,
    seeking: false,
    ...partial,
  };
}

function playFrom(seconds: number) {
  handlePlayerMessage(msg({ event: "play", currentTime: seconds }), ctx);
  handlePlayerMessage(msg({ event: "timeupdate", currentTime: seconds + 0.5 }), ctx);
  handlePlayerMessage(msg({ event: "timeupdate", currentTime: seconds + 1 }), ctx);
}

describe("handlePlayerMessage skip detection", () => {
  it("flags a single 10s skip", () => {
    resetVideoTracker();
    playFrom(10);
    const signal = handlePlayerMessage(
      msg({ event: "seeked", currentTime: 20, seeking: false }),
      ctx,
    );
    assert.equal(signal?.toast, VIDEO_TOAST.skip);
    assert.ok(signal?.events.some((event) => event.type === "video_skip"));
  });

  it("flags skip-to-end when timeupdate jumps before seeked", () => {
    resetVideoTracker();
    playFrom(12);
    const jumped = handlePlayerMessage(
      msg({ event: "timeupdate", currentTime: 240, seeking: false }),
      ctx,
    );
    assert.equal(jumped?.toast, VIDEO_TOAST.skip);
    assert.ok(jumped?.events.some((event) => event.type === "video_skip"));
  });

  it("flags skip-to-end on ended after the playhead already moved", () => {
    resetVideoTracker();
    playFrom(12);
    handlePlayerMessage(msg({ event: "seeking", currentTime: 12, seeking: true }), ctx);
    handlePlayerMessage(msg({ event: "timeupdate", currentTime: 240, seeking: false }), ctx);
    const ended = handlePlayerMessage(
      msg({ event: "ended", currentTime: 240, seeking: false }),
      ctx,
    );
    assert.equal(ended?.toast, VIDEO_TOAST.skip);
  });

  it("flags dragging to the end as one skip, not many tiny scrubs", () => {
    resetVideoTracker();
    playFrom(10);
    handlePlayerMessage(msg({ event: "seeking", currentTime: 10, seeking: true }), ctx);
    let toastAt: number | null = null;
    let skipCount = 0;
    for (let time = 11; time <= 40; time += 1) {
      const signal = handlePlayerMessage(
        msg({ event: "seeked", currentTime: time, seeking: time < 40 }),
        ctx,
      );
      if (signal?.toast === VIDEO_TOAST.skip && toastAt === null) toastAt = time;
      skipCount += signal?.events.filter((event) => event.type === "video_skip").length ?? 0;
    }
    assert.ok(toastAt !== null && toastAt <= 16);
    assert.equal(skipCount, 1);
  });

  it("does not flag normal playback", () => {
    resetVideoTracker();
    playFrom(10);
    const signal = handlePlayerMessage(
      msg({ event: "timeupdate", currentTime: 11.2 }),
      ctx,
    );
    assert.equal(signal?.toast, null);
    assert.equal(signal?.events.length, 0);
  });

  it("does not flag a resume seek before the student has played", () => {
    resetVideoTracker();
    const signal = handlePlayerMessage(
      msg({ event: "seeked", currentTime: 120, seeking: false }),
      ctx,
    );
    assert.equal(signal?.toast, null);
    assert.equal(signal?.events.length, 0);
  });
});
