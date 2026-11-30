import { describe, expect, it, vi } from "vitest";
import { createDemoLedger, extractEntry, entryFromExtraction, interpretDraftReply, applyFieldEdit, ZaroEntrySchema, type LlmExtraction } from "../src/adapters/kirana";
import { parseUtterance, score } from "../src/server/parse";
import { callGemini, callGroq, makeLimiter, makeLlm, parseLlmJson } from "../src/server/llm";
import { commitNew, confirmLatest, editLatestField, loadSession, median, newSession, patchLatest, recordLatency, rejectLatest, routeUtterance, serializeSession, undoLast } from "../src/session/session";
import { parsePayParams } from "../src/lib/pay";

const now = () => new Date("2026-11-27T13:30:00.000Z");
let n = 0;
const ctx = () => ({ merchantId: "gupta_kirana", customers: Object.values(createDemoLedger().customers), now, newId: () => `m2_${n++}` });
const ex = (o: Partial<LlmExtraction>): LlmExtraction => ({ kind: "sale", customer_phrase: null, items: [], total: null, ...o });

describe("number grounding", () => {
  it("accepts numbers that were spoken and verifies a clean proposal", () => {
    const { entry, ungrounded } = entryFromExtraction(
      ex({ customer_phrase: "Ramesh bhai", items: [{ name: "chawal", qty: 2, unit: "kg", amount: null }, { name: "maggi", qty: 1, unit: "packet", amount: null }], total: 120 }),
      "Ramesh bhai ke naam par do kilo chawal aur ek packet maggi, total 120 udhaar likho", ctx());
    expect(ungrounded).toEqual([]);
    expect(entry.status).toBe("verified");
    expect(entry.customer.value).toBe("c_ramesh");
    expect(entry.total.value).toBe(120);
    expect(() => ZaroEntrySchema.parse(entry)).not.toThrow();
  });
  it("an invented total becomes null and the entry stays a draft", () => {
    const { entry, ungrounded } = entryFromExtraction(ex({ customer_phrase: "Ramesh bhai", total: 175 }), "Ramesh bhai ko ek kilo chini 165 udhaar", ctx());
    expect(ungrounded).toContain("total");
    expect(entry.total.value).toBeNull();
    expect(entry.status).toBe("draft");
    expect(entry.review_reasons).toContain("total_missing");
    expect(entry.total.note).toBe("number not found in transcript");
  });
  it("a quantity number cannot be passed off as the total", () => {
    const { entry } = entryFromExtraction(ex({ customer_phrase: "Mohan chacha", total: 2 }), "Mohan chacha ko 2 kilo chini udhaar", ctx());
    expect(entry.total.value).toBeNull();
  });
  it("a customer name that was not spoken is dropped, never guessed", () => {
    const { entry, ungrounded } = entryFromExtraction(ex({ customer_phrase: "Sunita didi", total: 100 }), "Ramesh bhai ko 100 udhaar", ctx());
    expect(ungrounded).toContain("customer");
    expect(entry.customer.value).toBeNull();
    expect(entry.status).toBe("draft");
  });
  it("ambiguity survives the LLM path", () => {
    const { entry } = entryFromExtraction(ex({ customer_phrase: "Sharma", total: 100 }), "Sharma ko 100 rupaye udhaar", ctx());
    expect(entry.review_reasons).toContain("customer_ambiguous");
  });
  it("pao is converted to 250 g and a bad quantity is nulled", () => {
    const ok = entryFromExtraction(ex({ customer_phrase: "Mohan", items: [{ name: "chini", qty: 1, unit: "pao", amount: null }], total: 40 }), "Mohan ko ek pao chini 40 udhaar", ctx());
    expect(ok.entry.items[0]).toMatchObject({ name: "Chini", qty: 0.25, unit: "kg", spoken_qty: "250 g" });
    const bad = entryFromExtraction(ex({ customer_phrase: "Mohan", items: [{ name: "chini", qty: 9, unit: "kg", amount: null }], total: 40 }), "Mohan ko ek kilo chini 40 udhaar", ctx());
    expect(bad.entry.items[0].qty).toBeNull();
  });
  it("payment mode comes from spoken words, not the model", () => {
    const { entry } = entryFromExtraction(ex({ customer_phrase: "Mohan", total: 50 }), "Mohan ko 50 rupaye likho", ctx());
    expect(entry.payment_type.value).toBe("unspecified");
    expect(entry.review_reasons).toContain("payment_type_missing");
  });
});

