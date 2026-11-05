import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleClassDashboard, describeEvent } from "./dashboard";
import { formatActive, formatLastSeen, resolvePresence } from "./presence";

const now = new Date("2026-11-05T07:00:00.000Z");

describe("resolvePresence", () => {
  it("keeps a fresh tracking heartbeat online", () => {
    const presence = resolvePresence({
      lastSeenAt: new Date(now.getTime() - 10_000),
      lastStatus: "tracking",
      fallbackSeenAt: null,
      now,
    });
    assert.equal(presence.label, "Tracking");
    assert.equal(presence.kind, "tracking");
  });

  it("shows idle while the extension is still reporting", () => {
    const presence = resolvePresence({
      lastSeenAt: new Date(now.getTime() - 5_000),
      lastStatus: "idle",
      fallbackSeenAt: null,
      now,
    });
    assert.equal(presence.kind, "idle");
  });

  it("falls offline when the last heartbeat is stale", () => {
    const seen = new Date(now.getTime() - 10 * 60_000);
    const presence = resolvePresence({
      lastSeenAt: seen,
      lastStatus: "tracking",
      fallbackSeenAt: null,
      now,
    });
    assert.equal(presence.kind, "offline");
    assert.equal(presence.seenAt, seen);
    assert.equal(formatLastSeen(seen, now), "10m");
  });

  it("uses older activity as last seen when no heartbeat column exists yet", () => {
    const fallback = new Date(now.getTime() - 2 * 3_600_000);
    const presence = resolvePresence({
      lastSeenAt: null,
      lastStatus: null,
      fallbackSeenAt: fallback,
      now,
    });
    assert.equal(presence.kind, "offline");
    assert.equal(formatLastSeen(presence.seenAt, now), "2h");
  });
});

describe("describeEvent", () => {
  it("describes a skip with the jump", () => {
    const described = describeEvent("video_skip", { from: 12.2, to: 40, videoId: "clip-1" });
    assert.equal(described.title, "Video skip logged");
    assert.match(described.detail, /12s to 40s/);
    assert.match(described.detail, /clip-1/);
  });

  it("hides blob player addresses", () => {
    const described = describeEvent("video_skip", {
      from: 1,
      to: 15,
      videoId: "blob:http://www.netacad.com/5da2",
    });
    assert.equal(described.detail.includes("blob:"), false);
  });

  it("describes a quiz leave without naming the other site", () => {
    const described = describeEvent("assessment_leave", {
      kind: "quiz",
      reason: "tab_hidden",
      title: "1.6.2 Module Quiz - Communications in a Connected World",
      viewId: "6daa396d-2f25-5f4e-a809-8a6bc53f3c3b",
    });
    assert.equal(described.title, "Left quiz");
    assert.match(described.detail, /Tab hidden/);
    assert.match(described.detail, /Module Quiz/);
    assert.equal(/google|openai|chatgpt/i.test(described.detail), false);
  });
});

