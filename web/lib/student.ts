import { eq } from "drizzle-orm";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";

function displayName(
  user: {
    fullName?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    primaryEmailAddress?: { emailAddress: string } | null;
  } | null,
) {
  const full = user?.fullName?.trim();
  if (full) return full;
  const parts = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
  if (parts) return parts;
  return user?.primaryEmailAddress?.emailAddress ?? "Student";
}

export type StudentProfile = typeof profiles.$inferSelect;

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
    if (existing.role !== "student") {
      return {
        ok: false,
        status: 403,
        error: "This account is a professor. Sign up as a student in the extension.",
      };
    }
    return { ok: true, profile: existing };
  }

  const user = await currentUser();
  const inserted = await db
    .insert(profiles)
    .values({
      clerkUserId: userId,
      role: "student",
      name: displayName(user),
    })
    .onConflictDoNothing({ target: profiles.clerkUserId })
    .returning();

  if (inserted[0]) {
    if (inserted[0].role !== "student") {
      return {
        ok: false,
        status: 403,
        error: "This account is a professor. Sign up as a student in the extension.",
      };
    }
    return { ok: true, profile: inserted[0] };
  }

  const raced = await db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });
  if (!raced) {
    return { ok: false, status: 401, error: "Could not create a student profile." };
  }
  if (raced.role !== "student") {
    return {
      ok: false,
      status: 403,
      error: "This account is a professor. Sign up as a student in the extension.",
    };
  }
  return { ok: true, profile: raced };
}