describe("parseUtterance fallback matrix", () => {
  const FREE = "udhaar likho Ramesh bhai ke naam 120";
  const good = ex({ customer_phrase: "Ramesh bhai", total: 120 });

  it("deterministic verified entries never call the LLM", async () => {
    const llm = vi.fn();
    const r = await parseUtterance("Ramesh bhai ne sau rupaye diye", ctx(), llm);
    expect(r.engine).toBe("deterministic");
    expect(llm).not.toHaveBeenCalled();
  });
  it("no key: draft stays deterministic with a reason", async () => {
    const r = await parseUtterance(FREE, ctx(), undefined);
    expect(r).toMatchObject({ engine: "deterministic", fallback_reason: "no_llm_key" });
    expect(r.entry.status).toBe("draft");
  });
  it("LLM rescues free-form speech when grounded", async () => {
    const r = await parseUtterance(FREE, ctx(), async () => good);
    expect(r.engine).toBe("llm_grounded");
    expect(r.entry.status).toBe("verified");
    expect(r.entry.customer.value).toBe("c_ramesh");
    expect(r.entry.total.value).toBe(120);
  });
  it.each([
    ["throws", async () => { throw new Error("groq_http_429"); }, "llm_error:groq_http_429"],
    ["times out", async () => { throw new Error("This operation was aborted"); }, "llm_error:This operation was aborted"],
  ])("LLM %s -> deterministic result, no throw", async (_n, llm, reason) => {
    const r = await parseUtterance(FREE, ctx(), llm as () => Promise<LlmExtraction>);
    expect(r.engine).toBe("deterministic");
    expect(r.fallback_reason).toBe(reason);
  });
  it("an LLM that invents a number cannot produce a verified entry", async () => {
    const r = await parseUtterance(FREE, ctx(), async () => ex({ customer_phrase: "Ramesh bhai", total: 999 }));
    expect(r.entry.status).toBe("draft");
    expect(r.entry.total.value).not.toBe(999); // the invented number never appears
    expect(r.engine).toBe("deterministic"); // the grounded LLM entry (total null) is worse, so it is not used
    expect(r.fallback_reason).toBe("ungrounded:total");
  });
  it("the LLM entry is used only when strictly better", () => {
    const d = extractEntry(FREE, ctx());
    const { entry } = entryFromExtraction(good, FREE, ctx());
    expect(score(entry)).toBeGreaterThan(score(d));
  });
  it("every sample works with zero keys and zero network", async () => {
    for (const t of ["Sharma ji corner wale ko do kilo chawal, ek pao chini, 165 udhaar", "Ramesh bhai ne sau rupaye diye"]) {
      const r = await parseUtterance(t, ctx(), undefined);
      expect(r.entry.status).toBe("verified");
      expect(r.fallback_reason).toBeUndefined();
    }
  });
});

describe("LLM adapters (mocked fetch; not tested against live APIs)", () => {
  const json = '{"kind":"sale","customer_phrase":"Ramesh bhai","items":[],"total":120}';
  const okFetch = (body: unknown) => vi.fn(async () => ({ ok: true, status: 200, json: async () => body }));

  it("Groq: request shape and response parsing", async () => {
    const f = okFetch({ choices: [{ message: { content: json } }] });
    const r = await callGroq("hello", "KEY", "m1", f, 1000);
    expect(r.total).toBe(120);
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer KEY");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: "m1", temperature: 0, response_format: { type: "json_object" } });
    expect(body.messages[1]).toEqual({ role: "user", content: "hello" });
  });
  it("Gemini: key in a header, never the URL", async () => {
    const f = okFetch({ candidates: [{ content: { parts: [{ text: "```json\n" + json + "\n```" }] } }] });
    const r = await callGemini("hello", "KEY", "g1", f, 1000);
    expect(r.customer_phrase).toBe("Ramesh bhai");
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).not.toContain("KEY");
    expect(init.headers["x-goog-api-key"]).toBe("KEY");
  });
  it("rejects malformed model output", () => {
    expect(() => parseLlmJson("not json")).toThrow();
    expect(() => parseLlmJson('{"kind":"nonsense"}')).toThrow();
  });
  it("HTTP errors surface as short codes", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }));
    await expect(callGroq("x", "K", "m", f, 1000)).rejects.toThrow("groq_http_429");
  });
  it("no keys -> undefined (fully deterministic)", () => {
    expect(makeLlm({})).toBeUndefined();
  });
  it("falls over from Groq to Gemini", async () => {
    const f = vi.fn(async (url: string) =>
      url.includes("groq") ? { ok: false, status: 500, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: json }] } }] }) });
    const llm = makeLlm({ GROQ_API_KEY: "a", GEMINI_API_KEY: "b" }, { fetchImpl: f, allow: () => true })!;
    expect((await llm("x")).total).toBe(120);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("rate limiter caps calls per window", () => {
    let t = 0;
    const allow = makeLimiter(2, 1000, () => t);
    expect([allow(), allow(), allow()]).toEqual([true, true, false]);
    t = 1500;
    expect(allow()).toBe(true);
  });
  it("rate-limited calls fail fast and the parse still returns", async () => {
    const llm = makeLlm({ GROQ_API_KEY: "a" }, { allow: () => false })!;
    const r = await parseUtterance("udhaar likho Ramesh bhai ke naam 120", ctx(), llm);
    expect(r.fallback_reason).toBe("llm_error:rate_limited");
    expect(r.entry.status).toBe("draft");
  });
});

