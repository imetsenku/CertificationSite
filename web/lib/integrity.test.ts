import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEstimatedHours, timeTowardEstimateBonus } from "./estimated-hours";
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

describe("timeTowardEstimateBonus", () => {
  it("is 0 without estimated hours", () => {
    assert.equal(timeTowardEstimateBonus({ activeSeconds: 3600, estimatedHours: null }), 0);
  });

  it("adds 10 at each 20% of the estimate, capped at 50", () => {
    const hour = 3600;
    assert.equal(timeTowardEstimateBonus({ activeSeconds: hour * 13, estimatedHours: 70 }), 0);
    assert.equal(timeTowardEstimateBonus({ activeSeconds: hour * 14, estimatedHours: 70 }), 10);
    assert.equal(timeTowardEstimateBonus({ activeSeconds: hour * 28, estimatedHours: 70 }), 20);
    assert.equal(timeTowardEstimateBonus({ activeSeconds: hour * 70, estimatedHours: 70 }), 50);
    assert.equal(timeTowardEstimateBonus({ activeSeconds: hour * 200, estimatedHours: 70 }), 50);
  });
});

describe("parseEstimatedHours", () => {
  it("accepts whole hours in range", () => {
    assert.deepEqual(parseEstimatedHours("70"), { ok: true, hours: 70 });
  });

  it("rejects blanks and fractions", () => {
    assert.equal(parseEstimatedHours("").ok, false);
    assert.equal(parseEstimatedHours("12.5").ok, false);
    assert.equal(parseEstimatedHours("0").ok, false);
    assert.equal(parseEstimatedHours("401").ok, false);
  });
});

describe("computeIntegrity", () => {
  it("stays blank until the student starts a video", () => {
    const result = computeIntegrity({
      videos: [],
      wrongCourseCount: 3,
      activeSeconds: 20_000,
      estimatedHours: 70,
    });
    assert.equal(result.score, null);
    assert.equal(result.band, null);
    assert.equal(result.timeBonus, 0);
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

  it("averages skip and speed per video instead of a lifetime total", () => {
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
    assert.equal(result.skipCleanliness, 88);
    assert.equal(result.speedHonesty, 85);
    assert.equal(result.score, 81);
    assert.equal(result.band, "solid");
  });

  it("lets a later clean video pull the score up", () => {
    const result = computeIntegrity({
      videos: [
        {
          watchPercent: 71,
          skipCount: 2,
          maxRate: 1,
          updatedAt: new Date("2026-11-01T00:00:00Z"),
        },
        {
          watchPercent: 94,
          skipCount: 0,
          maxRate: 1,
          updatedAt: new Date("2026-11-06T00:00:00Z"),
        },
      ],
      wrongCourseCount: 0,
    });
    assert.ok((result.score ?? 0) > 78);
    assert.equal(result.band, "solid");
  });

  it("weights the newest video more than an older dirty one", () => {
    const dirtyThenClean = computeIntegrity({
      videos: [
        {
          watchPercent: 10,
          skipCount: 4,
          maxRate: 1.75,
          updatedAt: new Date("2026-11-01T00:00:00Z"),
        },
        {
          watchPercent: 94,
          skipCount: 0,
          maxRate: 1,
          updatedAt: new Date("2026-11-06T00:00:00Z"),
        },
      ],
      wrongCourseCount: 0,
    });
    const cleanThenDirty = computeIntegrity({
      videos: [
        {
          watchPercent: 94,
          skipCount: 0,
          maxRate: 1,
          updatedAt: new Date("2026-11-01T00:00:00Z"),
        },
        {
          watchPercent: 10,
          skipCount: 4,
          maxRate: 1.75,
          updatedAt: new Date("2026-11-06T00:00:00Z"),
        },
      ],
      wrongCourseCount: 0,
    });
    assert.ok((dirtyThenClean.score ?? 0) > (cleanThenDirty.score ?? 0));
  });

  it("ignores wrong-course events older than 14 days", () => {
    const now = new Date("2026-11-06T00:00:00Z");
    const result = computeIntegrity({
      videos: [{ watchPercent: 94, skipCount: 0, maxRate: 1 }],
      wrongCourseAt: [
        new Date("2026-10-01T00:00:00Z"),
        new Date("2026-11-05T00:00:00Z"),
      ],
      now,
    });
    assert.equal(result.wrongCourseCount, 1);
    assert.equal(result.wrongCoursePenalty, 8);
    assert.equal(result.score, 89);
  });

  it("subtracts 8 per recent wrong course, capped at 20, and clamps to 0", () => {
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

  it("adds 10 integrity at 20% of estimated hours", () => {
    const base = computeIntegrity({
      videos: [{ watchPercent: 71, skipCount: 2, maxRate: 1 }],
      wrongCourseCount: 0,
      activeSeconds: 0,
      estimatedHours: 70,
    });
    const boosted = computeIntegrity({
      videos: [{ watchPercent: 71, skipCount: 2, maxRate: 1 }],
      wrongCourseCount: 0,
      activeSeconds: 14 * 3600,
      estimatedHours: 70,
    });
    assert.equal(base.score, 78);
    assert.equal(boosted.timeBonus, 10);
    assert.equal(boosted.score, 88);
  });
});
