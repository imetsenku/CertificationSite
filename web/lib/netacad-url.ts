export type ParseNetacadUrlResult =
  | { ok: true; courseId: string; viewId: string | null }
  | { ok: false; reason: "invalid_url" | "wrong_host" | "missing_id" };

const NETACAD_HOST = "www.netacad.com";

/**
 * Professor pastes any launch URL from the assigned course.
 * We store `id=` (course). `view=` is lesson-only and is not used for matching.
 */
export function parseNetacadCourseId(input: string): ParseNetacadUrlResult {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (url.hostname !== NETACAD_HOST) {
    return { ok: false, reason: "wrong_host" };
  }

  const courseId = url.searchParams.get("id")?.trim() ?? "";
  if (!courseId) {
    return { ok: false, reason: "missing_id" };
  }

  const view = url.searchParams.get("view")?.trim() ?? "";
  return {
    ok: true,
    courseId,
    viewId: view.length > 0 ? view : null,
  };
}
