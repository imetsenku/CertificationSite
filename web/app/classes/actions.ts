"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { classes } from "@/db/schema";
import { parseEstimatedHours } from "@/lib/estimated-hours";
import { generateJoinCode } from "@/lib/join-code";
import { parseNetacadCourseId } from "@/lib/netacad-url";
import { ensureProfessor } from "@/lib/professor";

export type CreateClassState = { error: string | null; ok: boolean };

const URL_ERRORS: Record<string, string> = {
  invalid_url: "That is not a valid URL.",
  wrong_host: "Paste a www.netacad.com launch URL.",
  missing_id: "That NetAcad URL has no course id=. Open the course launch link and paste that.",
};

export async function createClass(
  _prev: CreateClassState,
  formData: FormData,
): Promise<CreateClassState> {
  const professor = await ensureProfessor();
  if (!professor || professor.role !== "professor") {
    return { ok: false, error: "Sign in as a professor to create a class." };
  }

  const name = String(formData.get("name") ?? "").trim();
  const pastedUrl = String(formData.get("url") ?? "").trim();
  const estimated = parseEstimatedHours(formData.get("estimatedHours"));

  if (!name) {
    return { ok: false, error: "Give the class a name." };
  }
  if (!estimated.ok) {
    return { ok: false, error: estimated.error };
  }

  const parsed = parseNetacadCourseId(pastedUrl);
  if (!parsed.ok) {
    return { ok: false, error: URL_ERRORS[parsed.reason] ?? "Could not read that URL." };
  }

  const db = getDb();

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const joinCode = generateJoinCode();
    try {
      await db.insert(classes).values({
        name,
        professorId: professor.id,
        joinCode,
        netacadCourseId: parsed.courseId,
        pastedUrl,
        estimatedHours: estimated.hours,
      });
      revalidatePath("/classes");
      return { ok: true, error: null };
    } catch (error) {
      const duplicate =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505";
      if (!duplicate) {
        return { ok: false, error: "Could not save the class. Try again." };
      }
      const clash = await db.query.classes.findFirst({
        where: eq(classes.joinCode, joinCode),
      });
      if (!clash) {
        return { ok: false, error: "Could not save the class. Try again." };
      }
    }
  }

  return { ok: false, error: "Could not create a unique join code. Try again." };
}

const CLASS_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateClassEstimatedHours(
  _prev: CreateClassState,
  formData: FormData,
): Promise<CreateClassState> {
  const professor = await ensureProfessor();
  if (!professor || professor.role !== "professor") {
    return { ok: false, error: "Sign in as a professor to update this class." };
  }

  const classId = String(formData.get("classId") ?? "").trim();
  if (!CLASS_ID.test(classId)) {
    return { ok: false, error: "That class was not found." };
  }

  const estimated = parseEstimatedHours(formData.get("estimatedHours"));
  if (!estimated.ok) {
    return { ok: false, error: estimated.error };
  }

  const updated = await getDb()
    .update(classes)
    .set({ estimatedHours: estimated.hours })
    .where(and(eq(classes.id, classId), eq(classes.professorId, professor.id)))
    .returning({ id: classes.id });

  if (updated.length === 0) {
    return { ok: false, error: "That class was not found." };
  }

  revalidatePath("/classes");
  revalidatePath(`/classes/${classId}`);
  return { ok: true, error: null };
}
