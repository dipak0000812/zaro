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

describe("Probe 3 Guardrails", () => {
  it("1. 'sharma ji ko 50 dabbi udhaar' -> draft with review reason total_unclear (not verified, no total committed)", () => {
    const { merchantId, customers } = getProbeContext();
    const entry = extractEntry("sharma ji ko 50 dabbi udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_1",
    });
    expect(entry.status).toBe("draft");
    expect(entry.status).not.toBe("verified");
    expect(entry.review_reasons).toContain("total_unclear");
    expect(entry.total.value).toBeNull();
  });

  it("2. A bare number immediately followed by an unrecognized word that is not a money word, unit, known item, keyword or particle must NOT silently become the total", () => {
    const { merchantId, customers } = getProbeContext();
    const entry = extractEntry("sharma ji ko 50 dibba udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_2",
    });
    expect(entry.status).toBe("draft");
    expect(entry.review_reasons).toContain("total_unclear");
    expect(entry.total.value).toBeNull();
  });

  it("3. Standard utterances must still be verified unchanged", () => {
    const { merchantId, customers } = getProbeContext();

    // 3a. "sharma ji ko 50 udhaar" (total 50)
    const e1 = extractEntry("sharma ji ko 50 udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_3a",
    });
    expect(e1.status).toBe("verified");
    expect(e1.total.value).toBe(50);

    // 3b. "sharma ji ko paanch sau udhaar" (500)
    const e2 = extractEntry("sharma ji ko paanch sau udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_3b",
    });
    expect(e2.status).toBe("verified");
    expect(e2.total.value).toBe(500);

    // 3c. "ram ko 1 kilo chawal 50 rupaye udhaar" (50)
    const e3 = extractEntry("ram ko 1 kilo chawal 50 rupaye udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_3c",
    });
    expect(e3.status).toBe("verified");
    expect(e3.total.value).toBe(50);

    // 3d. "sharma ji ko teen sabun 90 udhaar" (90)
    const e4 = extractEntry("sharma ji ko teen sabun 90 udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_3d",
    });
    expect(e4.status).toBe("verified");
    expect(e4.total.value).toBe(90);

    // 3e. "ramesh bhai ko do maggi 28 udhaar" (28)
    const e5 = extractEntry("ramesh bhai ko do maggi 28 udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_3e",
    });
    expect(e5.status).toBe("verified");
    expect(e5.total.value).toBe(28);

    // 3f. "mohan chacha ko ek dozen ande 80 cash" (80)
    const e6 = extractEntry("mohan chacha ko ek dozen ande 80 cash", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_3f",
    });
    expect(e6.status).toBe("verified");
    expect(e6.total.value).toBe(80);
  });

  it("4. 'sharma ji ko 50 packet udhaar' -> draft (quantity without a price)", () => {
    const { merchantId, customers } = getProbeContext();
    const entry = extractEntry("sharma ji ko 50 packet udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe3_4",
    });
    expect(entry.status).toBe("draft");
    expect(entry.review_reasons).toContain("total_missing");
  });
});
