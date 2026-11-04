import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { enrollments } from "@/db/schema";
import { ensureStudent } from "@/lib/student";

export async function GET() {
  const student = await ensureStudent();
  if (!student.ok) {
    return NextResponse.json({ error: student.error }, { status: student.status });
  }

  const row = await getDb().query.enrollments.findFirst({
    where: eq(enrollments.studentId, student.profile.id),
    with: { class: true },
  });

  if (!row?.class) {
    return NextResponse.json({ enrollment: null });
  }

  return NextResponse.json({
    enrollment: {
      classId: row.class.id,
      className: row.class.name,
      joinCode: row.class.joinCode,
      netacadCourseId: row.class.netacadCourseId,
    },
  });
}
