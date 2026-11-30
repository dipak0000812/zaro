import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { createDemoLedger, extractEntry } from "../../src/adapters/kirana";
import { canon, normalizeTranscript, tokenize } from "../../src/core/canon";
import { dice } from "../../src/core/fuzzy";
import { parseNumberSpans } from "../../src/core/numbers";
import { buildCases, type BenchCase, type Category } from "./cases";

type Verdict = "correct" | "held" | "silent_wrong";
const customers = Object.values(createDemoLedger().customers);

function judge(commit: { customer: string | null; total: number | null } | null, truth: BenchCase["truth"]): Verdict {
  if (!commit) return "held";
  if ("mustHold" in truth) return "silent_wrong";
  return commit.customer === truth.customer && commit.total === truth.total ? "correct" : "silent_wrong";
}

/** Deliberately simple, generous baseline: same normaliser and number parser, takes the best fuzzy customer and the LAST number, no checks. Not any real product. */
function naive(text: string) {
  const tokens = tokenize(normalizeTranscript(text)).filter((t) => /[a-z0-9]/.test(t));
  const heard = tokens.map(canon);
  let best: { id: string; s: number } | null = null;
  for (const c of customers) for (const a of c.aliases) {
    const s = dice(tokenize(a).map(canon), heard);
    if (!best || s > best.s) best = { id: c.id, s };
  }
  const spans = parseNumberSpans(tokens);
  if (!best || best.s < 0.3 || spans.length === 0) return null;
  return { customer: best.id, total: spans[spans.length - 1].value };
}

export function runBench() {
  const cases = buildCases();
  const cats = [...new Set(cases.map((c) => c.category))] as Category[];
  const rows = cats.map((cat) => {
    const cs = cases.filter((c) => c.category === cat);
    const z = { correct: 0, held: 0, silent_wrong: 0 }, b = { correct: 0, held: 0, silent_wrong: 0 };
    for (const c of cs) {
      const e = extractEntry(c.text, { merchantId: "bench", customers, now: () => new Date("2026-01-01"), newId: () => "b" });
      z[judge(e.status === "verified" ? { customer: e.customer.value, total: e.total.value } : null, c.truth)]++;
      b[judge(naive(c.text), c.truth)]++;
    }
    return { cat, n: cs.length, zaro: z, baseline: b };
  });
  const sum = (k: "zaro" | "baseline", f: Verdict) => rows.reduce((a, r) => a + r[k][f], 0);
  const silent = cases.filter((c) => {
    const e = extractEntry(c.text, { merchantId: "bench", customers, now: () => new Date("2026-01-01"), newId: () => "b" });
    return judge(e.status === "verified" ? { customer: e.customer.value, total: e.total.value } : null, c.truth) === "silent_wrong";
  });
  return { n: cases.length, rows, totals: { zaro: { correct: sum("zaro", "correct"), held: sum("zaro", "held"), silent_wrong: sum("zaro", "silent_wrong") }, baseline: { correct: sum("baseline", "correct"), held: sum("baseline", "held"), silent_wrong: sum("baseline", "silent_wrong") } }, silentExamples: silent.map((c) => `${c.id}: ${c.text}`) };
}

describe("silent-error benchmark (synthetic regression set)", () => {
  const r = runBench();
  it("prints the table", () => {
    console.log("BENCH_JSON " + JSON.stringify({ n: r.n, totals: r.totals, rows: r.rows.map((x) => [x.cat, x.n, x.zaro.silent_wrong, x.baseline.silent_wrong]), silentExamples: r.silentExamples.slice(0, 40) }));
    if (process.env.BENCH_WRITE) writeFileSync("docs/benchmark.json", JSON.stringify(r, null, 2));
  });
  it("Zaro never silently books a wrong customer or amount", () => {
    if (process.env.BENCH_ASSERT === "0") return;
    expect(r.totals.zaro.silent_wrong, r.silentExamples.join("\n")).toBe(0);
  });
});
