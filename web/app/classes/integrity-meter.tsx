import type { IntegrityResult } from "@/lib/integrity";

export function IntegrityMeter({ result }: { result: IntegrityResult }) {
  if (result.score == null || result.band == null) {
    return (
      <span className="integrity none" title={result.title}>
        —
      </span>
    );
  }

  return (
    <div className={`integrity ${result.band}`} title={result.title}>
      <div
        className="integrity-bar"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={result.score}
        aria-label={`Integrity ${result.score}, ${result.bandLabel}`}
      >
        <span style={{ width: `${result.score}%` }} />
      </div>
      <span className={result.band === "risk" ? "mono flag" : "mono"}>{result.score}</span>
    </div>
  );
}
