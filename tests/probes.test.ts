import { describe, expect, it } from "vitest";
import { createDemoLedger, extractEntry, type Customer } from "../src/adapters/kirana";
import { newSession, commitNew } from "../src/session/session";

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
  const ledger = {
    ...base,
    customers: Object.fromEntries(customers.map((c) => [c.id, c])),
  };
  return { merchantId: base.merchant.id, customers, ledger };
}

describe("Probe Guardrails", () => {
  it("1. 'sunita didi ko 0 udhaar' -> draft (use existing reason total_missing), never verified", () => {
    const { merchantId, customers } = getProbeContext();
    const entry = extractEntry("sunita didi ko 0 udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_1",
    });
    expect(entry.status).toBe("draft");
    expect(entry.status).not.toBe("verified");
    expect(entry.review_reasons).toContain("total_missing");
  });

  it("2. 'sharma ji ko 100 rupaye udhaar, 100 ruppe' -> total 100, NO item named ruppe", () => {
    const { merchantId, customers } = getProbeContext();
    const entry = extractEntry("sharma ji ko 100 rupaye udhaar, 100 ruppe", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_2",
    });
    expect(entry.total.value).toBe(100);
    const itemNames = entry.items.map((i) => i.name.toLowerCase());
    expect(itemNames).not.toContain("ruppe");
    expect(itemNames).not.toContain("rupee");
    expect(itemNames).not.toContain("rupya");
    expect(itemNames).not.toContain("rs");
    expect(entry.items).toHaveLength(0);
  });

  it("3. 'ram ne paanch sau udhaar liya' -> must NOT commit as a payment; either an udhaar sale of 500 (balance 1500) or a draft", () => {
    const { merchantId, customers, ledger } = getProbeContext();
    const entry = extractEntry("ram ne paanch sau udhaar liya", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_3",
    });

    // Must NOT be a payment
    expect(entry.kind).not.toBe("payment");

    if (entry.status === "verified") {
      expect(entry.kind).toBe("sale");
      expect(entry.payment_type.value).toBe("udhaar");
      expect(entry.total.value).toBe(500);
      const session = { ...newSession(), ledger };
      const { session: updated } = commitNew(session, entry, fixedNow);
      expect(updated.ledger.customers["c_ram"].balance).toBe(1500);
    } else {
      expect(entry.status).toBe("draft");
    }
  });

  it("4. 'fatima aunty ko ande barah saath rupaye' and 'sharma ji ne kal 200 liya aaj 300' -> no item named 'Unknown item', 'Liya' or 'Aaj' in any entry", () => {
    const { merchantId, customers } = getProbeContext();
    const e1 = extractEntry("fatima aunty ko ande barah saath rupaye", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_4_1",
    });
    const e2 = extractEntry("sharma ji ne kal 200 liya aaj 300", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_4_2",
    });

    const forbidden = ["unknown item", "liya", "aaj"];
    for (const item of [...e1.items, ...e2.items]) {
      expect(forbidden).not.toContain(item.name.toLowerCase());
    }
  });

  it("5. A number plus an unknown word with no unit must never create an item", () => {
    const { merchantId, customers } = getProbeContext();
    const e1 = extractEntry("sharma ji ko 50 dabbi udhaar", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_5_1",
    });
    const e2 = extractEntry("ramesh bhai ko 2 xyz cash", {
      merchantId,
      customers,
      now: fixedNow,
      newId: () => "probe_5_2",
    });

    expect(e1.items).toHaveLength(0);
    expect(e2.items).toHaveLength(0);
  });
});
