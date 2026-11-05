import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { enrollments } from "@/db/schema";
import { apiCorsJson, apiCorsOptions } from "@/lib/cors";
import { pickActiveEnrollment, publicEnrollment } from "@/lib/enrollment";
import { ensureStudent } from "@/lib/student";

export function OPTIONS(request: Request) {
  return apiCorsOptions(request);
}

export async function GET(request: Request) {
  const student = await ensureStudent();
  if (!student.ok) {
    return apiCorsJson(request, { error: student.error }, { status: student.status });
  }

  const rows = await getDb().query.enrollments.findMany({
    where: eq(enrollments.studentId, student.profile.id),
    with: { class: true },
    orderBy: (table, { asc: byCreated }) => [byCreated(table.createdAt)],
  });

  const list = rows
    .filter((row) => row.class)
    .map((row) => publicEnrollment(row.class));
  const enrollment = pickActiveEnrollment(list, null);

  return apiCorsJson(request, {
    enrollments: list,
    enrollment,
  });
}
