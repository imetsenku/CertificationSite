import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { classes, enrollments, events, sessions } from "@/db/schema";
import {
  clampHeartbeatSeconds,
  evaluateHeartbeat,
  type HeartbeatStatus,
} from "./heartbeat";
import type { EventType } from "./event-types";
import type { StudentProfile } from "./student";

const DEDUPE_MS = 2 * 60 * 1000;

export type IngestBody = {
  classId?: unknown;
  url?: unknown;
  tabVisible?: unknown;
  windowFocused?: unknown;
  idle?: unknown;
  intervalSeconds?: unknown;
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

export async function ingestHeartbeat(
  student: StudentProfile,
  body: IngestBody,
): Promise<IngestResult> {
  if (typeof body.url !== "string" || body.url.trim().length === 0) {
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
  const decision = evaluateHeartbeat(
    {
      url: body.url.trim(),
      tabVisible: asBoolean(body.tabVisible, "tabVisible"),
      windowFocused: asBoolean(body.windowFocused, "windowFocused"),
      idle: asBoolean(body.idle, "idle"),
    },
    klass.netacadCourseId,
  );

  const seconds = clampHeartbeatSeconds(body.intervalSeconds);
  let sessionId: string | null = null;
  let activeSeconds = 0;

  if (decision.credit) {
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
  } else if (decision.pauseReason) {
    sessionId = await maybeLogPauseEvent({
      studentId: student.id,
      classId: klass.id,
      type: decision.pauseReason,
      metadata: {
        url: body.url.trim(),
        courseId: decision.courseId,
        viewId: decision.viewId,
      },
    });
  }

  return {
    credited: decision.credit,
    status: decision.status,
    pauseReason: decision.pauseReason,
    activeSeconds,
    sessionId,
    courseId: decision.courseId,
    viewId: decision.viewId,
  };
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

  if (
    last?.createdAt &&
    Date.now() - last.createdAt.getTime() < DEDUPE_MS
  ) {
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
