import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  classes,
  courseAssessments,
  enrollments,
  events,
  sessions,
  videoProgress,
} from "@/db/schema";
import {
  ASSESSMENT_LEAVE_DEDUPE_MS,
  ASSESSMENT_TITLE_MAX,
  assessmentHeartbeatStatus,
  parseAssessmentKind,
  resolveLiveAssessmentKind,
  shouldLogAssessmentLeave,
  type AssessmentKind,
} from "./assessment";
import {
  clampHeartbeatSeconds,
  evaluateHeartbeat,
  type HeartbeatStatus,
} from "./heartbeat";
import type { EventType } from "./event-types";
import type { StudentProfile } from "./student";
import {
  mergeWatchRanges,
  watchPercent,
  type WatchRange,
} from "./video-metrics";

const DEDUPE_MS = 2 * 60 * 1000;
const VIDEO_EVENT_TYPES = ["video_skip", "video_rate", "warning_shown"] as const;

export type IngestBody = {
  classId?: unknown;
  url?: unknown;
  tabVisible?: unknown;
  windowFocused?: unknown;
  idle?: unknown;
  intervalSeconds?: unknown;
  assessmentKind?: unknown;
  assessmentTitle?: unknown;
  popupOpen?: unknown;
  videoEvents?: unknown;
  videoProgress?: unknown;
};

export type IngestResult = {
  credited: boolean;
  status: HeartbeatStatus;
  pauseReason: EventType | null;
  activeSeconds: number;
  sessionId: string | null;
  courseId: string | null;
  viewId: string | null;
};

