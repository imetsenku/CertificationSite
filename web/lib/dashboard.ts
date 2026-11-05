import { leaveReasonLabel, type AssessmentKind } from "./assessment";
import { computeIntegrity, type IntegrityResult } from "./integrity";
import {
  formatActive,
  formatClock,
  formatDuration,
  formatRate,
  initials,
  resolvePresence,
  shortId,
  startOfUtcDay,
  type Presence,
} from "./presence";

export type DashboardEnrollment = {
  studentId: string;
  name: string;
  lastSeenAt: Date | null;
  lastStatus: string | null;
  lastViewId: string | null;
};

export type DashboardSession = {
  id: string;
  studentId: string;
  startedAt: Date;
  activeSeconds: number;
};

export type DashboardEvent = {
  id: string;
  studentId: string;
  type: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
};

export type DashboardVideo = {
  studentId: string;
  videoId: string;
  durationSeconds: number | null;
  watchPercent: number;
  skipCount: number;
  maxRate: number;
  updatedAt: Date;
};

export type RosterRow = {
  studentId: string;
  name: string;
  initials: string;
  integrity: IntegrityResult;
  presence: Presence;
  lesson: string | null;
  lessonTitle: string | null;
  todaySeconds: number;
  totalSeconds: number;
  skipCount: number;
  speedUpCount: number;
  maxRate: number | null;
  lowestWatch: number | null;
  assessmentLeaveCount: number;
};

export type TimelineEntry = {
  id: string;
  at: number;
  timeLabel: string;
  title: string;
  detail: string;
};

export type VideoSummary = {
  videoId: string;
  label: string;
  meta: string;
  watchPercent: number;
  flagged: boolean;
};

export type StudentDashboard = {
  row: RosterRow;
  timeline: TimelineEntry[];
  videos: VideoSummary[];
};

export type ClassDashboard = {
  classId: string;
  name: string;
  joinCode: string;
  netacadCourseId: string;
  estimatedHours: number | null;
  rows: RosterRow[];
  students: Record<string, StudentDashboard>;
  liveNow: number;
  averageIntegrity: number | null;
  atRisk: number;
  skipsToday: number;
  assessmentLeavesToday: number;
};

