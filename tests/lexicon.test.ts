import { describe, expect, it } from "vitest";
import { NUMBER_KEYS } from "../src/core/numbers";
import * as L from "../src/adapters/kirana/lexicon";

/**
 * A word that canonicalises to a number key would be silently parsed as a number
 * (found the hard way: "ande" (eggs) vs "adhe" (half)). Every non-number lexicon is checked.
 */
describe("no lexicon word collides with a number word", () => {
  const groups: Record<string, Iterable<string>> = {
    items: [...L.ITEMS.keys()].flatMap((k) => k.split(" ")),
    units: L.UNITS.keys(),
    particles: L.PARTICLES,
    connectors: L.CONNECTORS,
    aux: L.AUX_WORDS,
    fillers: L.FILLERS,
    cues: L.CUES,
    payment: L.PAYMENT_WORDS,
    verbs: L.PAYMENT_VERBS,
    money: L.MONEY_WORDS,
    totals: L.TOTAL_MARKERS,
  };
  for (const [name, keys] of Object.entries(groups)) {
    it(name, () => {
      const hits = [...keys].filter((k) => NUMBER_KEYS.has(k));
      expect(hits).toEqual([]);
    });
  }
});