describe("draft reply interpreter", () => {
  it.each([
    ["haan", "confirm"], ["haan sahi hai", "confirm"], ["ji haan", "confirm"], ["ok", "confirm"], ["हाँ", "confirm"],
    ["nahi", "reject"], ["nahi sab dobara", "reject"], ["cancel", "reject"],
    ["145 nahi 165", "other"], ["Total 85 hai", "other"], ["Sharma Medical", "other"], ["udhaar", "other"], ["", "other"],
  ])("%s -> %s", (t, want) => {
    expect(interpretDraftReply(t)).toBe(want);
  });
});

describe("tap-to-edit", () => {
  const draft = () => extractEntry("Mohan chacha ko ek kilo chini aur ek packet maggi udhaar", ctx());
  it("edits the total with confidence 1 and keeps the draft awaiting confirm", () => {
    const r = applyFieldEdit(draft(), { field: "total", value: 85 }, ctx());
    if (!r.ok) throw new Error(r.error);
    expect(r.entry.total).toMatchObject({ value: 85, confidence_score: 1, note: "edited by tap" });
    expect(r.entry.status).toBe("draft");
    expect(r.entry.review_reasons).toEqual([]);
  });
  it("rejects invalid input", () => {
    expect(applyFieldEdit(draft(), { field: "total", value: -5 }, ctx())).toEqual({ ok: false, error: "invalid_total" });
    expect(applyFieldEdit(draft(), { field: "customer", value: "nobody" }, ctx())).toEqual({ ok: false, error: "unknown_customer" });
  });
});