function asBoolean(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${name} must be true or false.`);
  }
  return value;
}

function isVideoEventType(
  value: string,
): value is (typeof VIDEO_EVENT_TYPES)[number] {
  return (VIDEO_EVENT_TYPES as readonly string[]).includes(value);
}

export async function ingestHeartbeat(
  student: StudentProfile,
  body: IngestBody,
): Promise<IngestResult> {
  const hasUrl = typeof body.url === "string" && body.url.trim().length > 0;
  const hasVideo =
    Array.isArray(body.videoEvents) ||
    (body.videoProgress !== undefined && body.videoProgress !== null);

  if (!hasUrl && !hasVideo) {
    throw new Error("url is required.");
  }

  const db = getDb();
  const classId =
    typeof body.classId === "string" && body.classId.length > 0
      ? body.classId
      : null;

  const enrollment = classId
    ? await db.query.enrollments.findFirst({
        where: and(
          eq(enrollments.studentId, student.id),
          eq(enrollments.classId, classId),
        ),
        with: { class: true },
      })
    : await db.query.enrollments.findFirst({
        where: eq(enrollments.studentId, student.id),
        with: { class: true },
      });

  if (!enrollment?.class) {
    throw new Error("Join a class before sending heartbeats.");
  }

  const klass = enrollment.class as typeof classes.$inferSelect;
  let result: IngestResult = {
    credited: false,
    status: "paused",
    pauseReason: null,
    activeSeconds: 0,
    sessionId: null,
    courseId: null,
    viewId: null,
  };

  if (hasUrl) {
    result = await applyHeartbeat(student, klass, body, enrollment.lastViewId);
  }

  if (hasVideo && result.courseId === klass.netacadCourseId) {
    await applyVideo(student, klass, body, result.sessionId);
  }

  return result;
}

async function applyHeartbeat(
  student: StudentProfile,
  klass: typeof classes.$inferSelect,
  body: IngestBody,
  lastViewId: string | null,
): Promise<IngestResult> {
  const db = getDb();
  const decision = evaluateHeartbeat(
    {
      url: String(body.url).trim(),
      tabVisible: asBoolean(body.tabVisible, "tabVisible"),
      windowFocused: asBoolean(body.windowFocused, "windowFocused"),
      idle: asBoolean(body.idle, "idle"),
    },
    klass.netacadCourseId,
  );
  const popupOpen = body.popupOpen === true;
  const clientKind = parseAssessmentKind(body.assessmentKind);
  const lookupViewId = decision.viewId ?? lastViewId;
  const learned = lookupViewId
    ? await db.query.courseAssessments.findFirst({
        where: and(
          eq(courseAssessments.netacadCourseId, klass.netacadCourseId),
          eq(courseAssessments.viewId, lookupViewId),
        ),
      })
    : null;
  const kind = resolveLiveAssessmentKind({
    sent: body.assessmentKind,
    learned: parseAssessmentKind(learned?.kind),
  });
  const title = assessmentTitleFrom(body.assessmentTitle, learned?.title, kind);

  if (
    clientKind &&
    decision.viewId &&
    decision.courseId === klass.netacadCourseId
  ) {
    await rememberAssessment(klass.netacadCourseId, decision.viewId, clientKind, title);
  }

  const overlay = { kind, popupOpen };
  const status = assessmentHeartbeatStatus(decision, overlay);
  const logLeave = shouldLogAssessmentLeave(decision, overlay);

  const shouldCredit = decision.credit && typeof body.intervalSeconds === "number";
  const seconds = clampHeartbeatSeconds(body.intervalSeconds);
  let sessionId: string | null = null;
  let activeSeconds = 0;

  if (shouldCredit) {
    const open = await db.query.sessions.findFirst({
      where: and(
        eq(sessions.studentId, student.id),
        eq(sessions.classId, klass.id),
        isNull(sessions.endedAt),
      ),
      orderBy: desc(sessions.startedAt),
    });

    if (open) {
      const next = open.activeSeconds + seconds;
      await db
        .update(sessions)
        .set({ activeSeconds: next })
        .where(eq(sessions.id, open.id));
      sessionId = open.id;
      activeSeconds = next;
    } else {
      const inserted = await db
        .insert(sessions)
        .values({
          studentId: student.id,
          classId: klass.id,
          activeSeconds: seconds,
        })
        .returning();
      sessionId = inserted[0]?.id ?? null;
      activeSeconds = seconds;
    }
  } else if (logLeave && kind) {
    sessionId = await maybeLogAssessmentLeave({
      studentId: student.id,
      classId: klass.id,
      kind,
      title,
      reason: decision.pauseReason,
      viewId: lookupViewId,
    });
  } else if (decision.pauseReason) {
    sessionId = await maybeLogPauseEvent({
      studentId: student.id,
      classId: klass.id,
      type: decision.pauseReason,
      metadata: {
        url: String(body.url).trim(),
        courseId: decision.courseId,
        viewId: decision.viewId,
      },
    });
  }

  if (!sessionId) {
    const open = await db.query.sessions.findFirst({
      where: and(
        eq(sessions.studentId, student.id),
        eq(sessions.classId, klass.id),
        isNull(sessions.endedAt),
      ),
      orderBy: desc(sessions.startedAt),
    });
    sessionId = open?.id ?? null;
  }

  await db
    .update(enrollments)
    .set({
      lastSeenAt: new Date(),
      lastStatus: status,
      ...(decision.viewId ? { lastViewId: decision.viewId } : {}),
    })
    .where(
      and(eq(enrollments.studentId, student.id), eq(enrollments.classId, klass.id)),
    );

  return {
    credited: shouldCredit,
    status,
    pauseReason: decision.pauseReason,
    activeSeconds,
    sessionId,
    courseId: decision.courseId,
    viewId: decision.viewId,
  };
}

function assessmentTitleFrom(
  raw: unknown,
  learned: string | null | undefined,
  kind: AssessmentKind | null,
) {
  const fromClient =
    typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  const picked = fromClient || learned || (kind === "exam" ? "Exam" : kind === "quiz" ? "Quiz" : "");
  return picked.slice(0, ASSESSMENT_TITLE_MAX);
}

async function rememberAssessment(
  netacadCourseId: string,
  viewId: string,
  kind: AssessmentKind,
  title: string,
) {
  const db = getDb();
  await db
    .insert(courseAssessments)
    .values({
      netacadCourseId,
      viewId,
      kind,
      title: title || (kind === "exam" ? "Exam" : "Quiz"),
    })
    .onConflictDoUpdate({
      target: [courseAssessments.netacadCourseId, courseAssessments.viewId],
      set: {
        kind,
        title: title || (kind === "exam" ? "Exam" : "Quiz"),
      },
    });
}

async function applyVideo(
  student: StudentProfile,
  klass: typeof classes.$inferSelect,
  body: IngestBody,
  sessionId: string | null,
) {
  const rawEvents = Array.isArray(body.videoEvents) ? body.videoEvents : [];
  for (const raw of rawEvents) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { type?: unknown; videoId?: unknown; metadata?: unknown };
    if (typeof row.type !== "string" || !isVideoEventType(row.type)) continue;
    const videoId = typeof row.videoId === "string" ? row.videoId.slice(0, 500) : "";
    if (!videoId) continue;
    const metadata =
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {};
    await insertVideoEvent({
      studentId: student.id,
      classId: klass.id,
      sessionId,
      type: row.type,
      metadata: { ...metadata, videoId },
    });
    if (row.type === "video_skip") {
      await bumpSkip(student.id, klass.id, videoId);
    }
    if (row.type === "video_rate") {
      const rate = typeof metadata.playbackRate === "number" ? metadata.playbackRate : 1;
      await bumpMaxRate(student.id, klass.id, videoId, rate);
    }
  }

  const progress = parseProgress(body.videoProgress);
  if (progress) {
    await upsertProgress(student.id, klass.id, progress);
  }
}

function parseProgress(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.videoId !== "string" || row.videoId.length === 0) return null;
  const ranges = Array.isArray(row.watchedRanges)
    ? row.watchedRanges.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const range = item as { start?: unknown; end?: unknown };
        if (typeof range.start !== "number" || typeof range.end !== "number") return [];
        return [{ start: range.start, end: range.end }];
      })
    : [];
  const duration =
    typeof row.durationSeconds === "number" && Number.isFinite(row.durationSeconds)
      ? row.durationSeconds
      : null;
  const merged = mergeWatchRanges(ranges);
  return {
    videoId: row.videoId.slice(0, 500),
    durationSeconds: duration,
    watchedRanges: merged,
    watchPercent: watchPercent(merged, duration),
    maxRate:
      typeof row.maxRate === "number" && Number.isFinite(row.maxRate)
        ? row.maxRate
        : 1,
  };
}

async function upsertProgress(
  studentId: string,
  classId: string,
  progress: {
    videoId: string;
    durationSeconds: number | null;
    watchedRanges: WatchRange[];
    watchPercent: number;
    maxRate: number;
  },
) {
  const db = getDb();
  const existing = await db.query.videoProgress.findFirst({
    where: and(
      eq(videoProgress.studentId, studentId),
      eq(videoProgress.classId, classId),
      eq(videoProgress.videoId, progress.videoId),
    ),
  });

  const watchedRanges = mergeWatchRanges([
    ...(existing?.watchedRanges ?? []),
    ...progress.watchedRanges,
  ]);
  const durationSeconds = progress.durationSeconds ?? existing?.durationSeconds ?? null;
  const maxRate = Math.max(existing?.maxRate ?? 1, progress.maxRate);

  if (existing) {
    await db
      .update(videoProgress)
      .set({
        durationSeconds,
        watchedRanges,
        watchPercent: watchPercent(watchedRanges, durationSeconds),
        maxRate,
        updatedAt: new Date(),
      })
      .where(eq(videoProgress.id, existing.id));
    return;
  }

  await db.insert(videoProgress).values({
    studentId,
    classId,
    videoId: progress.videoId,
    durationSeconds,
    watchedRanges,
    watchPercent: watchPercent(watchedRanges, durationSeconds),
    skipCount: 0,
    maxRate,
  });
}

async function bumpSkip(studentId: string, classId: string, videoId: string) {
  const db = getDb();
  const existing = await db.query.videoProgress.findFirst({
    where: and(
      eq(videoProgress.studentId, studentId),
      eq(videoProgress.classId, classId),
      eq(videoProgress.videoId, videoId),
    ),
  });
  if (existing) {
    await db
      .update(videoProgress)
      .set({
        skipCount: existing.skipCount + 1,
        updatedAt: new Date(),
      })
      .where(eq(videoProgress.id, existing.id));
    return;
  }
  await db.insert(videoProgress).values({
    studentId,
    classId,
    videoId,
    skipCount: 1,
  });
}

async function bumpMaxRate(
  studentId: string,
  classId: string,
  videoId: string,
  rate: number,
) {
  const db = getDb();
  const existing = await db.query.videoProgress.findFirst({
    where: and(
      eq(videoProgress.studentId, studentId),
      eq(videoProgress.classId, classId),
      eq(videoProgress.videoId, videoId),
    ),
  });
  if (existing) {
    await db
      .update(videoProgress)
      .set({
        maxRate: Math.max(existing.maxRate, rate),
        updatedAt: new Date(),
      })
      .where(eq(videoProgress.id, existing.id));
    return;
  }
  await db.insert(videoProgress).values({
    studentId,
    classId,
    videoId,
    maxRate: rate,
  });
}

async function insertVideoEvent(input: {
  studentId: string;
  classId: string;
  sessionId: string | null;
  type: EventType;
  metadata: Record<string, unknown>;
}) {
  const db = getDb();
  await db.insert(events).values({
    studentId: input.studentId,
    classId: input.classId,
    sessionId: input.sessionId,
    type: input.type,
    metadata: input.metadata,
  });
}

async function maybeLogAssessmentLeave(input: {
  studentId: string;
  classId: string;
  kind: AssessmentKind;
  title: string;
  reason: EventType | null;
  viewId: string | null;
}) {
  const db = getDb();
  const last = await db.query.events.findFirst({
    where: and(
      eq(events.studentId, input.studentId),
      eq(events.classId, input.classId),
      eq(events.type, "assessment_leave"),
    ),
    orderBy: desc(events.createdAt),
  });

  if (last?.createdAt && Date.now() - last.createdAt.getTime() < ASSESSMENT_LEAVE_DEDUPE_MS) {
    return last.sessionId;
  }

  const open = await db.query.sessions.findFirst({
    where: and(
      eq(sessions.studentId, input.studentId),
      eq(sessions.classId, input.classId),
      isNull(sessions.endedAt),
    ),
    orderBy: desc(sessions.startedAt),
  });

  const inserted = await db
    .insert(events)
    .values({
      studentId: input.studentId,
      classId: input.classId,
      sessionId: open?.id,
      type: "assessment_leave",
      metadata: {
        kind: input.kind,
        title: input.title,
        reason: input.reason,
        viewId: input.viewId,
      },
    })
    .returning();

  return inserted[0]?.sessionId ?? open?.id ?? null;
}

async function maybeLogPauseEvent(input: {
  studentId: string;
  classId: string;
  type: EventType;
  metadata: Record<string, unknown>;
}) {
  const db = getDb();
  const last = await db.query.events.findFirst({
    where: and(
      eq(events.studentId, input.studentId),
      eq(events.classId, input.classId),
      eq(events.type, input.type),
    ),
    orderBy: desc(events.createdAt),
  });

  if (last?.createdAt && Date.now() - last.createdAt.getTime() < DEDUPE_MS) {
    return last.sessionId;
  }

  const open = await db.query.sessions.findFirst({
    where: and(
      eq(sessions.studentId, input.studentId),
      eq(sessions.classId, input.classId),
      isNull(sessions.endedAt),
    ),
    orderBy: desc(sessions.startedAt),
  });

  const inserted = await db
    .insert(events)
    .values({
      studentId: input.studentId,
      classId: input.classId,
      sessionId: open?.id,
      type: input.type,
      metadata: input.metadata,
    })
    .returning();

  return inserted[0]?.sessionId ?? open?.id ?? null;
}
