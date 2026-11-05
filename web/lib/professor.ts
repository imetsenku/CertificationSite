import { eq } from "drizzle-orm";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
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
  return user?.primaryEmailAddress?.emailAddress ?? "Professor";
}

/** Website signup is a professor. Creates the profile on first visit if needed. */
export async function ensureProfessor() {
  const { userId } = await auth();
  if (!userId) return null;

  const db = getDb();
  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });
  if (existing) return existing;

  const user = await currentUser();
  const inserted = await db
    .insert(profiles)
    .values({
      clerkUserId: userId,
      role: "professor",
      name: displayName(user),
    })
    .onConflictDoNothing({ target: profiles.clerkUserId })
    .returning();

  if (inserted[0]) return inserted[0];

  return db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });
}

/** Professor pages. Signed-out users go to sign-in. A student account gets no dashboard. */
export async function requireProfessor() {
  const profile = await ensureProfessor();
  if (!profile) redirect("/sign-in");
  if (profile.role !== "professor") return null;
  return profile;
}
