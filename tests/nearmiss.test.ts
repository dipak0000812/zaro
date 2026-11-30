import { describe, expect, it } from "vitest";
import { createDemoLedger, extractEntry } from "../src/adapters/kirana";

const fixedNow = () => new Date("2026-11-28T12:00:00.000Z");

describe("Near-miss customer capping", () => {
  const base = createDemoLedger();
  const customers = Object.values(base.customers);
  const merchantId = base.merchant.id;

  it("'rajesh ko do sau udhaar' (demo seed, no Rajesh) -> draft with customer_fuzzy, not verified", () => {
    const entry = extractEntry("rajesh ko do sau udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm1",
    });
    expect(entry.status).toBe("draft");
    expect(entry.status).not.toBe("verified");
    expect(entry.review_reasons).toContain("customer_fuzzy");
    expect(entry.customer.value).toBe("c_ramesh");
    expect(entry.total.value).toBe(200);
  });

  it("'sumita ko sau udhaar' -> draft with customer_fuzzy", () => {
    const entry = extractEntry("sumita ko sau udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm2",
    });
    expect(entry.status).toBe("draft");
    expect(entry.status).not.toBe("verified");
    expect(entry.review_reasons).toContain("customer_fuzzy");
    expect(entry.customer.value).toBe("c_sunita");
    expect(entry.total.value).toBe(100);
  });

  it("exact names still verified", () => {
    const e1 = extractEntry("sunita didi ko sau udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm3",
    });
    expect(e1.status).toBe("verified");
    expect(e1.customer.value).toBe("c_sunita");
    expect(e1.total.value).toBe(100);

    const e2 = extractEntry("sharma ji corner wale ko do kilo chawal 165 udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm4",
    });
    expect(e2.status).toBe("verified");
    expect(e2.customer.value).toBe("c_sharma");
    expect(e2.total.value).toBe(165);
  });

  it("Devanagari exact names are verified", () => {
    const e1 = extractEntry("रमेश भाई को सौ रुपये उधार", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm5",
    });
    expect(e1.status).toBe("verified");
    expect(e1.customer.value).toBe("c_ramesh");
    expect(e1.total.value).toBe(100);

    const e2 = extractEntry("सुनीता दीदी को सौ उधार", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm6",
    });
    expect(e2.status).toBe("verified");
    expect(e2.customer.value).toBe("c_sunita");
    expect(e2.total.value).toBe(100);
  });

  it("Devanagari near-miss is held with customer_fuzzy", () => {
    const entry = extractEntry("राजेश को दो सौ उधार", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm7",
    });
    expect(entry.status).toBe("draft");
    expect(entry.review_reasons).toContain("customer_fuzzy");
    expect(entry.customer.value).toBe("c_ramesh");
    expect(entry.total.value).toBe(200);
  });

  it("bare 'शर्मा को सौ उधार' still holds as ambiguous", () => {
    const entry = extractEntry("शर्मा को सौ उधार", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "nm8",
    });
    expect(entry.status).toBe("draft");
    expect(entry.review_reasons).toContain("customer_ambiguous");
  });
});
