import { describe, expect, it } from "vitest";
import {
  ZaroEntrySchema, applyEntry, buildReadback, buildReceipt, confirmDraft, createDemoLedger, extractEntry,
  isLikelyDuplicate, patchDraft, rejectEntry, SAMPLE_UTTERANCES, type LedgerState, type ZaroEntry,
} from "../src/adapters/kirana";

const fixedNow = () => new Date("2026-11-27T13:30:00.000Z");
let n = 0;
const run = (text: string, state: LedgerState = createDemoLedger()) => {
  const entry = extractEntry(text, { merchantId: state.merchant.id, customers: Object.values(state.customers), now: fixedNow, newId: () => `t${n++}` });
  return { entry, state, customers: Object.values(state.customers) };
};
const sample = (id: string) => SAMPLE_UTTERANCES.find((s) => s.id === id)!.transcript;

describe("every sample produces a schema-valid entry with a full audit trail", () => {
  it.each(SAMPLE_UTTERANCES.map((s) => [s.id, s.transcript, s.expect]))("%s", (_id, text, expected) => {
    const { entry } = run(text as string);
    expect(() => ZaroEntrySchema.parse(entry)).not.toThrow();
    expect(entry.status).toBe(expected);
    expect(entry.audit_trail.map((e) => e.step)).toEqual([
      "capture", "normalize", ...(entry.corrections_applied.length ? ["corrections"] : []), "parse", "match", "gate",
    ]);
    expect(entry.audit_trail[0].data?.raw).toBe(text);
  });
});

describe("1. clean udhaar commits at high confidence", () => {
  const { entry, state } = run(sample("clean_credit"));
  it("extracts customer, itemised qty (pao = 250 g), total, mode", () => {
    expect(entry.status).toBe("verified");
    expect(entry.customer.value).toBe("c_sharma");
    expect(entry.items.map((i) => [i.name, i.qty, i.unit, i.spoken_qty, i.amount])).toEqual([
      ["Chawal", 2, "kg", "do kilo", null],
      ["Chini", 0.25, "kg", "ek pao", null],
    ]);
    expect(entry.total.value).toBe(165);
    expect(entry.payment_type.value).toBe("udhaar");
    expect(entry.review_reasons).toEqual([]);
    expect(entry.min_confidence).toBeGreaterThanOrEqual(0.85);
  });
  it("unpriced items never trigger a math mismatch", () => {
    expect(entry.review_reasons).not.toContain("item_sum_mismatch");
  });
  it("mutates the ledger: balance 320 -> 485, reminder scheduled", () => {
    const r = applyEntry(state, entry);
    expect(r.ok && r.customer.balance).toBe(485);
    expect(r.ok && r.customer.reminder.scheduled).toBe(true);
  });
  it("builds a WhatsApp receipt with an https pay link and a UPI URI", () => {
    const r = applyEntry(state, entry);
    if (!r.ok) throw new Error("apply failed");
    const rc = buildReceipt(entry, r.customer, state.merchant, r.customer.balance, { payPageBase: "https://zaro.example" });
    expect(rc.text).toContain("• Chawal — 2 kg");
    expect(rc.text).toContain("• Chini — 250 g");
    expect(rc.text).toContain("Total: ₹165 (udhaar)");
    expect(rc.text).toContain("Kul baaki: ₹485");
    expect(rc.upi_uri).toContain("upi://pay?pa=guptakirana%40upi");
    expect(rc.upi_uri).toContain("am=165.00");
    const u = new URL(rc.whatsapp_url);
    expect(u.hostname).toBe("wa.me");
    expect(u.pathname).toBe("/910000000001");
    expect(u.searchParams.get("text")).toBe(rc.text);
    expect(rc.pay_page_url).toMatch(/^https:\/\/zaro\.example\/pay\?pa=/);
  });
  it("reads back the whole line", () => {
    expect(buildReadback(entry, Object.values(state.customers))).toBe(
      "Sharma Ji Corner Wale, do kilo Chawal, ek pao Chini, total 165 rupaye udhaar. Sahi hai?",
    );
  });
});

describe("2. mid-sentence self-correction (145... nahi 165)", () => {
  const { entry } = run(sample("self_correction"));
  it("keeps the last number and records the correction", () => {
    expect(entry.total.value).toBe(165);
    expect(entry.corrections_applied).toEqual([{ applies_to: "amount", from: 145, to: 165, cue: "nahi" }]);
    expect(entry.total.note).toBe("self-corrected 145 -> 165");
    expect(entry.status).toBe("verified");
    expect(entry.customer.value).toBe("c_sunita");
    expect(entry.items.map((i) => [i.name, i.qty, i.unit])).toEqual([["Dal", 0.5, "kg"], ["Tel", 1, "l"]]);
  });
  it("logs the correction in the audit trail", () => {
    expect(entry.audit_trail.some((e) => e.step === "corrections")).toBe(true);
  });
});

