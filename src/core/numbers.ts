import { canon } from "./canon";

/**
 * Hinglish number grammar: digits, Hindi number words 0-99, sau/hazaar/lakh, and the fraction words
 * aadha (0.5) dedh (1.5) dhai (2.5) sawa (+0.25) paune (-0.25) sade (+0.5).
 *   "ek sau paisath" = 165      "dedh sau" = 150       "paune do sau" = 175
 *   "sawa sau" = 125            "sade teen sau" = 350  "do hazaar paanch sau" = 2500
 * Spelling drift is absorbed by canon(); the lexicon asserts there are no canonical collisions.
 */

const WORDS: Array<[number, string[]]> = [
  [0, ["shunya", "zero"]], [1, ["ek"]], [2, ["do"]], [3, ["teen", "tin"]], [4, ["char", "chaar"]],
  [5, ["paanch", "panch"]], [6, ["chhe", "chah", "chhah", "che"]], [7, ["saat", "sat"]], [8, ["aath", "ath"]],
  [9, ["nau"]], [10, ["das"]], [11, ["gyarah"]], [12, ["barah"]], [13, ["terah"]], [14, ["chaudah"]],
  [15, ["pandrah"]], [16, ["solah"]], [17, ["satrah"]], [18, ["atharah"]], [19, ["unnis", "unees"]],
  [20, ["bees"]], [21, ["ikkis"]], [22, ["baais"]], [23, ["teis"]], [24, ["chaubis"]],
  [25, ["pachchis", "pacchis"]], [26, ["chhabbis"]], [27, ["sattais"]], [28, ["atthais"]], [29, ["unatis", "untis"]],
  [30, ["tees"]], [31, ["ikatis"]], [32, ["battis"]], [33, ["taintis"]], [34, ["chauntis"]],
  [35, ["paintis"]], [36, ["chhattis"]], [37, ["saintis"]], [38, ["adtis", "artis"]], [39, ["untalis"]],
  [40, ["chalis"]], [41, ["iktalis"]], [42, ["bayalis"]], [43, ["taintalis"]], [44, ["chauvalis"]],
  [45, ["paintalis"]], [46, ["chhiyalis"]], [47, ["saintalis"]], [48, ["adtalis"]], [49, ["unchas"]],
  [50, ["pachas"]], [51, ["ikyavan"]], [52, ["bavan"]], [53, ["tirpan"]], [54, ["chauvan"]],
  [55, ["pachpan"]], [56, ["chhappan"]], [57, ["sattavan"]], [58, ["atthavan"]], [59, ["unsath"]],
  [60, ["saath", "sath"]], [61, ["iksath"]], [62, ["baasath"]], [63, ["tirsath"]], [64, ["chaunsath"]],
  [65, ["paisath"]], [66, ["chhiyasath"]], [67, ["sadsath"]], [68, ["adsath"]], [69, ["unhattar"]],
  [70, ["sattar"]], [71, ["ikhattar"]], [72, ["bahattar"]], [73, ["tihattar"]], [74, ["chauhattar"]],
  [75, ["pachattar"]], [76, ["chhihattar"]], [77, ["satahattar"]], [78, ["athahattar"]], [79, ["unyasi"]],
  [80, ["assi"]], [81, ["ikyasi"]], [82, ["bayasi"]], [83, ["tirasi"]], [84, ["chaurasi"]],
  [85, ["pachasi"]], [86, ["chhiyasi"]], [87, ["sattasi"]], [88, ["atthasi"]], [89, ["navasi"]],
  [90, ["nabbe"]], [91, ["ikyanve"]], [92, ["baanve"]], [93, ["tiranve"]], [94, ["chauranve"]],
  [95, ["pachanve"]], [96, ["chhiyanve"]], [97, ["sattanve"]], [98, ["atthanve"]], [99, ["ninyanve"]],
  // fraction words behave like small numbers: "dedh sau" = 150, "aadha kilo" = 0.5
  [0.5, ["aadha", "adha"]], [1.5, ["dedh", "derh"]], [2.5, ["dhai", "dhaai"]],
];

