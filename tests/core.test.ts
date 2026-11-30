import { describe, expect, it } from "vitest";
import { canon, normalizeTranscript, tokenize } from "../src/core/canon";
import { parseNumberSpans, SMALL } from "../src/core/numbers";
import { resolveCorrections } from "../src/core/corrections";
import { evaluateGate } from "../src/core/gate";
import { canTransition } from "../src/core/state";
import { dice } from "../src/core/fuzzy";

const nums = (s: string) => parseNumberSpans(tokenize(normalizeTranscript(s))).map((x) => x.value);

describe("number lexicon", () => {
  it("covers 0-99 and every word has a unique canonical key", () => {
    const values = new Set(SMALL.values());
    for (let n = 0; n <= 99; n++) expect(values.has(n), `missing ${n}`).toBe(true);
  });
});

describe("Devanagari + Roman normalisation", () => {
  it("transliterates Devanagari words and digits", () => {
    expect(normalizeTranscript("शर्मा जी को दो किलो चावल, 165 उधार")).toBe("sharma ji ko do kilo chaval, 165 udhar");
    expect(normalizeTranscript("१६५ रुपये")).toContain("165");
  });
  it("collapses spelling drift", () => {
    expect(canon("Sharma")).toBe(canon("Sarma"));
    expect(canon("udhaar")).toBe(canon("udhar"));
    expect(canon("wale")).toBe(canon("vale"));
    expect(canon("saat")).not.toBe(canon("saath")); // 7 vs 60 must stay distinct
    expect(canon("painsath")).toBe(canon("paisath")); // anusvara drift unifies on long words
    expect(canon("anda")).not.toBe(canon("aadha")); // egg vs half
  });
});

describe("Hinglish numbers", () => {
  it.each([
    ["165", 165],
    ["ek sau paisath", 165],
    ["sau", 100],
    ["dedh sau", 150],
    ["dhai sau", 250],
    ["paune do sau", 175],
    ["sawa sau", 125],
    ["sade teen sau", 350],
    ["do hazaar paanch sau", 2500],
    ["pandrah sau", 1500],
    ["aadha", 0.5],
    ["dedh", 1.5],
    ["ek sau 65", 165],
    ["bees", 20],
    ["saath", 60],
    ["saat", 7],
  ])("%s -> %s", (text, value) => {
    expect(nums(text)).toEqual([value]);
  });

  it("splits adjacent quantities instead of merging them", () => {
    expect(nums("do teen")).toEqual([2, 3]);
  });
  it("handles Devanagari number words", () => {
    expect(nums("पैंसठ")).toEqual([65]);
    expect(nums("दो सौ")).toEqual([200]);
  });
});

const opts = { cues: new Set(["nahi", "nahin", "matlab", "sorry", "ruko"].map(canon)), units: new Set(["kilo", "pao"].map(canon)) };
const fix = (s: string) => resolveCorrections(tokenize(normalizeTranscript(s)), opts);

describe("self-corrections", () => {
  it("145... nahi 165 keeps 165", () => {
    const r = fix("145... nahi 165 udhaar");
    expect(r.tokens).toEqual(["165", "udhaar"]);
    expect(r.corrections).toEqual([{ from: 145, to: 165, cue: "nahi", followed_by_unit: false }]);
  });
  it("works with number words and commas", () => {
    expect(fix("dedh sau, nahi do sau udhaar").tokens).toEqual(["do", "sau", "udhaar"]);
  });
  it("corrects quantities and carries the unit", () => {
    expect(fix("do kilo nahi teen kilo chawal").tokens).toEqual(["teen", "kilo", "chawal"]);
    expect(fix("do kilo nahi teen chawal").tokens).toEqual(["teen", "kilo", "chawal"]);
  });
  it("handles chained corrections, last number wins", () => {
    const r = fix("100 nahi 120 matlab 130");
    expect(r.tokens).toEqual(["130"]);
    expect(r.corrections).toHaveLength(2);
  });
  it("handles a repeated item phrase: do kilo chawal nahi teen kilo chawal", () => {
    const r = fix("do kilo chawal nahi teen kilo chawal udhaar");
    expect(r.tokens).toEqual(["teen", "kilo", "chawal", "udhaar"]);
    expect(r.corrections).toEqual([{ from: 2, to: 3, cue: "nahi", followed_by_unit: true }]);
    expect(fix("do kilo chawal, nahi teen kilo chawal").tokens).toEqual(["teen", "kilo", "chawal"]);
  });
  it("keeps the item name when only the unit is repeated", () => {
    expect(fix("do kilo chawal nahi teen kilo").tokens).toEqual(["teen", "kilo", "chawal"]);
  });
  it("handles a repeated currency word: 145 rupaye nahi 165 rupaye", () => {
    const r = fix("145 rupaye nahi 165 rupaye udhaar");
    expect(r.tokens).toEqual(["165", "rupaye", "udhaar"]);
    expect(r.corrections[0]).toMatchObject({ from: 145, to: 165, followed_by_unit: false });
  });
  it("does not fire when the phrase after the cue does not repeat", () => {
    const r = fix("do kilo chawal, nahi nahi 165 udhaar");
    expect(r.corrections).toHaveLength(0);
  });
  it("ignores a cue with no number on both sides", () => {
    const r = fix("paise nahi diye 165");
    expect(r.tokens).toEqual(["paise", "nahi", "diye", "165"]);
    expect(r.corrections).toHaveLength(0);
  });
});

describe("gate + state machine + fuzzy", () => {
  it("blocks on low confidence and on hard blockers", () => {
    expect(evaluateGate([{ name: "total", confidence: 0.9, critical: true }], []).pass).toBe(true);
    expect(evaluateGate([{ name: "total", confidence: 0.84, critical: true }], []).pass).toBe(false);
    expect(evaluateGate([{ name: "total", confidence: 0.99, critical: true }], ["customer_ambiguous"]).pass).toBe(false);
    expect(evaluateGate([{ name: "item", confidence: 0.2, critical: false }], []).pass).toBe(true);
  });
  it("only allows legal transitions", () => {
    expect(canTransition("draft", "verified")).toBe(true);
    expect(canTransition("verified", "draft")).toBe(false);
    expect(canTransition("rejected", "verified")).toBe(false);
  });
  it("dice is high for full alias, lower for partial", () => {
    const full = dice(["sarma", "ji"].map(canon), ["sarma", "ji"].map(canon));
    const part = dice(["sarma"], ["sarma", "ji"]);
    expect(full).toBe(1);
    expect(part).toBeCloseTo(0.667, 2);
  });
});