describe("assembleClassDashboard", () => {
  it("shows the student, a skip flag, a lower integrity score, and a timeline row", () => {
    const dashboard = assembleClassDashboard({
      classId: "class-1",
      name: "ITN 101",
      joinCode: "A4T-294G",
      netacadCourseId: "abb5810f-a745-4fbd-a1c1-414f3335cadd",
      now,
      enrollments: [
        {
          studentId: "student-1",
          name: "Iron Fist",
          lastSeenAt: null,
          lastStatus: null,
          lastViewId: null,
        },
      ],
      sessions: [
        {
          id: "session-1",
          studentId: "student-1",
          startedAt: new Date("2026-11-05T06:00:00.000Z"),
          activeSeconds: 20,
        },
      ],
      events: [
        {
          id: "event-skip",
          studentId: "student-1",
          type: "video_skip",
          metadata: { from: 5, to: 20, videoId: "welcome" },
          createdAt: new Date("2026-11-05T06:30:00.000Z"),
        },
        {
          id: "event-rate",
          studentId: "student-1",
          type: "video_rate",
          metadata: { playbackRate: 1.5, videoId: "welcome" },
          createdAt: new Date("2026-11-05T06:31:00.000Z"),
        },
        {
          id: "event-wrong",
          studentId: "student-1",
          type: "wrong_course",
          metadata: { viewId: "81e23b77-ff5a-574a-891e-56bcfdfc1498" },
          createdAt: new Date("2026-11-05T06:10:00.000Z"),
        },
      ],
      videos: [
        {
          studentId: "student-1",
          videoId: "welcome",
          durationSeconds: 120,
          watchPercent: 10,
          skipCount: 1,
          maxRate: 1.5,
          updatedAt: new Date("2026-11-05T06:31:00.000Z"),
        },
      ],
    });

    assert.equal(dashboard.rows.length, 1);
    const row = dashboard.rows[0];
    assert.equal(row?.name, "Iron Fist");
    assert.equal(row?.skipCount, 1);
    assert.equal(row?.speedUpCount, 1);
    assert.ok((row?.integrity.score ?? 100) < 80);
    assert.equal(row?.integrity.band, "risk");
    assert.equal(row?.todaySeconds, 20);
    assert.equal(formatActive(row?.totalSeconds ?? 0), "20s");
    assert.equal(row?.totalSeconds, 20);
    assert.equal(row?.lesson, "81e23b77…1498");
    assert.equal(row?.lowestWatch, 10);
    assert.equal(dashboard.atRisk, 1);
    assert.equal(dashboard.skipsToday, 1);
    assert.equal(dashboard.assessmentLeavesToday, 0);
    assert.equal(row?.assessmentLeaveCount, 0);
    assert.equal(dashboard.averageIntegrity, row?.integrity.score);

    const detail = dashboard.students["student-1"];
    assert.ok(detail);
    assert.equal(detail?.timeline[0]?.title, "Playback sped up");
    assert.ok(detail?.timeline.some((entry) => entry.title === "Video skip logged"));
    assert.equal(detail?.videos[0]?.watchPercent, 10);
    assert.equal(detail?.videos[0]?.flagged, true);
  });

  it("counts only today's session toward today, and yesterday toward the total", () => {
    const dashboard = assembleClassDashboard({
      classId: "class-1",
      name: "ITN 101",
      joinCode: "A4T-294G",
      netacadCourseId: "course",
      now,
      enrollments: [
        {
          studentId: "student-1",
          name: "A",
          lastSeenAt: new Date(now.getTime() - 5_000),
          lastStatus: "tracking",
          lastViewId: "view-1",
        },
      ],
      sessions: [
        {
          id: "old",
          studentId: "student-1",
          startedAt: new Date("2026-11-04T22:00:00.000Z"),
          activeSeconds: 3600,
        },
        {
          id: "today",
          studentId: "student-1",
          startedAt: new Date("2026-11-05T01:00:00.000Z"),
          activeSeconds: 600,
        },
      ],
      events: [],
      videos: [],
    });

    const row = dashboard.rows[0];
    assert.equal(row?.todaySeconds, 600);
    assert.equal(row?.totalSeconds, 4200);
    assert.equal(formatActive(4200), "1h 10m");
    assert.equal(row?.integrity.score, null);
    assert.equal(row?.presence.kind, "tracking");
    assert.equal(dashboard.liveNow, 1);
    assert.equal(dashboard.averageIntegrity, null);
  });

  it("adds 10 integrity at 20% of the class estimated hours", () => {
    const dashboard = assembleClassDashboard({
      classId: "class-1",
      name: "ITN 101",
      joinCode: "A4T-294G",
      netacadCourseId: "course",
      estimatedHours: 1,
      now,
      enrollments: [
        {
          studentId: "student-1",
          name: "A",
          lastSeenAt: null,
          lastStatus: null,
          lastViewId: null,
        },
      ],
      sessions: [
        {
          id: "session-1",
          studentId: "student-1",
          startedAt: new Date("2026-11-05T06:00:00.000Z"),
          activeSeconds: 720,
        },
      ],
      events: [],
      videos: [
        {
          studentId: "student-1",
          videoId: "welcome",
          durationSeconds: 120,
          watchPercent: 71,
          skipCount: 2,
          maxRate: 1,
          updatedAt: new Date("2026-11-05T06:31:00.000Z"),
        },
      ],
    });

    const row = dashboard.rows[0];
    assert.equal(row?.integrity.timeBonus, 10);
    assert.equal(row?.integrity.score, 88);
    assert.equal(dashboard.estimatedHours, 1);
  });

  it("shows on-quiz presence, the quiz title, and a leave count without changing integrity", () => {
    const dashboard = assembleClassDashboard({
      classId: "class-1",
      name: "ITN 101",
      joinCode: "A4T-294G",
      netacadCourseId: "course",
      now,
      enrollments: [
        {
          studentId: "student-1",
          name: "A",
          lastSeenAt: new Date(now.getTime() - 5_000),
          lastStatus: "left_quiz",
          lastViewId: "6daa396d-2f25-5f4e-a809-8a6bc53f3c3b",
        },
      ],
      sessions: [
        {
          id: "session-1",
          studentId: "student-1",
          startedAt: new Date("2026-11-05T06:00:00.000Z"),
          activeSeconds: 20,
        },
      ],
      events: [
        {
          id: "leave-1",
          studentId: "student-1",
          type: "assessment_leave",
          metadata: {
            kind: "quiz",
            reason: "tab_hidden",
            title: "1.6.2 Module Quiz",
            viewId: "6daa396d-2f25-5f4e-a809-8a6bc53f3c3b",
          },
          createdAt: new Date("2026-11-05T06:40:00.000Z"),
        },
      ],
      videos: [],
      assessments: {
        "6daa396d-2f25-5f4e-a809-8a6bc53f3c3b": {
          kind: "quiz",
          title: "1.6.2 Module Quiz",
        },
      },
    });

    const row = dashboard.rows[0];
    assert.equal(row?.presence.kind, "left_quiz");
    assert.equal(row?.presence.label, "Left quiz");
    assert.equal(row?.lesson, "1.6.2 Module Quiz");
    assert.equal(row?.assessmentLeaveCount, 1);
    assert.equal(dashboard.assessmentLeavesToday, 1);
    assert.equal(row?.integrity.score, null);
    assert.ok(dashboard.students["student-1"]?.timeline.some((entry) => entry.title === "Left quiz"));
  });
});
