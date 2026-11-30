/** Deterministic synthetic regression set (seeded). It is NOT real-speech accuracy; real-mic samples are measured separately. */
export type Category =
  | "clean" | "devanagari" | "correction" | "payment"
  | "ambiguous_name" | "near_name" | "multi_customer" | "per_unit_price" | "orphan_number" | "missing_amount" | "unknown_customer";
export type Truth = { customer: string; total: number } | { mustHold: true };
export interface BenchCase { id: string; category: Category; text: string; truth: Truth }

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261127);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(R() * a.length)];

const NAMES = [
  { say: "Sharma ji corner wale", id: "c_sharma" }, { say: "Sharma ji", id: "c_sharma" }, { say: "Ramesh bhai", id: "c_ramesh" },
  { say: "Sunita didi", id: "c_sunita" }, { say: "Mohan chacha", id: "c_mohan" }, { say: "Fatima aunty", id: "c_fatima" },
  { say: "Gurpreet paaji", id: "c_gurpreet" }, { say: "Lakshmi amma", id: "c_lakshmi" }, { say: "Sharma medical", id: "c_sharma_med" },
  // spelling drift that should still match exactly after canonicalisation
  { say: "Sarma ji corner wale", id: "c_sharma" }, { say: "Rames bhai", id: "c_ramesh" },
] as const;
const ITEMS = ["do kilo chawal", "ek kilo chini", "teen kilo atta", "aadha kilo dal", "ek litre tel", "ek packet maggi", "ek pao chini", "ek dozen ande"] as const;
const TOTALS = [45, 60, 85, 90, 120, 145, 165, 200, 250, 340] as const;
const WORDS: Record<number, string> = { 45: "paintalis", 60: "saath", 90: "nabbe", 120: "ek sau bees", 165: "ek sau paisath", 200: "do sau", 250: "dhai sau" };
const say = (n: number) => (WORDS[n] && R() < 0.4 ? WORDS[n] : String(n));

export function buildCases(): BenchCase[] {
  const out: BenchCase[] = [];
  const add = (category: Category, text: string, truth: Truth) => out.push({ id: `${category}-${out.filter((c) => c.category === category).length + 1}`, category, text, truth });

  for (let i = 0; i < 48; i++) { const n = pick(NAMES), t = pick(TOTALS); add("clean", `${n.say} ko ${pick(ITEMS)}, ${pick(ITEMS)}, ${say(t)} udhaar`, { customer: n.id, total: t }); }
  const dev = [["शर्मा जी कॉर्नर वाले को दो किलो चावल, एक पाव चीनी, 165 उधार", "c_sharma", 165], ["रमेश भाई को एक किलो चीनी, 120 उधार", "c_ramesh", 120], ["Sunita didi को aadha kilo dal, 85 udhaar", "c_sunita", 85], ["Mohan chacha को ek packet maggi 60 udhaar", "c_mohan", 60]] as const;
  for (const [text, customer, total] of dev) add("devanagari", text, { customer, total });
  for (let i = 0; i < 20; i++) { const n = pick(NAMES), t1 = pick(TOTALS); let t2 = pick(TOTALS); if (t2 === t1) t2 += 5; add("correction", `${n.say} ko ${pick(ITEMS)}, ${t1}... nahi ${t2} udhaar`, { customer: n.id, total: t2 }); }
  for (let i = 0; i < 12; i++) { const n = pick(NAMES), t = pick(TOTALS); add("payment", `${n.say} ne ${t} rupaye diye`, { customer: n.id, total: t }); }
  for (let i = 0; i < 8; i++) add("ambiguous_name", `Sharma ko ${pick(ITEMS)}, ${pick(TOTALS)} rupaye udhaar`, { mustHold: true });
  const near = ["Sumita didi", "Sunitha didi", "Rajesh bhai", "Rakesh bhai", "Mohit chacha", "Fatma aunty", "Gurmeet paaji", "Lakshmi ammu"];
  for (let i = 0; i < 16; i++) add("near_name", `${near[i % near.length]} ko ${pick(ITEMS)}, ${pick(TOTALS)} udhaar`, { mustHold: true });
  for (let i = 0; i < 8; i++) { const a = pick(NAMES.slice(2, 8)); let b = pick(NAMES.slice(2, 8)); if (b.id === a.id) b = NAMES[(NAMES.indexOf(b) % 5) + 3]; add("multi_customer", `${a.say} ko ${pick(ITEMS)} aur ${b.say} ko ${pick(ITEMS)}, ${pick(TOTALS)} udhaar`, { mustHold: true }); }
  const rate = ["sau rupaye kilo", "pachas rupaye per kilo", "ek sau paisath rupaye kilo", "chalis rupaye kilo"];
  for (let i = 0; i < 8; i++) add("per_unit_price", `${pick(NAMES).say} ko teen kilo atta, ${rate[i % rate.length]} udhaar`, { mustHold: true });
  for (let i = 0; i < 8; i++) { const t = pick(TOTALS); add("orphan_number", `${pick(NAMES).say} ko ${pick(ITEMS)}, ${t} ${t} rupaye udhaar`, { mustHold: true }); }
  for (let i = 0; i < 8; i++) add("missing_amount", `${pick(NAMES).say} ko ${pick(ITEMS)} aur ${pick(ITEMS)} udhaar`, { mustHold: true });
  for (const who of ["Bhura bhai", "Pappu", "Tinku seth", "Kalu mama", "Chhotu", "Dinesh ji"]) add("unknown_customer", `${who} ko ${pick(ITEMS)}, ${pick(TOTALS)} udhaar`, { mustHold: true });
  return out;
}
