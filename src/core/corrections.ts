import { canon } from "./canon";
import { parseNumberSpans } from "./numbers";

export interface Correction {
  from: number;
  to: number;
  cue: string;
  followed_by_unit: boolean;
}

const PAUSES = new Set(["…", ","]);

/**
 * Mid-sentence self-correction: "145... nahi 165" -> keeps 165, drops 145.
 * Works for amounts and quantities ("do kilo nahi teen kilo"). A cue with no number on both sides
 * is ignored, so "paise nahi diye" is untouched. The last number said wins.
 */
export function resolveCorrections(
  tokens: string[],
  opts: { cues: Set<string>; units: Set<string> },
): { tokens: string[]; corrections: Correction[] } {
  let cur = [...tokens];
  const corrections: Correction[] = [];

  for (let guard = 0; guard < 10; guard++) {
    const spans = parseNumberSpans(cur);
    let applied = false;

    for (let i = 0; i < cur.length && !applied; i++) {
      if (!opts.cues.has(canon(cur[i]))) continue;

      let runEnd = i + 1;
      while (runEnd < cur.length && (opts.cues.has(canon(cur[runEnd])) || PAUSES.has(cur[runEnd]))) runEnd++;
      const next = spans.find((s) => s.start === runEnd);
      if (!next) continue;

      let k = i;
      while (k > 0 && PAUSES.has(cur[k - 1])) k--;
      // Repeated phrase: "do kilo chawal nahi teen kilo chawal" / "145 rupaye nahi 165 rupaye".
      // Tokens between the old number and the cue (unit, item, currency) are repeated after the new number.
      const P = [...spans].reverse().find((s) => s.end < k && k - s.end <= 4);
      if (P) {
        const A = cur.slice(P.end, k).map(canon);
        const B = cur.slice(next.end, next.end + A.length).map(canon);
        let m = 0;
        while (m < A.length && m < B.length && A[m] === B[m]) m++;
        if (m > 0) {
          corrections.push({
            from: P.value,
            to: next.value,
            cue: cur[i],
            followed_by_unit: next.end < cur.length && opts.units.has(canon(cur[next.end])),
          });
          // keep new number + its repeated prefix; any part of the old phrase not repeated (e.g. the item name) follows
          cur = [...cur.slice(0, P.start), ...cur.slice(next.start, next.end + m), ...cur.slice(P.end + m, k), ...cur.slice(next.end + m)];
          applied = true;
          continue;
        }
      }

      let prev = spans.find((s) => s.end === k);
      let prevUnitIdx = -1;
      if (!prev && k > 0 && opts.units.has(canon(cur[k - 1]))) {
        prev = spans.find((s) => s.end === k - 1);
        if (prev) prevUnitIdx = k - 1;
      }
      if (!prev) continue;

      const nextHasUnit = next.end < cur.length && opts.units.has(canon(cur[next.end]));
      const carriedUnit = prevUnitIdx >= 0 && !nextHasUnit ? [cur[prevUnitIdx]] : [];
      corrections.push({
        from: prev.value,
        to: next.value,
        cue: cur[i],
        followed_by_unit: nextHasUnit || prevUnitIdx >= 0,
      });
      cur = [...cur.slice(0, prev.start), ...cur.slice(next.start, next.end), ...carriedUnit, ...cur.slice(next.end)];
      applied = true;
    }
    if (!applied) break;
  }
  return { tokens: cur, corrections };
}
