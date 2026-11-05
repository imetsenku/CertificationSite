const MIN_HOURS = 1;
const MAX_HOURS = 400;

export function parseEstimatedHours(raw: unknown) {
  const text = String(raw ?? "").trim();
  if (!/^\d+$/.test(text)) {
    return { ok: false as const, error: "Enter the recommended hours as a whole number." };
  }
  const hours = Number(text);
  if (!Number.isInteger(hours) || hours < MIN_HOURS || hours > MAX_HOURS) {
    return {
      ok: false as const,
      error: "Use a whole number of hours between 1 and 400.",
    };
  }
  return { ok: true as const, hours };
}

/** +10 at each 20% of estimated hours, capped at +50. Idle does not count — only credited seconds. */
export function timeTowardEstimateBonus(input: {
  activeSeconds: number;
  estimatedHours: number | null | undefined;
}) {
  if (input.estimatedHours == null || input.estimatedHours <= 0) return 0;
  const progress = Math.max(0, input.activeSeconds) / (input.estimatedHours * 3600);
  return 10 * Math.min(5, Math.floor(progress / 0.2 + Number.EPSILON));
}