describe("3. ambiguous name never guesses", () => {
  const { entry, state, customers } = run(sample("ambiguous_name"));
  it("holds a draft with both candidates and no customer", () => {
    expect(entry.status).toBe("draft");
    expect(entry.customer.value).toBeNull();
    expect(entry.review_reasons).toEqual(["customer_ambiguous"]);
    expect(entry.customer_candidates.map((c) => c.id).sort()).toEqual(["c_sharma", "c_sharma_med"]);
    expect(entry.total.value).toBe(100);
  });
  it("asks the two-name question aloud", () => {
    expect(buildReadback(entry, customers)).toBe("Sharma Ji Corner Wale ya Sharma Medical?");
  });
  it("cannot be confirmed until resolved; a one-word voice patch resolves it", () => {
    expect(confirmDraft(entry, "voice")).toEqual({ ok: false, error: "unresolved_review_reasons" });
    const p = patchDraft(entry, "Sharma Medical", { customers, now: fixedNow });
    if (!p.ok) throw new Error(p.error);
    expect(p.changed).toEqual(["customer"]);
    expect(p.entry.customer.value).toBe("c_sharma_med");
    expect(p.entry.status).toBe("draft"); // still awaits "haan"
    expect(p.entry.review_reasons).toEqual([]);
    const c = confirmDraft(p.entry, "voice", fixedNow);
    if (!c.ok) throw new Error(c.error);
    const r = applyEntry(state, c.entry);
    expect(r.ok && r.customer.balance).toBe(100); // Sharma Medical started at 0
  });
  it("the first Sharma is not touched by the patch", () => {
    const p = patchDraft(entry, "Sharma ji", { customers, now: fixedNow });
    expect(p.ok && p.entry.customer.value).toBe("c_sharma");
  });
});

describe("4. missing amount is never guessed", () => {
  const { entry, customers } = run(sample("missing_amount"));
  it("is a draft with a null total and null item prices", () => {
    expect(entry.status).toBe("draft");
    expect(entry.customer.value).toBe("c_mohan");
    expect(entry.total.value).toBeNull();
    expect(entry.total.needs_review).toBe(true);
    expect(entry.items.map((i) => [i.name, i.qty, i.unit, i.amount])).toEqual([
      ["Chini", 1, "kg", null],
      ["Maggi", 1, "packet", null],
    ]);
    expect(entry.review_reasons).toEqual(["total_missing"]);
  });
  it("asks one short question; speaking only the fix patches the same draft", () => {
    expect(buildReadback(entry, customers)).toBe("Total kitna hua?");
    const p = patchDraft(entry, "Total 85 hai", { customers, now: fixedNow });
    if (!p.ok) throw new Error(p.error);
    expect(p.entry.id).toBe(entry.id); // patched, not duplicated
    expect(p.entry.total.value).toBe(85);
    expect(p.entry.review_reasons).toEqual([]);
    expect(buildReadback(p.entry, customers)).toContain("total 85 rupaye udhaar. Sahi hai?");
    expect(p.entry.audit_trail.at(-2)?.step).toBe("patch");
  });
  it("a patch with a self-correction also works", () => {
    const p = patchDraft(entry, "80 nahi 85", { customers, now: fixedNow });
    expect(p.ok && p.entry.total.value).toBe(85);
  });
  it("a quantity is not mistaken for the total", () => {
    expect(patchDraft(entry, "do kilo", { customers, now: fixedNow })).toEqual({ ok: false, error: "nothing_to_patch" });
  });
});

