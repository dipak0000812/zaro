/** Pre-action safety gate: nothing critical auto-commits below this confidence. */
export const COMMIT_THRESHOLD = 0.85;

export interface GateField {
  name: string;
  confidence: number;
  critical: boolean;
}
export interface GateResult {
  pass: boolean;
  low_fields: string[];
  min_confidence: number;
}

/**
 * `blockers` are hard stops (ambiguous customer, missing total...) that confidence alone cannot clear.
 * Only critical fields count toward the threshold.
 */
export function evaluateGate(
  fields: GateField[],
  blockers: string[],
  threshold: number = COMMIT_THRESHOLD,
): GateResult {
  const critical = fields.filter((f) => f.critical);
  const low = critical.filter((f) => f.confidence < threshold).map((f) => f.name);
  const min = critical.length ? Math.min(...critical.map((f) => f.confidence)) : 1;
  return {
    pass: blockers.length === 0 && low.length === 0,
    low_fields: low,
    min_confidence: Math.round(min * 100) / 100,
  };
}
