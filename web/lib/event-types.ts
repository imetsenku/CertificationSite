/** Event flags stored in `events.type`. The extension imports this file. */
export const EVENT_TYPES = [
  "idle",
  "tab_hidden",
  "window_blur",
  "video_skip",
  "video_rate",
  "warning_shown",
  "wrong_course",
  "off_site",
  "assessment_leave",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];