describe("5. payment received cancels the reminder", () => {
  const { entry, state } = run(sample("payment_received"));
  it("is a verified payment of 100 from Ramesh, mode honestly unspecified", () => {
    expect(entry.kind).toBe("payment");
    expect(entry.status).toBe("verified");
    expect(entry.customer.value).toBe("c_ramesh");
    expect(entry.total.value).toBe(100);
    expect(entry.payment_type.value).toBe("unspecified");
    expect(entry.items).toEqual([]);
  });
  it("balance 100 -> 0 and the scheduled reminder is cancelled as paid", () => {
    expect(state.customers.c_ramesh.reminder.scheduled).toBe(true);
    const r = applyEntry(state, entry);
    expect(r.ok && r.customer.balance).toBe(0);
    expect(r.ok && r.customer.reminder).toEqual({ scheduled: false, cancelled_reason: "paid" });
  });
  it("a partial payment keeps the reminder alive", () => {
    const { entry: e, state: s } = run("Sunita didi ne sau rupaye diye");
    const r = applyEntry(s, e);
    expect(r.ok && r.customer.balance).toBe(440);
    expect(r.ok && r.customer.reminder.scheduled).toBe(true);
  });
  it("overpaying is held for review instead of silently making a negative balance", () => {
    const { entry: e } = run("Ramesh bhai ne paanch sau rupaye diye");
    expect(e.status).toBe("draft");
    expect(e.review_reasons).toEqual(["payment_exceeds_balance"]);
  });
  it("...but a genuine advance can be confirmed with an explicit, audited yes", () => {
    const { entry: e, state } = run("Ramesh bhai ne paanch sau rupaye diye");
    const c = confirmDraft(e, "voice", fixedNow);
    if (!c.ok) throw new Error(c.error);
    expect(c.entry.audit_trail.at(-1)?.detail).toBe("confirmed by voice, acknowledged: payment_exceeds_balance");
    const r = applyEntry(state, c.entry);
    expect(r.ok && r.customer.balance).toBe(-400); // 100 owed, 500 paid: shop holds 400 advance
  });
  it("an unusually large sale is confirmable, a missing total is not", () => {
    const big = run("Mohan chacha ko ek kilo chini pachas hazaar udhaar").entry;
    expect(confirmDraft(big, "tap", fixedNow).ok).toBe(true);
    const missing = run("Mohan chacha ko ek kilo chini udhaar").entry;
    expect(confirmDraft(missing, "tap", fixedNow)).toEqual({ ok: false, error: "unresolved_review_reasons" });
  });
});

describe("Devanagari transcripts (what hi-IN speech recognition often returns)", () => {
  it("parses the same entry as the Roman version", () => {
    const { entry } = run("शर्मा जी कॉर्नर वाले को दो किलो चावल, एक पाव चीनी, 165 उधार");
    expect(entry.status).toBe("verified");
    expect(entry.customer.value).toBe("c_sharma");
    expect(entry.items.map((i) => [i.name, i.qty, i.unit])).toEqual([["Chawal", 2, "kg"], ["Chini", 0.25, "kg"]]);
    expect(entry.total.value).toBe(165);
    expect(entry.payment_type.value).toBe("udhaar");
    expect(entry.normalized_transcript).toContain("sharma ji");
  });
  it("mixed script and Devanagari digits", () => {
    const { entry } = run("Ramesh bhai को ek kilo चीनी, १२० udhaar");
    expect(entry.customer.value).toBe("c_ramesh");
    expect(entry.total.value).toBe(120);
  });
});

describe("number words and priced items", () => {
  it("spoken number words total: ek sau paisath", () => {
    const { entry } = run("Mohan chacha ko ek kilo chini ek sau paisath rupaye udhaar");
    expect(entry.total.value).toBe(165);
    expect(entry.status).toBe("verified");
  });
  it("derives the total when every item price is spoken", () => {
    const { entry } = run("Mohan chacha ko ek kilo chini 45 rupaye, ek packet maggi 14 rupaye udhaar");
    expect(entry.items.map((i) => i.amount)).toEqual([45, 14]);
    expect(entry.total.value).toBe(59);
    expect(entry.total.note).toBe("derived from spoken item prices");
    expect(entry.status).toBe("verified");
  });
  it("flags a mismatch only when prices ARE spoken and disagree with the total", () => {
    const { entry } = run("Mohan chacha ko ek kilo chini 45 rupaye, ek packet maggi 14 rupaye, total 70 udhaar");
    expect(entry.review_reasons).toEqual(["item_sum_mismatch"]);
    expect(entry.status).toBe("draft");
  });
  it("partial pricing is fine while the sum does not exceed the total", () => {
    const { entry } = run("Mohan chacha ko ek kilo chini 45 rupaye, ek packet maggi, total 70 udhaar");
    expect(entry.review_reasons).toEqual([]);
    expect(entry.items.map((i) => i.amount)).toEqual([45, null]);
  });
  it("an unusually large total is held (a misheard 'sau' vs 'hazaar')", () => {
    const { entry } = run("Mohan chacha ko ek kilo chini pachas hazaar udhaar");
    expect(entry.review_reasons).toContain("amount_unusually_large");
  });
  it("a cash sale is itemised but leaves the balance alone", () => {
    const { entry, state } = run("Mohan chacha ko ek kilo chini 50 cash");
    expect(entry.payment_type.value).toBe("cash");
    const r = applyEntry(state, entry);
    expect(r.ok && r.customer.balance).toBe(0);
  });
  it("udhaar-or-cash not stated -> asks", () => {
    const { entry, customers } = run("Mohan chacha ko ek kilo chini 50 rupaye");
    expect(entry.review_reasons).toEqual(["payment_type_missing"]);
    expect(buildReadback(entry, customers)).toBe("Udhaar hai ya cash?");
    const p = patchDraft(entry, "udhaar", { customers, now: fixedNow });
    expect(p.ok && p.entry.payment_type.value).toBe("udhaar");
  });
});