export const SMALL = new Map<string, number>();
for (const [value, spellings] of WORDS) {
  for (const w of spellings) {
    const key = canon(w);
    const existing = SMALL.get(key);
    if (existing !== undefined && existing !== value) {
      throw new Error(`number lexicon collision: "${w}" (${value}) vs ${existing} on key "${key}"`);
    }
    SMALL.set(key, value);
  }
}

type Mod = "sawa" | "sade" | "paune";
const MODS = new Map<string, Mod>([
  [canon("sawa"), "sawa"], [canon("sava"), "sawa"],
  [canon("sade"), "sade"], [canon("saade"), "sade"],
  [canon("paune"), "paune"], [canon("pauna"), "paune"],
]);
const SAU = canon("sau");
const BIG = new Map<string, number>([
  [canon("hazaar"), 1000], [canon("hazar"), 1000], [canon("hajar"), 1000],
  [canon("lakh"), 100000], [canon("lac"), 100000],
]);

/** Every canonical key the number grammar claims. Other lexicons must not collide with these (see tests). */
export const NUMBER_KEYS = new Set<string>([...SMALL.keys(), ...MODS.keys(), SAU, ...BIG.keys()]);

export interface NumberSpan {
  start: number;
  end: number; // exclusive
  value: number;
  form: "digit" | "word" | "mixed";
  confidence: number;
}

const isDigits = (t: string) => /^\d+(\.\d+)?$/.test(t);

function parseOne(tokens: string[], i: number): { end: number; value: number; form: NumberSpan["form"] } | null {
  let j = i;
  let mod: Mod | null = null;
  let modApplied = false;
  const m0 = MODS.get(canon(tokens[j]));
  if (m0) { mod = m0; j++; }
  const applyMod = (x: number) => {
    if (!mod || modApplied) return x;
    modApplied = true;
    return mod === "sawa" ? x + 0.25 : mod === "sade" ? x + 0.5 : x - 0.25;
  };

  let total = 0;
  let cur = 0;
  let lastSmall = false;
  let any = false;
  let digits = 0;
  let words = 0;

  while (j < tokens.length) {
    const t = tokens[j];
    if (isDigits(t)) {
      if (lastSmall) break;
      cur += parseFloat(t); lastSmall = true; digits++; any = true; j++; continue;
    }
    const c = canon(t);
    const small = SMALL.get(c);
    if (small !== undefined) {
      if (lastSmall) break;
      cur += small; lastSmall = true; words++; any = true; j++; continue;
    }
    if (c === SAU) {
      if (cur >= 100) break;
      cur = applyMod(cur === 0 ? 1 : cur) * 100;
      lastSmall = false; words++; any = true; j++; continue;
    }
    const big = BIG.get(c);
    if (big !== undefined) {
      total += applyMod(cur === 0 ? 1 : cur) * big;
      cur = 0; lastSmall = false; words++; any = true; j++; continue;
    }
    break;
  }

  if (!any) {
    if (!mod) return null;
    return { end: j, value: round2(applyMod(1)), form: "word" };
  }
  if (cur > 0) cur = applyMod(cur);
  const form = digits > 0 && words > 0 ? "mixed" : digits > 0 ? "digit" : "word";
  return { end: j, value: round2(total + cur), form };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const FORM_CONFIDENCE = { digit: 0.97, mixed: 0.93, word: 0.9 } as const;

/** Find every number phrase in a token stream, left to right, non-overlapping. */
export function parseNumberSpans(tokens: string[]): NumberSpan[] {
  const spans: NumberSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const r = parseOne(tokens, i);
    if (r && r.end > i) {
      spans.push({ start: i, end: r.end, value: r.value, form: r.form, confidence: FORM_CONFIDENCE[r.form] });
      i = r.end;
    } else {
      i++;
    }
  }
  return spans;
}
