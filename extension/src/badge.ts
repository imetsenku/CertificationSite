import type { HeartbeatStatus } from "../../web/lib/heartbeat";

const COLORS: Record<HeartbeatStatus | "needs_setup" | "signed_out", string> = {
  tracking: "#27a644",
  idle: "#c8a012",
  paused: "#c8a012",
  warning: "#e5484d",
  needs_setup: "#62666d",
  signed_out: "#62666d",
};

const LABELS: Record<HeartbeatStatus | "needs_setup" | "signed_out", string> = {
  tracking: "ON",
  idle: "AFK",
  paused: "||",
  warning: "!",
  needs_setup: "",
  signed_out: "",
};

export async function setBadge(
  status: HeartbeatStatus | "needs_setup" | "signed_out",
) {
  await chrome.action.setBadgeBackgroundColor({ color: COLORS[status] });
  await chrome.action.setBadgeText({ text: LABELS[status] });
}