describe("regressions found by probing", () => {
  it("'ande' (eggs) is an item, not the number 0.5", () => {
    const { entry } = run("Ramesh ko ek dozen ande, saath rupaye udhaar");
    expect(entry.items.map((i) => [i.name, i.qty, i.unit, i.amount])).toEqual([["Ande", 1, "dozen", null]]);
    expect(entry.total.value).toBe(60);
  });
  it("singular 'anda' is also an item", () => {
    const { entry } = run("Ramesh ko ek anda, paanch rupaye cash");
    expect(entry.items[0].name).toBe("Ande");
    expect(entry.total.value).toBe(5);
  });
  it("a repeated item phrase is a correction, not two items", () => {
    const { entry } = run("Sunita ko do kilo chawal nahi teen kilo chawal, 120 udhaar");
    expect(entry.items.map((i) => [i.name, i.qty, i.unit])).toEqual([["Chawal", 3, "kg"]]);
    expect(entry.corrections_applied).toEqual([{ applies_to: "quantity", from: 2, to: 3, cue: "nahi" }]);
    expect(entry.total.value).toBe(120);
  });
  it("a corrected currency phrase leaves a single total", () => {
    const { entry } = run("Mohan chacha ko ek kilo chini 145 rupaye nahi 165 rupaye udhaar");
    expect(entry.total.value).toBe(165);
    expect(entry.corrections_applied).toEqual([{ applies_to: "amount", from: 145, to: 165, cue: "nahi" }]);
  });
  it("amount spoken before the name is held, not guessed", () => {
    const { entry } = run("150 udhaar Mohan chacha");
    expect(entry.status).toBe("draft");
  });
});

describe("robustness", () => {
  it("unknown customer -> draft, no guess", () => {
    const { entry } = run("Bhura bhai ko ek kilo chini 50 udhaar");
    expect(entry.customer.value).toBeNull();
    expect(entry.review_reasons).toContain("customer_unknown");
  });
  it("garbage / empty input never throws and never commits", () => {
    for (const t of ["", "   ", "hmm", "ok ok ok", "..."]) {
      const { entry } = run(t);
      expect(entry.status).toBe("draft");
      expect(() => ZaroEntrySchema.parse(entry)).not.toThrow();
    }
  });
  it("confirm / reject honour the state machine", () => {
    const { entry } = run(sample("clean_credit"));
    expect(confirmDraft(entry, "tap")).toEqual({ ok: false, error: "illegal_transition:verified->verified" });
    const rej = rejectEntry(entry, "tap", fixedNow);
    expect(rej.ok && rej.entry.status).toBe("rejected");
    expect(rej.ok && confirmDraft(rej.entry, "tap")).toEqual({ ok: false, error: "illegal_transition:rejected->verified" });
  });
  it("only verified entries mutate the ledger, and never twice", () => {
    const { entry: draft, state } = run(sample("missing_amount"));
    expect(applyEntry(state, draft)).toEqual({ ok: false, error: "entry_not_verified" });
    const { entry } = run(sample("clean_credit"), state);
    const first = applyEntry(state, entry);
    if (!first.ok) throw new Error("x");
    expect(applyEntry(first.state, entry)).toEqual({ ok: false, error: "already_applied" });
  });
  it("flags the same bill logged twice within 30 seconds", () => {
    const { entry, state } = run(sample("clean_credit"));
    const first = applyEntry(state, entry);
    if (!first.ok) throw new Error("x");
    const again: ZaroEntry = { ...entry, id: "dup" };
    expect(isLikelyDuplicate(first.state, again)).toBe(true);
    expect(isLikelyDuplicate(first.state, { ...again, created_at: "2026-11-27T13:31:00.000Z" })).toBe(false);
  });
});
