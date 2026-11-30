import { describe, expect, it } from "vitest";
import { buildReadback, confirmDraft, createDemoLedger, extractEntry, patchDraft, type Customer } from "../src/adapters/kirana";
import { runBenchmark } from "../benchmarks/run-eval";

const fixedNow = () => new Date("2026-11-28T12:00:00.000Z");

describe("Zero-Silent-Error Guards", () => {
  it("Name-Collision Guard: Ramesh vs Rajesh forces Voice Draft and Hindi disambiguation", () => {
    const base = createDemoLedger();
    const customers: Customer[] = [
      ...Object.values(base.customers),
      {
        id: "c_rajesh",
        name: "Rajesh",
        aliases: ["rajesh", "rajesh bhai"],
        phone: "910000000099",
        balance: 0,
        creditLimit: 1000,
        oldestDueDays: 0,
        reminder: { scheduled: false },
      },
    ];
    const entry = extractEntry("Ramesh bhai ko do kilo chawal, 150 udhaar", {
      merchantId: base.merchant.id,
      customers,
      now: fixedNow,
      newId: () => "g1",
    });
    expect(entry.status).toBe("draft");
    expect(entry.needs_review).toBe(true);
    expect(entry.review_reasons).toContain("customer_ambiguous");
    expect(buildReadback(entry, customers)).toBe("Ramesh Bhai ya Rajesh?");
    expect(confirmDraft(entry, "voice", fixedNow)).toEqual({ ok: false, error: "unresolved_review_reasons" });
  });

  it("Per-Unit Rate Guard: '150 rupaye kilo chawal' and '150 per kg' hold as Voice Draft", () => {
    const base = createDemoLedger();
    const customers = Object.values(base.customers);

    const e1 = extractEntry("Sharma ji corner wale ko 150 rupaye kilo chawal udhaar", {
      merchantId: base.merchant.id,
      customers,
      now: fixedNow,
      newId: () => "g2",
    });
    expect(e1.status).toBe("draft");
    expect(e1.total.value).toBeNull();
    expect(e1.review_reasons).toContain("per_unit_rate");
    expect(confirmDraft(e1, "tap", fixedNow)).toEqual({ ok: false, error: "unresolved_review_reasons" });

    const e2 = extractEntry("Mohan chacha ko 150 per kg chawal udhaar", {
      merchantId: base.merchant.id,
      customers,
      now: fixedNow,
      newId: () => "g3",
    });
    expect(e2.status).toBe("draft");
    expect(e2.total.value).toBeNull();
    expect(e2.review_reasons).toContain("per_unit_rate");

    // Patching the actual total resolves the per-unit rate blocker
    const patched = patchDraft(e2, "Total 300 hai", { customers, now: fixedNow });
    expect(patched.ok && patched.entry.total.value).toBe(300);
    expect(patched.ok && patched.entry.review_reasons).toEqual([]);
  });

  it("Multi-Customer Guard: two customers in one sentence holds as Voice Draft", () => {
    const base = createDemoLedger();
    const customers = Object.values(base.customers);
    const entry = extractEntry("Sharma ji corner wale ko do kilo chawal aur Mohan chacha ko ek kilo chini, 150 udhaar", {
      merchantId: base.merchant.id,
      customers,
      now: fixedNow,
      newId: () => "g4",
    });
    expect(entry.status).toBe("draft");
    expect(entry.needs_review).toBe(true);
    expect(entry.review_reasons).toContain("multi_customer");
    expect(entry.customer.value).toBeNull();
    expect(confirmDraft(entry, "tap", fixedNow)).toEqual({ ok: false, error: "unresolved_review_reasons" });
  });
});

describe("Overdue Credit-Limit Brake", () => {
  it("routes overdue (>30 days) udhaar to Voice Draft with exact Hindi risk alert", () => {
    const base = createDemoLedger();
    const customers = Object.values(base.customers).map((c) =>
      c.id === "c_sunita" ? { ...c, balance: 705, oldestDueDays: 45, creditLimit: 1000 } : c,
    );
    const entry = extractEntry("Sunita didi ko ek kilo chawal, 150 udhaar", {
      merchantId: base.merchant.id,
      customers,
      now: fixedNow,
      newId: () => "g5",
    });
    expect(entry.status).toBe("draft");
    expect(entry.needs_review).toBe(true);
    expect(entry.review_reasons).toContain("credit_limit_or_overdue");
    expect(buildReadback(entry, customers)).toBe(
      "Sunita Didi ke 705 rupaye 45 din se baaki hain. Phir bhi naya udhaar likhun?",
    );
    // Shopkeeper can explicitly confirm after hearing the risk alert
    const confirmed = confirmDraft(entry, "voice", fixedNow);
    expect(confirmed.ok).toBe(true);
  });

  it("routes udhaar exceeding creditLimit to Voice Draft", () => {
    const base = createDemoLedger();
    const customers = Object.values(base.customers);
    const entry = extractEntry("Sharma ji corner wale ko 800 rupaye udhaar", {
      merchantId: base.merchant.id,
      customers,
      now: fixedNow,
      newId: () => "g6",
    });
    expect(entry.status).toBe("draft");
    expect(entry.review_reasons).toContain("credit_limit_or_overdue");
  });
});

describe("Benchmark: Ungated vs. Zaro (100 Hinglish utterances)", () => {
  it("achieves 0 silent errors on Zaro while catching ungated errors", () => {
    const summary = runBenchmark();
    expect(summary.total_utterances).toBe(100);
    expect(summary.zaro_silent_errors).toBe(0);
    expect(summary.ungated_silent_errors).toBeGreaterThan(20);
  });
});
