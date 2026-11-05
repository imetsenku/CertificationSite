import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { classes, enrollments } from "@/db/schema";
import { apiCorsJson, apiCorsOptions } from "@/lib/cors";
import { publicEnrollment } from "@/lib/enrollment";
import { ensureStudent } from "@/lib/student";

export function OPTIONS(request: Request) {
  return apiCorsOptions(request);
}

export async function POST(request: Request) {
  const student = await ensureStudent();
  if (!student.ok) {
    return apiCorsJson(request, { error: student.error }, { status: student.status });
  }

  let body: { joinCode?: unknown };
  try {
    body = (await request.json()) as { joinCode?: unknown };
  } catch {
    return apiCorsJson(request, { error: "Send JSON with a joinCode." }, { status: 400 });
  }

  const joinCode =
    typeof body.joinCode === "string"
      ? body.joinCode.trim().toUpperCase()
      : "";
  if (!/^[A-Z0-9]{3}-[A-Z0-9]{4}$/.test(joinCode)) {
    return apiCorsJson(
      request,
      { error: "Use a class code like A4T-294G." },
      { status: 400 },
    );
  }

  const db = getDb();
  const klass = await db.query.classes.findFirst({
    where: eq(classes.joinCode, joinCode),
  });
  if (!klass) {
    return apiCorsJson(request, { error: "No class uses that code." }, { status: 404 });
  }

  const existing = await db.query.enrollments.findFirst({
    where: and(
      eq(enrollments.studentId, student.profile.id),
      eq(enrollments.classId, klass.id),
    ),
  });

  if (!existing) {
    await db.insert(enrollments).values({
      studentId: student.profile.id,
      classId: klass.id,
    });
  } else if (existing.hiddenAt) {
    await db
      .update(enrollments)
      .set({ hiddenAt: null })
      .where(eq(enrollments.id, existing.id));
  }

  return apiCorsJson(request, publicEnrollment(klass));
}
