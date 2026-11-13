import { eq } from "drizzle-orm";
import { currentUser } from "@clerk/nextjs/server";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { clerkPersonName } from "@/lib/clerk-name";

/** Copy Clerk first/last onto profiles.name when Clerk has a person name. */
export async function refreshProfileName<T extends { id: string; name: string }>(
  profile: T,
): Promise<T> {
  const person = clerkPersonName(await currentUser());
  if (!person || person === profile.name) return profile;

  const updated = await getDb()
    .update(profiles)
    .set({ name: person })
    .where(eq(profiles.id, profile.id))
    .returning();
  return (updated[0] as T | undefined) ?? profile;
}