function metaString(metadata: Record<string, unknown> | null, key: string) {
  const value = metadata?.[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function metaNumber(metadata: Record<string, unknown> | null, key: string) {
  const value = metadata?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function joinDetail(main: string, extra: string) {
  return extra ? `${main} ${extra}` : main;
}

export function describeEvent(type: string, metadata: Record<string, unknown> | null) {
  const view = shortId(metaString(metadata, "viewId"));
  const videoRaw = metaString(metadata, "videoId");
  const video =
    videoRaw && !videoRaw.startsWith("blob:") ? shortId(videoRaw) : null;
  const extra = [view ? `Lesson ${view}` : null, video ? `Video ${video}` : null]
    .filter(Boolean)
    .join(" · ");

  switch (type) {
    case "video_skip": {
      const from = metaNumber(metadata, "from");
      const to = metaNumber(metadata, "to");
      const jump =
        from != null && to != null
          ? `Jumped from ${Math.round(from)}s to ${Math.round(to)}s.`
          : "Skipped ahead in the video.";
      return { title: "Video skip logged", detail: joinDetail(jump, extra) };
    }
    case "video_rate": {
      const rate = metaNumber(metadata, "playbackRate");
      const speed = rate == null ? "Playback sped up." : `Playback rate ${formatRate(rate)}.`;
      return { title: "Playback sped up", detail: joinDetail(speed, extra) };
    }
    case "warning_shown":
      return {
        title: "Warning shown",
        detail: joinDetail("In-page warning shown. The player was not blocked.", extra),
      };
    case "wrong_course":
      return {
        title: "Wrong course",
        detail: joinDetail(
          "NetAcad was open on a different course. Time stayed paused.",
          extra,
        ),
      };
    case "off_site":
      return {
        title: "Left NetAcad",
        detail: joinDetail("The student left NetAcad. Time stayed paused.", extra),
      };
    case "idle":
      return {
        title: "Idle",
        detail: joinDetail("Away from the keyboard. Time stayed paused.", extra),
      };
    case "tab_hidden":
      return {
        title: "Tab hidden",
        detail: joinDetail("The NetAcad tab was hidden. Time stayed paused.", extra),
      };
    case "window_blur":
      return {
        title: "Window blur",
        detail: joinDetail("Chrome was unfocused. Time stayed paused.", extra),
      };
    case "assessment_leave": {
      const kind = metaString(metadata, "kind");
      const title = kind === "exam" ? "Left exam" : "Left quiz";
      const named = metaString(metadata, "title");
      const reason = leaveReasonLabel(metaString(metadata, "reason"));
      const where = named ? `${reason}. ${named}.` : `${reason}.`;
      return { title, detail: joinDetail(where, extra) };
    }
    default:
      return { title: type, detail: extra || "Logged by the extension." };
  }
}

function latestView(events: DashboardEvent[]) {
  for (const event of events) {
    const view = metaString(event.metadata, "viewId");
    if (view) return view;
  }
  return null;
}

function latestActivity(events: DashboardEvent[], videos: DashboardVideo[]) {
  const times = [
    ...events.map((event) => event.createdAt.getTime()),
    ...videos.map((video) => video.updatedAt.getTime()),
  ];
  if (times.length === 0) return null;
  return new Date(Math.max(...times));
}

export function assembleClassDashboard(input: {
  classId: string;
  name: string;
  joinCode: string;
  netacadCourseId: string;
  estimatedHours?: number | null;
  enrollments: DashboardEnrollment[];
  sessions: DashboardSession[];
  events: DashboardEvent[];
  videos: DashboardVideo[];
  assessments?: Record<string, { kind: AssessmentKind; title: string }>;
  now: Date;
}): ClassDashboard {
  const dayStart = startOfUtcDay(input.now).getTime();
  const students: Record<string, StudentDashboard> = {};

  const rows = input.enrollments
    .map((enrollment) => {
      const sessions = input.sessions.filter((row) => row.studentId === enrollment.studentId);
      const events = input.events
        .filter((row) => row.studentId === enrollment.studentId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const videos = input.videos.filter((row) => row.studentId === enrollment.studentId);
      const todaySeconds = sessions
        .filter((session) => session.startedAt.getTime() >= dayStart)
        .reduce((sum, session) => sum + session.activeSeconds, 0);
      const totalSeconds = sessions.reduce((sum, session) => sum + session.activeSeconds, 0);
      const integrity = computeIntegrity({
        videos: videos.map((video) => ({
          watchPercent: video.watchPercent,
          skipCount: video.skipCount,
          maxRate: video.maxRate,
          updatedAt: video.updatedAt,
        })),
        wrongCourseAt: events
          .filter((event) => event.type === "wrong_course")
          .map((event) => event.createdAt),
        now: input.now,
        activeSeconds: totalSeconds,
        estimatedHours: input.estimatedHours ?? null,
      });
      const lessonId = enrollment.lastViewId ?? latestView(events);
      const learned = lessonId ? input.assessments?.[lessonId] : undefined;
      const speedUpCount = events.filter((event) => event.type === "video_rate").length;
      const assessmentLeaveCount = events.filter(
        (event) => event.type === "assessment_leave",
      ).length;
      const lowestWatch =
        videos.length === 0
          ? null
          : Math.min(...videos.map((video) => video.watchPercent));
      const row: RosterRow = {
        studentId: enrollment.studentId,
        name: enrollment.name,
        initials: initials(enrollment.name),
        integrity,
        presence: resolvePresence({
          lastSeenAt: enrollment.lastSeenAt,
          lastStatus: enrollment.lastStatus,
          fallbackSeenAt: latestActivity(events, videos),
          now: input.now,
        }),
        lesson: learned?.title ?? shortId(lessonId),
        lessonTitle: learned?.title ?? lessonId,
        todaySeconds,
        totalSeconds,
        skipCount: integrity.skipCount,
        speedUpCount,
        maxRate: integrity.maxRate,
        lowestWatch,
        assessmentLeaveCount,
      };

      const timeline: TimelineEntry[] = [
        ...events.map((event) => {
          const described = describeEvent(event.type, event.metadata);
          return {
            id: event.id,
            at: event.createdAt.getTime(),
            timeLabel: formatClock(event.createdAt),
            title: described.title,
            detail: described.detail,
          };
        }),
        ...sessions
          .filter((session) => session.activeSeconds > 0)
          .map((session) => ({
            id: `session:${session.id}`,
            at: session.startedAt.getTime(),
            timeLabel: formatClock(session.startedAt),
            title: "Active time",
            detail: `${formatActive(session.activeSeconds)} credited on the assigned course.`,
          })),
      ]
        .sort((a, b) => b.at - a.at)
        .slice(0, 40);

      const videoSummaries: VideoSummary[] = [...videos]
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((video) => {
          const bits = [formatDuration(video.durationSeconds)];
          if (video.skipCount > 0) bits.push(`${video.skipCount} skips`);
          if (video.maxRate > 1.05) bits.push(formatRate(video.maxRate));
          return {
            videoId: video.videoId,
            label: video.videoId.startsWith("blob:")
              ? "Player video"
              : (shortId(video.videoId) ?? video.videoId),
            meta: bits.join(" · "),
            watchPercent: Math.max(0, Math.min(100, Math.round(video.watchPercent))),
            flagged: video.skipCount > 0 || video.maxRate > 1.05 || video.watchPercent < 50,
          };
        });

      students[enrollment.studentId] = { row, timeline, videos: videoSummaries };
      return row;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const scored = rows.filter((row) => row.integrity.score != null);
  const averageIntegrity =
    scored.length === 0
      ? null
      : Math.round(
          scored.reduce((sum, row) => sum + (row.integrity.score ?? 0), 0) / scored.length,
        );

  return {
    classId: input.classId,
    name: input.name,
    joinCode: input.joinCode,
    netacadCourseId: input.netacadCourseId,
    estimatedHours: input.estimatedHours ?? null,
    rows,
    students,
    liveNow: rows.filter((row) =>
      ["tracking", "on_quiz", "on_exam"].includes(row.presence.kind),
    ).length,
    averageIntegrity,
    atRisk: rows.filter((row) => row.integrity.band === "risk").length,
    skipsToday: input.events.filter(
      (event) => event.type === "video_skip" && event.createdAt.getTime() >= dayStart,
    ).length,
    assessmentLeavesToday: input.events.filter(
      (event) =>
        event.type === "assessment_leave" && event.createdAt.getTime() >= dayStart,
    ).length,
  };
}
