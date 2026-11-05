import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeIntegrity, speedHonesty } from "./integrity";

describe("speedHonesty", () => {
  it("steps down as the max playback rate rises", () => {
    assert.equal(speedHonesty(1), 100);
    assert.equal(speedHonesty(1.05), 100);
    assert.equal(speedHonesty(1.06), 70);
    assert.equal(speedHonesty(1.25), 70);
    assert.equal(speedHonesty(1.26), 40);
    assert.equal(speedHonesty(1.5), 40);
    assert.equal(speedHonesty(1.51), 10);
  });
});

describe("computeIntegrity", () => {
  it("stays blank until the student starts a video", () => {
    const result = computeIntegrity({ videos: [], wrongCourseCount: 3 });
    assert.equal(result.score, null);
    assert.equal(result.band, null);
  });

  it("scores a clean watch at 97", () => {
    const result = computeIntegrity({
      videos: [{ watchPercent: 94, skipCount: 0, maxRate: 1 }],
      wrongCourseCount: 0,
    });
    assert.equal(result.score, 97);
    assert.equal(result.band, "solid");
  });

  it("drops into Watch after two skips", () => {
    const result = computeIntegrity({
      videos: [{ watchPercent: 71, skipCount: 2, maxRate: 1 }],
      wrongCourseCount: 0,
    });
    assert.equal(result.score, 78);
    assert.equal(result.band, "watch");
    assert.equal(result.skipCleanliness, 76);
  });

  it("averages videos, sums skips, and uses the fastest rate", () => {
    const result = computeIntegrity({
      videos: [
        { watchPercent: 100, skipCount: 1, maxRate: 1 },
        { watchPercent: 50, skipCount: 1, maxRate: 1.2 },
      ],
      wrongCourseCount: 0,
    });
    assert.equal(result.watchAverage, 75);
    assert.equal(result.skipCount, 2);
    assert.equal(result.maxRate, 1.2);
    assert.equal(result.speedHonesty, 70);
    assert.equal(result.score, 74);
    assert.equal(result.band, "watch");
  });

  it("subtracts 8 per wrong course, capped at 20, and clamps to 0", () => {
    const penalized = computeIntegrity({
      videos: [{ watchPercent: 59, skipCount: 5, maxRate: 1.75 }],
      wrongCourseCount: 1,
    });
    assert.equal(penalized.wrongCoursePenalty, 8);
    assert.equal(penalized.score, 36);
    assert.equal(penalized.band, "risk");

    const floored = computeIntegrity({
      videos: [{ watchPercent: 0, skipCount: 20, maxRate: 2 }],
      wrongCourseCount: 5,
    });
    assert.equal(floored.wrongCoursePenalty, 20);
    assert.equal(floored.score, 0);
    assert.equal(floored.band, "risk");
  });
});
