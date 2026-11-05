import type { AssessmentKind } from "../../web/lib/assessment";
import type { EventType } from "../../web/lib/event-types";
import type { HeartbeatStatus } from "../../web/lib/heartbeat";

export type Enrollment = {
  classId: string;
  className: string;
  joinCode: string;
  netacadCourseId: string;
};

export type StoredState = {
  consented: boolean;
  enrollment: Enrollment | null;
  enrollments: Enrollment[];
  status: HeartbeatStatus | "signed_out" | "needs_setup";
  pauseReason: EventType | null;
  lastMessage: string;
};

export type TickMessage = {
  type: "NETACAD_TICK";
  url: string;
  tabVisible: boolean;
  assessmentKind?: AssessmentKind | null;
  assessmentTitle?: string | null;
  pageLoad?: boolean;
};

export type AssessmentHintMessage = {
  type: "ASSESSMENT_HINT";
  assessmentKind: AssessmentKind;
  assessmentTitle: string;
};

export type ToastMessage = {
  type: "TOAST";
  text: string;
};

export type ToastTopMessage = {
  type: "TOAST_TOP";
  text: string;
};

export type JoinMessage = {
  type: "JOIN";
  joinCode: string;
  token?: string;
};

export type SessionMessage = {
  type: "SESSION";
  token?: string;
};

export type GetStateMessage = { type: "GET_STATE" };

export type SelectClassMessage = {
  type: "SELECT_CLASS";
  classId: string;
};

export type LeaveClassMessage = {
  type: "LEAVE_CLASS";
  classId: string;
  token?: string;
};

export type SignOutMessage = { type: "SIGN_OUT" };

export type ClerkTicketMessage = {
  type: "CLERK_TICKET";
  ticket: string;
};

export type VideoSignalMessage = {
  type: "VIDEO_SIGNAL";
  url: string;
  tabVisible: boolean;
  videoEvents: Array<{
    type: "video_skip" | "video_rate" | "warning_shown";
    videoId: string;
    metadata: Record<string, unknown>;
  }>;
  videoProgress: {
    videoId: string;
    durationSeconds: number | null;
    watchedRanges: Array<{ start: number; end: number }>;
    maxRate: number;
  };
};

export type ExtensionMessage =
  | TickMessage
  | AssessmentHintMessage
  | JoinMessage
  | SessionMessage
  | GetStateMessage
  | SelectClassMessage
  | LeaveClassMessage
  | SignOutMessage
  | ClerkTicketMessage
  | ToastTopMessage
  | VideoSignalMessage;
