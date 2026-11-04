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
  status: HeartbeatStatus | "signed_out" | "needs_setup";
  pauseReason: EventType | null;
  lastMessage: string;
};

export type TickMessage = {
  type: "NETACAD_TICK";
  url: string;
  tabVisible: boolean;
};

export type ToastMessage = {
  type: "TOAST";
  text: string;
};

export type JoinMessage = {
  type: "JOIN";
  joinCode: string;
  token?: string;
};

export type GetStateMessage = { type: "GET_STATE" };

export type SignOutMessage = { type: "SIGN_OUT" };

export type ExtensionMessage =
  | TickMessage
  | JoinMessage
  | GetStateMessage
  | SignOutMessage;
