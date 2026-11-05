export const PRESENCE_WINDOW_MS = 45_000;

export type PresenceKind =
  | "tracking"
  | "idle"
  | "paused"
  | "warning"
  | "on_quiz"
  | "on_exam"
  | "left_quiz"
  | "left_exam"
  | "offline";

export type Presence = {
  kind: PresenceKind;
  label: string;
  seenAt: Date | null;
};

export function startOfUtcDay(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function formatActive(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  if (total === 0) return "0m";
  if (total < 60) return `${total}s`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatDuration(seconds: number | null) {
  if (seconds == null || !Number.isFinite(seconds)) return "Length unknown";
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const remain = total % 60;
  return `${minutes}m ${remain}s`;
}

export function formatRate(rate: number | null) {
  if (rate == null || !Number.isFinite(rate)) return "—";
  const rounded = Math.round(rate * 100) / 100;
  const text = Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded);
  return `${text}×`;
}

export function formatLastSeen(seen: Date | null, now: Date) {
  if (!seen) return "—";
  const delta = Math.max(0, now.getTime() - seen.getTime());
  if (delta < 20_000) return "now";
  if (delta < 60_000) return `${Math.floor(delta / 1000)}s`;
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)}m`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)}h`;
  return `${Math.floor(delta / 86_400_000)}d`;
}

export function formatClock(at: Date, timeZone?: string) {
  return new Intl.DateTimeFormat("en-US", {
    ...(timeZone ? { timeZone } : {}),
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(at);
}

export function shortId(value: string | null | undefined) {
  if (!value) return null;
  if (value.length <= 14) return value;
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase();
  }
  const letters = (words[0] ?? "").replace(/[^a-zA-Z0-9]/g, "");
  return letters.slice(0, 2).toUpperCase() || "?";
}

/** Recent heartbeats stay live. Older ones, including pre-dashboard rows, read as offline. */
export function resolvePresence(input: {
  lastSeenAt: Date | null;
  lastStatus: string | null;
  fallbackSeenAt: Date | null;
  now: Date;
}): Presence {
  const seenAt = input.lastSeenAt ?? input.fallbackSeenAt;
  const fresh =
    input.lastSeenAt != null &&
    input.now.getTime() - input.lastSeenAt.getTime() <= PRESENCE_WINDOW_MS &&
    input.now.getTime() >= input.lastSeenAt.getTime();

  if (!fresh) {
    return { kind: "offline", label: "Offline", seenAt };
  }

  switch (input.lastStatus) {
    case "tracking":
      return { kind: "tracking", label: "Tracking", seenAt };
    case "idle":
      return { kind: "idle", label: "Idle", seenAt };
    case "paused":
      return { kind: "paused", label: "Paused", seenAt };
    case "warning":
      return { kind: "warning", label: "Warning", seenAt };
    case "on_quiz":
      return { kind: "on_quiz", label: "On quiz", seenAt };
    case "on_exam":
      return { kind: "on_exam", label: "On exam", seenAt };
    case "left_quiz":
      return { kind: "left_quiz", label: "Left quiz", seenAt };
    case "left_exam":
      return { kind: "left_exam", label: "Left exam", seenAt };
    default:
      return { kind: "offline", label: "Offline", seenAt };
  }
}
