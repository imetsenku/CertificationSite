import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { enrollments } from "@/db/schema";
import { apiCorsJson, apiCorsOptions } from "@/lib/cors";
import { ensureStudent } from "@/lib/student";

export function OPTIONS(request: Request) {
  return apiCorsOptions(request);
}

/** Hide a class from the extension. Sessions, events, and the roster row stay. */
export async function POST(request: Request) {
  const student = await ensureStudent();
  if (!student.ok) {
    return apiCorsJson(request, { error: student.error }, { status: student.status });
  }

  let body: { classId?: unknown };
  try {
    body = (await request.json()) as { classId?: unknown };
  } catch {
    return apiCorsJson(request, { error: "Send JSON with a classId." }, { status: 400 });
  }

  const classId = typeof body.classId === "string" ? body.classId : "";
  if (!/^[0-9a-f-]{36}$/i.test(classId)) {
    return apiCorsJson(request, { error: "That class was not found." }, { status: 400 });
  }

  const db = getDb();
  const existing = await db.query.enrollments.findFirst({
    where: and(eq(enrollments.studentId, student.profile.id), eq(enrollments.classId, classId)),
  });
  if (!existing) {
    return apiCorsJson(request, { error: "That class is not on this account." }, { status: 404 });
  }

  if (!existing.hiddenAt) {
    await db
      .update(enrollments)
      .set({ hiddenAt: new Date() })
      .where(eq(enrollments.id, existing.id));
  }

  return apiCorsJson(request, { ok: true });
}
