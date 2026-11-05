import { relations } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const profileRoleEnum = pgEnum("profile_role", ["professor", "student"]);

export const profiles = pgTable("profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  role: profileRoleEnum("role").notNull(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const classes = pgTable("classes", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  professorId: uuid("professor_id")
    .notNull()
    .references(() => profiles.id),
  joinCode: text("join_code").notNull().unique(),
  netacadCourseId: text("netacad_course_id").notNull(),
  pastedUrl: text("pasted_url"),
  /** NetAcad recommended learning time. Null on classes created before this field. */
  estimatedHours: integer("estimated_hours"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => profiles.id),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    /** Updated on each heartbeat so the roster can show live status and last seen. */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    /** Heartbeat status: tracking, idle, paused, or warning. */
    lastStatus: text("last_status"),
    /** Latest NetAcad lesson `view=`. Matching still uses the course `id=`. */
    lastViewId: text("last_view_id"),
    /** Set when the student removes the class from the extension. The row and its history stay for the professor. */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
  },
  (table) => [
    unique("enrollments_student_class").on(table.studentId, table.classId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => profiles.id),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    activeSeconds: integer("active_seconds").notNull().default(0),
  },
  (table) => [index("sessions_student_class").on(table.studentId, table.classId)],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => profiles.id),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    sessionId: uuid("session_id").references(() => sessions.id),
    type: text("type").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("events_class_created").on(table.classId, table.createdAt),
    index("events_student_created").on(table.studentId, table.createdAt),
  ],
);

export const courseAssessments = pgTable(
  "course_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    netacadCourseId: text("netacad_course_id").notNull(),
    viewId: text("view_id").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("course_assessments_course_view").on(
      table.netacadCourseId,
      table.viewId,
    ),
  ],
);

export const videoProgress = pgTable(
  "video_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => profiles.id),
    classId: uuid("class_id")
      .notNull()
      .references(() => classes.id),
    videoId: text("video_id").notNull(),
    durationSeconds: real("duration_seconds"),
    watchedRanges: jsonb("watched_ranges")
      .$type<Array<{ start: number; end: number }>>()
      .notNull()
      .default([]),
    watchPercent: real("watch_percent").notNull().default(0),
    skipCount: integer("skip_count").notNull().default(0),
    maxRate: real("max_rate").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("video_progress_student_class_video").on(
      table.studentId,
      table.classId,
      table.videoId,
    ),
  ],
);

export const profilesRelations = relations(profiles, ({ many }) => ({
  taughtClasses: many(classes),
  enrollments: many(enrollments),
  sessions: many(sessions),
  events: many(events),
  videoProgress: many(videoProgress),
}));

export const classesRelations = relations(classes, ({ one, many }) => ({
  professor: one(profiles, {
    fields: [classes.professorId],
    references: [profiles.id],
  }),
  enrollments: many(enrollments),
  sessions: many(sessions),
  events: many(events),
  videoProgress: many(videoProgress),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  student: one(profiles, {
    fields: [enrollments.studentId],
    references: [profiles.id],
  }),
  class: one(classes, {
    fields: [enrollments.classId],
    references: [classes.id],
  }),
}));

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  student: one(profiles, {
    fields: [sessions.studentId],
    references: [profiles.id],
  }),
  class: one(classes, {
    fields: [sessions.classId],
    references: [classes.id],
  }),
  events: many(events),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  student: one(profiles, {
    fields: [events.studentId],
    references: [profiles.id],
  }),
  class: one(classes, {
    fields: [events.classId],
    references: [classes.id],
  }),
  session: one(sessions, {
    fields: [events.sessionId],
    references: [sessions.id],
  }),
}));

export const videoProgressRelations = relations(videoProgress, ({ one }) => ({
  student: one(profiles, {
    fields: [videoProgress.studentId],
    references: [profiles.id],
  }),
  class: one(classes, {
    fields: [videoProgress.classId],
    references: [classes.id],
  }),
}));
