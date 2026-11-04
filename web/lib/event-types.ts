/** Event flags stored in `events.type`. Keep in sync with the extension when it exists. */
export const EVENT_TYPES = [
  "idle",
  "tab_hidden",
  "window_blur",
  "video_skip",
  "video_rate",
  "warning_shown",
  "wrong_course",
  "off_site",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];
