export type ClerkNameUser = {
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  primaryEmailAddress?: { emailAddress: string } | null;
};

/** First + last (or Clerk fullName). Null when Clerk only has an email. */
export function clerkPersonName(user: ClerkNameUser | null | undefined): string | null {
  const full = user?.fullName?.trim();
  if (full) return full;
  const parts = [user?.firstName, user?.lastName]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(" ")
    .trim();
  return parts || null;
}

export function hasPersonName(user: ClerkNameUser | null | undefined): boolean {
  return clerkPersonName(user) != null;
}

export function displayName(user: ClerkNameUser | null | undefined, fallback: string): string {
  return clerkPersonName(user) ?? user?.primaryEmailAddress?.emailAddress ?? fallback;
}
