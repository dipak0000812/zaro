/** Levenshtein distance (small strings only: names, alias tokens). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 1 = identical, 0 = nothing in common. Inputs should already be canonical forms. */
export function sim(a: string, b: string): number {
  const m = Math.max(a.length, b.length);
  return m === 0 ? 1 : 1 - levenshtein(a, b) / m;
}

/**
 * Fuzzy token-set Dice coefficient. Order-insensitive, tolerant to spelling drift.
 * "sharma" vs ["sharma","ji"] = 0.67, vs ["sharma","ji","corner","wale"] spoken in full = 1.0
 */
export function dice(a: string[], b: string[], threshold = 0.8): number {
  if (!a.length || !b.length) return 0;
  const used = new Set<number>();
  let sum = 0;
  for (const x of a) {
    let best = -1;
    let bestSim = 0;
    b.forEach((y, j) => {
      if (used.has(j)) return;
      const s = sim(x, y);
      if (s > bestSim) {
        bestSim = s;
        best = j;
      }
    });
    if (best >= 0 && bestSim >= threshold) {
      used.add(best);
      sum += bestSim;
    }
  }
  return (2 * sum) / (a.length + b.length);
}
