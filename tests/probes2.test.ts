import { describe, expect, it } from "vitest";
import { createDemoLedger, extractEntry, type Customer } from "../src/adapters/kirana";

const fixedNow = () => new Date("2026-11-28T12:00:00.000Z");

function getProbeContext() {
  const base = createDemoLedger();
  const ram: Customer = {
    id: "c_ram",
    name: "Ram",
    aliases: ["ram", "ram ji"],
    phone: "910000000010",
    balance: 1000,
    creditLimit: 2000,
    oldestDueDays: 0,
    reminder: { scheduled: true },
  };
  const customers: Customer[] = [...Object.values(base.customers), ram];
  return { merchantId: base.merchant.id, customers };
}

describe("Part 1 Probe Evaluation", () => {
  const probes = [
    { id: 1, text: "ram ne paanch sau liya" },
    { id: 2, text: "sharma ji ne paanch sau liya" },
    { id: 3, text: "sharma ji ko 50 dabbi udhaar" },
    { id: 4, text: "sharma ji ko teen sabun 90 udhaar" },
    { id: 5, text: "ramesh bhai ko do maggi 28 udhaar" },
    { id: 6, text: "sharma ji ko do kilo chawal ek pao chini 145 nahi 165 udhaar likho" },
    { id: 7, text: "sunita didi ko 2 kilo chawal 50 aur 1 kilo dal 90 udhaar" },
    { id: 8, text: "sharma ji ko sattar rupaye udhaar" },
    { id: 8.1, text: "sharma ji ko satrah rupaye udhaar" },
    { id: 9, text: "sunita didi ko 0 rupaye udhaar" },
    { id: 10, text: "ram ne sau rupaye diye" },
    { id: 11, text: "sunita didi ne 800 diye" },
    { id: 12, text: "ram ko 1 kilo chawal 50 rupaye udhaar" },
    { id: 13, text: "mohan chacha ko ek dozen ande 80 cash" },
    { id: 14, text: "ramesh bhai ko sau udhaar" },
  ];

  it("runs probe utterances and logs detailed output", () => {
    const { merchantId, customers } = getProbeContext();
    const times: number[] = [];
    const results: any[] = [];

    for (const p of probes) {
      const t0 = performance.now();
      const entry = extractEntry(p.text, {
        merchantId,
        customers,
        now: fixedNow,
        newId: () => `probe_${p.id}`,
      });
      const t1 = performance.now();
      const dur = t1 - t0;
      times.push(dur);

      const itemsStr = entry.items.map(i => `${i.name}${i.qty ? ` ${i.qty} ${i.unit || ""}`.trim() : ""}${i.amount ? ` ₹${i.amount}` : ""}`).join(", ");
      results.push({
        id: p.id,
        utterance: p.text,
        status: entry.status,
        customer: entry.customer?.value || "none",
        items: itemsStr || "none",
        total: entry.total?.value ?? "none",
        payment_type: entry.payment_type?.value,
        review_reasons: entry.review_reasons?.join(", ") || "none",
        ms: dur.toFixed(2),
      });
    }

    times.sort((a, b) => a - b);
    const mid = Math.floor(times.length / 2);
    const median = times.length % 2 !== 0 ? times[mid] : (times[mid - 1] + times[mid]) / 2;

    console.log("=== PROBE RESULTS JSON START ===");
    console.log(JSON.stringify({ results, medianMs: median.toFixed(2) }, null, 2));
    console.log("=== PROBE RESULTS JSON END ===");
  });

  it("runs probe 15 edge cases", () => {
    const { merchantId, customers } = getProbeContext();
    const edgeCases = [
      { name: "empty string", text: "" },
      { name: "2000-char string", text: "paanch sau ".repeat(182) },
      { name: "emojis only", text: "💸💸" },
      { name: "digits only", text: "12345" },
      { name: "keyword only", text: "udhaar" },
    ];

    const results: any[] = [];
    for (const e of edgeCases) {
      const t0 = performance.now();
      let res: any;
      let crashed = false;
      try {
        res = extractEntry(e.text, {
          merchantId,
          customers,
          now: fixedNow,
          newId: () => "edge",
        });
      } catch (err) {
        crashed = true;
      }
      const t1 = performance.now();
      results.push({
        name: e.name,
        crashed,
        status: res?.status,
        review_reasons: res?.review_reasons?.join(", ") || "none",
        ms: (t1 - t0).toFixed(2),
      });
    }

    console.log("=== EDGE CASES JSON START ===");
    console.log(JSON.stringify(results, null, 2));
    console.log("=== EDGE CASES JSON END ===");

    for (const r of results) {
      expect(r.crashed).toBe(false);
      expect(r.status).toBe("draft");
    }
  });
});
