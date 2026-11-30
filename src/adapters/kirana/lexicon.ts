import { canon } from "../../core/canon";
import type { Unit } from "./schema";

const set = (words: string[]) => new Set(words.map(canon));

export const UNITS = new Map<string, { unit: Unit; factor: number }>();
const addUnit = (unit: Unit, factor: number, words: string[]) =>
  words.forEach((w) => UNITS.set(canon(w), { unit, factor }));
addUnit("kg", 1, ["kilo", "kg", "kilogram", "kilu"]);
addUnit("g", 1, ["gram", "gm", "g", "gms"]);
addUnit("l", 1, ["litre", "liter", "ltr", "lit"]);
addUnit("ml", 1, ["ml"]);
addUnit("kg", 0.25, ["pao", "pav", "powa"]); // 1 pao = 250 g
addUnit("packet", 1, ["packet", "pkt", "pack"]);
addUnit("dozen", 1, ["dozen", "darjan", "darzan"]);
addUnit("carton", 1, ["peti", "carton", "box"]);
addUnit("pcs", 1, ["piece", "pcs", "pc", "nag"]);
export const UNIT_KEYS = new Set(UNITS.keys());

/** display name -> spoken variants (multi-word variants allowed) */
const ITEM_LIST: Array<[string, string[]]> = [
  ["Chawal", ["chawal", "chaawal", "rice"]],
  ["Chini", ["chini", "cheeni", "sugar"]],
  ["Atta", ["atta", "aata", "flour"]],
  ["Dal", ["dal", "daal"]],
  ["Tel", ["tel", "oil"]],
  ["Namak", ["namak", "salt"]],
  ["Chai patti", ["chai patti", "chai", "tea"]],
  ["Doodh", ["doodh", "dudh", "milk"]],
  ["Sabun", ["sabun", "soap"]],
  ["Biscuit", ["biscuit", "biscuits", "biskut"]],
  ["Maggi", ["maggi", "noodles"]],
  ["Haldi", ["haldi"]],
  ["Mirch", ["mirch", "mirchi"]],
  ["Jeera", ["jeera", "zeera"]],
  ["Ghee", ["ghee"]],
  ["Besan", ["besan"]],
  ["Sooji", ["sooji", "suji"]],
  ["Poha", ["poha"]],
  ["Gur", ["gur", "jaggery"]],
  ["Aloo", ["aloo", "potato"]],
  ["Pyaaz", ["pyaaz", "pyaz", "onion"]],
  ["Tamatar", ["tamatar", "tomato"]],
  ["Bread", ["bread"]],
  ["Ande", ["ande", "anda", "egg"]],
];
export const ITEMS = new Map<string, string>();
for (const [name, variants] of ITEM_LIST) {
  for (const v of variants) ITEMS.set(v.split(" ").map(canon).join(" "), name);
}

export function isItemStart(tokens: string[], i: number): boolean {
  const a = canon(tokens[i] ?? "");
  if (ITEMS.has(a)) return true;
  return tokens[i + 1] !== undefined && ITEMS.has(`${a} ${canon(tokens[i + 1])}`);
}

export const UDHAAR_WORDS = set(["udhaar", "udhar", "udhaari", "khata", "khaata", "baaki", "credit"]);
export const CASH_WORDS = set(["cash", "nakad", "naqad", "nakit"]);
export const UPI_WORDS = set(["upi", "gpay", "phonepe", "paytm"]);
export const PAYMENT_WORDS = new Set([...UDHAAR_WORDS, ...CASH_WORDS, ...UPI_WORDS]);
export const PAYMENT_VERBS = set(["diye", "diya", "jama", "chukaye", "chukaya", "paid", "wapas", "received"]);
export const MONEY_WORDS = set(["rupaye", "rupay", "rupaya", "rupees", "rupee", "rs", "rupiya"]);
export const TOTAL_MARKERS = set(["total", "kul", "bill"]);
export const PARTICLES = set(["ko", "ne", "se", "ka", "ke", "ki", "par", "pe"]);
export const CONNECTORS = set(["aur", "and", "tatha", "plus"]);
export const AUX_WORDS = set(["hai", "hua", "hoga", "ho", "hain", "likho", "likh", "dena", "de"]);
export const FILLERS = set(["haan", "accha", "achha", "suno", "arre", "are", "ok", "okay"]);
/** Words that signal a self-correction. Only act when a number sits on both sides. */
export const CUES = set(["nahi", "nahin", "nai", "matlab", "mtlb", "sorry", "ruko", "galat", "arey", "arre", "oops", "actually", "wait", "no"]);

/** Safety rails */
export const LARGE_AMOUNT = 20000;
