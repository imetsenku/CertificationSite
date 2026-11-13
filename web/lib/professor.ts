import { eq } from "drizzle-orm";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { displayName } from "@/lib/clerk-name";
import { refreshProfileName } from "@/lib/profile-name";

/** Website signup is a professor. Creates the profile on first visit if needed. */
export async function ensureProfessor() {
  const { userId } = await auth();
  if (!userId) return null;

  const db = getDb();
  const existing = await db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });
  if (existing) return refreshProfileName(existing);

  const user = await currentUser();
  const inserted = await db
    .insert(profiles)
    .values({
      clerkUserId: userId,
      role: "professor",
      name: displayName(user, "Professor"),
    })
    .onConflictDoNothing({ target: profiles.clerkUserId })
    .returning();

  if (inserted[0]) return inserted[0];

  const raced = await db.query.profiles.findFirst({
    where: eq(profiles.clerkUserId, userId),
  });
  return raced ? refreshProfileName(raced) : raced;
}

/** Professor pages. Signed-out users go to sign-in. A student account gets no dashboard. */
export async function requireProfessor() {
  const profile = await ensureProfessor();
  if (!profile) redirect("/sign-in");
  if (profile.role !== "professor") return null;
  return profile;
}