describe("session: commit, confirm, patch, undo, routing", () => {
  const SHARMA = "Sharma ji corner wale ko do kilo chawal, ek pao chini, 165 udhaar";
  const parse = (s: ReturnType<typeof newSession>, t: string) => extractEntry(t, { merchantId: s.ledger.merchant.id, customers: Object.values(s.ledger.customers), now, newId: () => `s_${n++}` });

  it("verified entry commits to the ledger; undo restores the customer exactly", () => {
    const s0 = newSession();
    const { session: s1, outcome } = commitNew(s0, parse(s0, SHARMA), now);
    expect(outcome).toMatchObject({ kind: "committed", balance_after: 485 });
    expect(s1.ledger.customers.c_sharma.balance).toBe(485);
    const { session: s2 } = undoLast(s1);
    expect(s2.ledger.customers.c_sharma).toEqual(s0.ledger.customers.c_sharma);
    expect(s2.ledger.entries).toHaveLength(0);
    expect(s2.rejected[0].status).toBe("rejected");
  });
  it("payment clears the balance and cancels the reminder", () => {
    const s0 = newSession();
    const { session: s1 } = commitNew(s0, parse(s0, "Ramesh bhai ne sau rupaye diye"), now);
    expect(s1.ledger.customers.c_ramesh).toMatchObject({ balance: 0, reminder: { scheduled: false, cancelled_reason: "paid" } });
  });
  it("draft -> voice patch -> haan -> committed", () => {
    let s = newSession();
    s = commitNew(s, parse(s, "Mohan chacha ko ek kilo chini aur ek packet maggi udhaar"), now).session;
    expect(s.drafts).toHaveLength(1);
    expect(routeUtterance(s, "Total 85 hai")).toEqual({ type: "patch" });
    s = patchLatest(s, "Total 85 hai", now).session;
    expect(s.drafts[0].total.value).toBe(85);
    expect(routeUtterance(s, "haan")).toEqual({ type: "confirm" });
    const r = confirmLatest(s, "voice", now);
    expect(r.outcome).toMatchObject({ kind: "committed", balance_after: 85 });
    expect(r.session.drafts).toHaveLength(0);
  });
  it("confirm is refused while the draft has unresolved reasons", () => {
    let s = newSession();
    s = commitNew(s, parse(s, "Sharma ko teen kilo atta, sau rupaye udhaar"), now).session;
    const r = confirmLatest(s, "tap", now);
    expect(r.outcome).toMatchObject({ kind: "error", error: "unresolved_review_reasons" });
    expect(r.session.drafts).toHaveLength(1);
  });
  it("tap-edit the customer then confirm", () => {
    let s = newSession();
    s = commitNew(s, parse(s, "Sharma ko teen kilo atta, sau rupaye udhaar"), now).session;
    s = editLatestField(s, { field: "customer", value: "c_sharma_med" }, now).session;
    const r = confirmLatest(s, "tap", now);
    expect(r.outcome.kind).toBe("committed");
    expect(r.session.ledger.customers.c_sharma_med.balance).toBe(100);
  });
  it("a whole new sentence while a draft is open creates a new entry; the draft stays queued", () => {
    let s = newSession();
    s = commitNew(s, parse(s, "Mohan chacha ko ek kilo chini aur ek packet maggi udhaar"), now).session;
    expect(routeUtterance(s, "Sunita didi ko aadha kilo dal, 40 udhaar")).toEqual({ type: "new" });
    expect(routeUtterance(s, "Ramesh bhai ne sau rupaye diye")).toEqual({ type: "new" });
  });
  it("reject removes the draft and keeps it for audit", () => {
    let s = newSession();
    s = commitNew(s, parse(s, "Mohan chacha ko ek kilo chini udhaar"), now).session;
    const r = rejectLatest(s, "voice", now);
    expect(r.session.drafts).toHaveLength(0);
    expect(r.session.rejected).toHaveLength(1);
  });
  it("duplicate warning fires on the same bill within 30 s", () => {
    let s = newSession();
    s = commitNew(s, parse(s, SHARMA), now).session;
    expect(commitNew(s, parse(s, SHARMA), now).outcome.duplicate).toBe(true);
  });
  it("persistence round-trips and corrupt storage resets safely", () => {
    let s = newSession();
    s = commitNew(s, parse(s, SHARMA), now).session;
    s = recordLatency(s, "voice", 2400);
    expect(loadSession(serializeSession(s)).ledger.customers.c_sharma.balance).toBe(485);
    expect(loadSession("{bad json").ledger.customers.c_sharma.balance).toBe(320);
    expect(loadSession(null).drafts).toEqual([]);
    const tampered = JSON.parse(serializeSession(s));
    tampered.ledger.entries[0].status = "banana";
    expect(loadSession(JSON.stringify(tampered)).ledger.entries).toEqual([]);
  });
  it("median of measured latencies", () => {
    expect(median([])).toBeNull();
    expect(median([300, 100, 200])).toBe(200);
    expect(median([100, 200])).toBe(150);
  });
});

describe("/pay parameter validation", () => {
  it("builds a upi:// URI only from valid parts", () => {
    const r = parsePayParams({ pa: "guptakirana@upi", pn: "Gupta Kirana", am: "165.00", tn: "Bill 1" });
    if (!r.ok) throw new Error(r.error);
    expect(r.uri.startsWith("upi://pay?")).toBe(true);
    expect(r.uri).toContain("am=165.00");
    expect(r.amount).toBe(165);
  });
  it.each([
    [{ pa: "javascript:alert(1)", am: "10" }], [{ pa: "a@b", am: "10" }], [{ pa: "x@upi", am: "0" }], [{ pa: "x@upi", am: "-5" }],
    [{ pa: "x@upi", am: "300000" }], [{ pa: "x@upi", am: "1e3" }], [{ pa: "x@upi" }], [{}],
  ])("rejects %j", (sp) => {
    expect(parsePayParams(sp as Record<string, string>).ok).toBe(false);
  });
  it("strips markup from the display name", () => {
    const r = parsePayParams({ pa: "shop@upi", pn: "<b>Evil</b>", am: "5" });
    expect(r.ok && r.name).toBe("bEvil/b");
  });
});
