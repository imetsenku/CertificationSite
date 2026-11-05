import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  classes,
  courseAssessments,
  enrollments,
  events,
  sessions,
  videoProgress,
} from "@/db/schema";
import { parseAssessmentKind } from "./assessment";
import { assembleClassDashboard, type ClassDashboard } from "./dashboard";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadClassDashboard(
  professorId: string,
  classId: string,
  now: Date,
): Promise<ClassDashboard | null> {
  if (!UUID.test(classId)) return null;

  const db = getDb();
  const klass = await db.query.classes.findFirst({
    where: and(eq(classes.id, classId), eq(classes.professorId, professorId)),
  });
  if (!klass) return null;

  const [enrollmentRows, sessionRows, eventRows, videoRows, assessmentRows] =
    await Promise.all([
    db.query.enrollments.findMany({
      // Popup Delete only sets hidden_at. The professor still sees and tracks the student.
      where: eq(enrollments.classId, classId),
      with: { student: true },
    }),
    db.query.sessions.findMany({
      where: eq(sessions.classId, classId),
    }),
    db.query.events.findMany({
      where: eq(events.classId, classId),
      orderBy: desc(events.createdAt),
    }),
    db.query.videoProgress.findMany({
      where: eq(videoProgress.classId, classId),
    }),
    db.query.courseAssessments.findMany({
      where: eq(courseAssessments.netacadCourseId, klass.netacadCourseId),
    }),
  ]);

  const assessments = Object.fromEntries(
    assessmentRows.flatMap((row) => {
      const kind = parseAssessmentKind(row.kind);
      if (!kind) return [];
      return [[row.viewId, { kind, title: row.title }] as const];
    }),
  );

  return assembleClassDashboard({
    classId: klass.id,
    name: klass.name,
    joinCode: klass.joinCode,
    netacadCourseId: klass.netacadCourseId,
    estimatedHours: klass.estimatedHours,
    now,
    enrollments: enrollmentRows.flatMap((row) => {
      if (!row.student) return [];
      return [
        {
          studentId: row.studentId,
          name: row.student.name,
          lastSeenAt: row.lastSeenAt,
          lastStatus: row.lastStatus,
          lastViewId: row.lastViewId,
        },
      ];
    }),
    sessions: sessionRows.map((row) => ({
      id: row.id,
      studentId: row.studentId,
      startedAt: row.startedAt,
      activeSeconds: row.activeSeconds,
    })),
    events: eventRows.map((row) => ({
      id: row.id,
      studentId: row.studentId,
      type: row.type,
      metadata: row.metadata ?? null,
      createdAt: row.createdAt,
    })),
    videos: videoRows.map((row) => ({
      studentId: row.studentId,
      videoId: row.videoId,
      durationSeconds: row.durationSeconds,
      watchPercent: row.watchPercent,
      skipCount: row.skipCount,
      maxRate: row.maxRate,
      updatedAt: row.updatedAt,
    })),
    assessments,
  });
}
