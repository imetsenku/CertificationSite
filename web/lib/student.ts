import { eq } from "drizzle-orm";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { displayName } from "@/lib/clerk-name";
import { refreshProfileName } from "@/lib/profile-name";

export type StudentProfile = typeof profiles.$inferSelect;

function asStudent(
  profile: StudentProfile,
):
  | { ok: true; profile: StudentProfile }
  | { ok: false; status: 403; error: string } {
  if (profile.role !== "student") {
    return {
      ok: false,
      status: 403,
      error: "This account is a professor. Sign up as a student in the extension.",
    };
  }
  return { ok: true, profile };
}

/**
 * Extension signup is a student. Does not convert an existing professor profile.
 */
export async function ensureStudent(): Promise<
  | { ok: true; profile: StudentProfile }
  | { ok: false; status: 401 | 403; error: string }
> {
  const { userId } = await auth();
  if (!userId) {
    return { ok: false, status: 401, error: "Sign in with the extension first." };
  }

  const db = getDb();
  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });

  if (existing) {
    const checked = asStudent(existing);
    if (!checked.ok) return checked;
    return { ok: true, profile: await refreshProfileName(checked.profile) };
  }

  const user = await currentUser();
  const inserted = await db
    .insert(profiles)
    .values({
      clerkUserId: userId,
      role: "student",
      name: displayName(user, "Student"),
    })
    .onConflictDoNothing({ target: profiles.clerkUserId })
    .returning();

  if (inserted[0]) {
    const checked = asStudent(inserted[0]);
    if (!checked.ok) return checked;
    return { ok: true, profile: checked.profile };
  }

  const raced = await db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });
  if (!raced) {
    return { ok: false, status: 401, error: "Could not create a student profile." };
  }
  const checked = asStudent(raced);
  if (!checked.ok) return checked;
  return { ok: true, profile: await refreshProfileName(checked.profile) };
}
