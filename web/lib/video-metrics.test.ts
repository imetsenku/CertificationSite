import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canCountWatch,
  isForwardSkip,
  isSpedUp,
  mergeWatchRanges,
  watchPercent,
} from "./video-metrics";

describe("mergeWatchRanges", () => {
  it("merges overlapping and nearby ranges", () => {
    const merged = mergeWatchRanges([
      { start: 0, end: 10 },
      { start: 9, end: 15 },
      { start: 20, end: 25 },
    ]);
    assert.deepEqual(merged, [
      { start: 0, end: 15 },
      { start: 20, end: 25 },
    ]);
  });
});

describe("watchPercent", () => {
  it("is the union of ranges over duration, not double-counted", () => {
    assert.equal(
      watchPercent(
        [
          { start: 0, end: 50 },
          { start: 40, end: 60 },
        ],
        100,
      ),
      60,
    );
  });
});

describe("isForwardSkip", () => {
  it("flags a jump forward of more than 5s over unwatched time", () => {
    assert.equal(isForwardSkip(10, 40, [{ start: 0, end: 10 }]), true);
  });

  it("does not flag a small scrub", () => {
    assert.equal(isForwardSkip(10, 14, []), false);
  });

  it("flags an exact 5s jump, which NetAcad skip buttons often use", () => {
    assert.equal(isForwardSkip(10, 15, []), true);
  });

  it("does not flag seeking over a span already watched", () => {
    assert.equal(
      isForwardSkip(10, 40, [{ start: 8, end: 42 }]),
      false,
    );
  });

  it("does not flag rewind", () => {
    assert.equal(isForwardSkip(40, 10, []), false);
  });

  it("flags skipping to the end of the video", () => {
    assert.equal(isForwardSkip(12, 240, []), true);
  });
});

describe("isSpedUp / canCountWatch", () => {
  it("treats above 1.05x as sped up", () => {
    assert.equal(isSpedUp(1), false);
    assert.equal(isSpedUp(1.25), true);
  });

  it("counts watch % only while visible, not idle, ~1x, playing", () => {
    assert.equal(
      canCountWatch({
        tabVisible: true,
        idle: false,
        playbackRate: 1,
        paused: false,
      }),
      true,
    );
    assert.equal(
      canCountWatch({
        tabVisible: true,
        idle: false,
        playbackRate: 1.5,
        paused: false,
      }),
      false,
    );
    assert.equal(
      canCountWatch({
        tabVisible: false,
        idle: false,
        playbackRate: 1,
        paused: false,
      }),
      false,
    );
  });
});
