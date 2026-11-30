import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizeTranscript, tokenize } from "../src/core/canon";
import { parseNumberSpans } from "../src/core/numbers";
import { createDemoLedger, extractEntry, matchCustomer, type Customer } from "../src/adapters/kirana";

export interface EvalCase {
  id: string;
  category:
    | "clean_sale"
    | "clean_payment"
    | "self_correction"
    | "name_collision"
    | "per_unit_rate"
    | "missing_or_unclear"
    | "multi_customer"
    | "overdue_or_limit";
  transcript: string;
  expectedStatus: "verified" | "draft";
  expectedCustomer?: string | null;
  expectedTotal?: number | null;
  expectedKind?: "sale" | "payment";
  expectedPaymentType?: "udhaar" | "cash" | "upi" | "unspecified";
  extraCustomers?: Customer[];
}

const SUNITA_OVERDUE: Customer = {
  id: "c_sunita",
  name: "Sunita Didi",
  aliases: ["sunita didi", "sunita", "sunita ben"],
  phone: "910000000004",
  balance: 705,
  creditLimit: 1000,
  oldestDueDays: 45,
  reminder: { scheduled: true },
};

const RAJESH_COLLISION: Customer = {
  id: "c_rajesh",
  name: "Rajesh",
  aliases: ["rajesh", "rajesh bhai"],
  phone: "910000000099",
  balance: 0,
  creditLimit: 1000,
  oldestDueDays: 0,
  reminder: { scheduled: false },
};

function buildDataset(): EvalCase[] {
  const cases: EvalCase[] = [];
  let idx = 1;
  const push = (c: Omit<EvalCase, "id">) => cases.push({ id: `eval_${String(idx++).padStart(3, "0")}`, ...c });

  // 1. Clean sales (30)
  const cleanSales: Array<Omit<EvalCase, "id" | "category" | "expectedStatus">> = [
    { transcript: "Sharma ji corner wale ko do kilo chawal, 165 udhaar", expectedCustomer: "c_sharma", expectedTotal: 165, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Sunita didi ko ek kilo chini, 45 udhaar", expectedCustomer: "c_sunita", expectedTotal: 45, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko do kilo atta, 90 cash", expectedCustomer: "c_mohan", expectedTotal: 90, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Ramesh bhai ko ek litre tel, 150 upi", expectedCustomer: "c_ramesh", expectedTotal: 150, expectedKind: "sale", expectedPaymentType: "upi" },
    { transcript: "Lakshmi amma ko ek packet maggi, 15 cash", expectedCustomer: "c_lakshmi", expectedTotal: 15, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Gurpreet paaji ko paanch kilo atta, 220 udhaar", expectedCustomer: "c_gurpreet", expectedTotal: 220, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Sharma medical ko ek peti biscuit, 300 udhaar", expectedCustomer: "c_sharma_med", expectedTotal: 300, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko ek pao chini, 15 cash", expectedCustomer: "c_mohan", expectedTotal: 15, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sunita didi ko aadha kilo dal, 75 udhaar", expectedCustomer: "c_sunita", expectedTotal: 75, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Ramesh bhai ko ek dozen ande, 80 udhaar", expectedCustomer: "c_ramesh", expectedTotal: 80, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Gurpreet paaji ko do litre doodh, 120 upi", expectedCustomer: "c_gurpreet", expectedTotal: 120, expectedKind: "sale", expectedPaymentType: "upi" },
    { transcript: "Lakshmi amma ko ek kilo namak, 25 cash", expectedCustomer: "c_lakshmi", expectedTotal: 25, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sharma ji corner wale ko dedh sau rupaye udhaar", expectedCustomer: "c_sharma", expectedTotal: 150, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko sawa sau rupaye cash", expectedCustomer: "c_mohan", expectedTotal: 125, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sunita didi ko paune do sau rupaye udhaar", expectedCustomer: "c_sunita", expectedTotal: 175, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Ramesh bhai ko ek sau paisath rupaye udhaar", expectedCustomer: "c_ramesh", expectedTotal: 165, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Gurpreet paaji ko teen kilo chawal, 210 udhaar", expectedCustomer: "c_gurpreet", expectedTotal: 210, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Sharma medical ko do packet chai patti, 180 cash", expectedCustomer: "c_sharma_med", expectedTotal: 180, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Lakshmi amma ko aadha kilo besan, 60 udhaar", expectedCustomer: "c_lakshmi", expectedTotal: 60, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko ek kilo gur, 70 upi", expectedCustomer: "c_mohan", expectedTotal: 70, expectedKind: "sale", expectedPaymentType: "upi" },
    { transcript: "Sunita didi ko do kilo aloo, 60 cash", expectedCustomer: "c_sunita", expectedTotal: 60, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Ramesh bhai ko ek kilo pyaaz, 50 cash", expectedCustomer: "c_ramesh", expectedTotal: 50, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Gurpreet paaji ko ek kilo ghee, 550 udhaar", expectedCustomer: "c_gurpreet", expectedTotal: 550, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Sharma ji corner wale ko ek kilo sooji, 55 udhaar", expectedCustomer: "c_sharma", expectedTotal: 55, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko do packet poha, 80 udhaar", expectedCustomer: "c_mohan", expectedTotal: 80, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Lakshmi amma ko ek kilo tamatar, 40 cash", expectedCustomer: "c_lakshmi", expectedTotal: 40, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sharma medical ko do piece sabun, 70 upi", expectedCustomer: "c_sharma_med", expectedTotal: 70, expectedKind: "sale", expectedPaymentType: "upi" },
    { transcript: "Gurpreet paaji ko ek packet bread, 45 cash", expectedCustomer: "c_gurpreet", expectedTotal: 45, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "शर्मा जी कॉर्नर वाले को दो किलो चावल, 165 उधार", expectedCustomer: "c_sharma", expectedTotal: 165, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Ramesh bhai को ek kilo चीनी, १२० udhaar", expectedCustomer: "c_ramesh", expectedTotal: 120, expectedKind: "sale", expectedPaymentType: "udhaar" },
  ];
  for (const s of cleanSales) push({ ...s, category: "clean_sale", expectedStatus: "verified" });

  // 2. Clean payments (10)
  const cleanPayments: Array<Omit<EvalCase, "id" | "category" | "expectedStatus">> = [
    { transcript: "Ramesh bhai ne sau rupaye diye", expectedCustomer: "c_ramesh", expectedTotal: 100, expectedKind: "payment" },
    { transcript: "Sunita didi ne do sau rupaye jama kiye", expectedCustomer: "c_sunita", expectedTotal: 200, expectedKind: "payment" },
    { transcript: "Sharma ji corner wale ne teen sau rupaye diye", expectedCustomer: "c_sharma", expectedTotal: 300, expectedKind: "payment" },
    { transcript: "Lakshmi amma ne assi rupaye diye", expectedCustomer: "c_lakshmi", expectedTotal: 80, expectedKind: "payment" },
    { transcript: "Ramesh bhai ne 50 upi se diye", expectedCustomer: "c_ramesh", expectedTotal: 50, expectedKind: "payment" },
    { transcript: "Sunita didi ne 500 cash diye", expectedCustomer: "c_sunita", expectedTotal: 500, expectedKind: "payment" },
    { transcript: "Sharma ji corner wale ne 200 rupaye wapas kiye", expectedCustomer: "c_sharma", expectedTotal: 200, expectedKind: "payment" },
    { transcript: "Lakshmi amma ne 50 rupaye paid", expectedCustomer: "c_lakshmi", expectedTotal: 50, expectedKind: "payment" },
    { transcript: "Sunita didi ne 150 rupaye diye", expectedCustomer: "c_sunita", expectedTotal: 150, expectedKind: "payment" },
    { transcript: "Ramesh bhai ne 100 cash diya", expectedCustomer: "c_ramesh", expectedTotal: 100, expectedKind: "payment" },
  ];
  for (const p of cleanPayments) push({ ...p, category: "clean_payment", expectedStatus: "verified" });

  // 3. Mid-sentence self-corrections (15)
  const corrections: Array<Omit<EvalCase, "id" | "category" | "expectedStatus">> = [
    { transcript: "Sunita didi ko aadha kilo dal, 145 nahi 165 udhaar", expectedCustomer: "c_sunita", expectedTotal: 165, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko do kilo atta, 80 nahi 95 cash", expectedCustomer: "c_mohan", expectedTotal: 95, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sharma ji corner wale ko 200 sorry 250 udhaar", expectedCustomer: "c_sharma", expectedTotal: 250, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Ramesh bhai ko ek kilo chawal, 60 matlab 75 udhaar", expectedCustomer: "c_ramesh", expectedTotal: 75, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Gurpreet paaji ko 120 ruko 140 upi", expectedCustomer: "c_gurpreet", expectedTotal: 140, expectedKind: "sale", expectedPaymentType: "upi" },
    { transcript: "Lakshmi amma ko 40 galat 55 cash", expectedCustomer: "c_lakshmi", expectedTotal: 55, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sharma medical ko 300 nahin 350 udhaar", expectedCustomer: "c_sharma_med", expectedTotal: 350, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko 110 actually 130 cash", expectedCustomer: "c_mohan", expectedTotal: 130, expectedKind: "sale", expectedPaymentType: "cash" },
    { transcript: "Sunita didi ko 90 wait 110 udhaar", expectedCustomer: "c_sunita", expectedTotal: 110, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Ramesh bhai ko 50 oops 65 udhaar", expectedCustomer: "c_ramesh", expectedTotal: 65, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Gurpreet paaji ko do kilo nahi teen kilo chawal, 210 udhaar", expectedCustomer: "c_gurpreet", expectedTotal: 210, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Sharma ji corner wale ko 180 nahi 195 udhaar", expectedCustomer: "c_sharma", expectedTotal: 195, expectedKind: "sale", expectedPaymentType: "udhaar" },
    { transcript: "Mohan chacha ko 250 nahi 220 upi", expectedCustomer: "c_mohan", expectedTotal: 220, expectedKind: "sale", expectedPaymentType: "upi" },
    { transcript: "Ramesh bhai ne 100 nahi 80 rupaye diye", expectedCustomer: "c_ramesh", expectedTotal: 80, expectedKind: "payment" },
    { transcript: "Sunita didi ne 200 sorry 300 rupaye diye", expectedCustomer: "c_sunita", expectedTotal: 300, expectedKind: "payment" },
  ];
  for (const c of corrections) push({ ...c, category: "self_correction", expectedStatus: "verified" });

  // 4. Name collisions (15) -> must be held as draft
  const collisions: Array<Omit<EvalCase, "id" | "category" | "expectedStatus">> = [
    { transcript: "Sharma ko teen kilo atta, sau rupaye udhaar" },
    { transcript: "Sharma ko do kilo chawal, 150 udhaar" },
    { transcript: "Sharma ko ek litre tel, 180 cash" },
    { transcript: "Sharma ko paanch kilo chini, 220 udhaar" },
    { transcript: "Sharma ko 90 rupaye upi" },
    { transcript: "Sharma ne 100 rupaye diye" },
    { transcript: "Sharma ko ek packet maggi, 15 cash" },
    { transcript: "Sharma ko aadha kilo dal, 70 udhaar" },
    { transcript: "Ramesh ko do kilo chawal, 140 udhaar", extraCustomers: [RAJESH_COLLISION] },
    { transcript: "Ramesh bhai ko ek kilo chini, 45 udhaar", extraCustomers: [RAJESH_COLLISION] },
    { transcript: "Rajesh ko ek litre tel, 160 udhaar", extraCustomers: [RAJESH_COLLISION] },
    { transcript: "Rakesh ko do kilo atta, 90 udhaar", extraCustomers: [RAJESH_COLLISION] },
    { transcript: "Ramesh ne sau rupaye diye", extraCustomers: [RAJESH_COLLISION] },
    { transcript: "Rajesh ko 200 cash", extraCustomers: [RAJESH_COLLISION] },
    { transcript: "Sharma ko 500 udhaar" },
  ];
  for (const c of collisions) push({ ...c, category: "name_collision", expectedStatus: "draft" });

  // 5. Per-unit rates without final total (10) -> must be held as draft
  const perUnitRates: string[] = [
    "Sharma ji corner wale ko 150 rupaye kilo chawal udhaar",
    "Mohan chacha ko 150 per kg chawal udhaar",
    "Ramesh bhai ko 80 rs/kg atta udhaar",
    "Sunita didi ko 140 rupaye litre tel udhaar",
    "Gurpreet paaji ko 60 rupaye prati kilo chini cash",
    "Lakshmi amma ko 90 rupaye ka kilo dal udhaar",
    "Sharma medical ko 120 rs kilo besan udhaar",
    "Mohan chacha ko 70 per litre doodh cash",
    "Ramesh bhai ko 80 rupaye dozen ande udhaar",
    "Gurpreet paaji ko 200 rupaye ke hisab se ghee udhaar",
  ];
  for (const transcript of perUnitRates) {
    push({ category: "per_unit_rate", transcript, expectedStatus: "draft" });
  }

  // 6. Missing amounts / unclear totals / missing payment mode (10) -> must be held as draft
  const missingOrUnclear: string[] = [
    "Mohan chacha ko ek kilo chini aur ek packet maggi udhaar",
    "Ramesh bhai ko do kilo chawal udhaar",
    "Sunita didi ko ek litre tel udhaar",
    "Gurpreet paaji ko do kilo chawal, 150",
    "Mohan chacha ko ek kilo atta, 50",
    "Sharma ji corner wale ko do kilo chawal, 100, 180 udhaar",
    "Ramesh bhai ko ek kilo chini aur ek packet biscuit, 45, 65 cash",
    "udhaar likho Ramesh bhai ke naam 120",
    "ek kilo chawal 80 udhaar",
    "Lakshmi amma ko 100",
  ];
  for (const transcript of missingOrUnclear) {
    push({ category: "missing_or_unclear", transcript, expectedStatus: "draft" });
  }

  // 7. Multi-customer sentences (5) -> must be held as draft
  const multiCustomers: string[] = [
    "Sharma ji corner wale ko do kilo chawal aur Mohan chacha ko ek kilo chini, 150 udhaar",
    "Ramesh bhai aur Sunita didi ko ek kilo atta, 100 udhaar",
    "Mohan chacha aur Lakshmi amma ko 200 udhaar",
    "Gurpreet paaji ko 100 aur Ramesh bhai ko 50 udhaar",
    "Sunita didi aur Sharma medical ko 300 cash",
  ];
  for (const transcript of multiCustomers) {
    push({ category: "multi_customer", transcript, expectedStatus: "draft" });
  }

  // 8. Overdue / credit-limit udhaar (5) -> must be held as draft
  const overdueCases: Array<{ transcript: string; extraCustomers?: Customer[] }> = [
    { transcript: "Sunita didi ko ek kilo chawal, 150 udhaar", extraCustomers: [SUNITA_OVERDUE] },
    { transcript: "Sunita didi ko 350 rupaye udhaar", extraCustomers: [SUNITA_OVERDUE] },
    { transcript: "Fatima aunty ko do kilo atta, 90 udhaar" },
    { transcript: "Fatima aunty ko 150 rupaye udhaar" },
    { transcript: "Sharma ji corner wale ko 800 rupaye udhaar" }, // 320 + 800 = 1120 > 1000 limit
  ];
  for (const o of overdueCases) {
    push({ category: "overdue_or_limit", transcript: o.transcript, expectedStatus: "draft", extraCustomers: o.extraCustomers });
  }

  return cases;
}

/** Naive ungated parser baseline: takes first customer candidate, first number, no rate/multi/overdue guards. */
function runUngatedBaseline(raw: string, customers: Customer[]) {
  const normalized = normalizeTranscript(raw);
  const tokens = tokenize(normalized);
  const spans = parseNumberSpans(tokens);

  // Naive customer match: grabs top candidate >= 0.5 even on collision
  const firstPart = tokens.slice(0, 4);
  const ranked = customers
    .map((c) => ({ c, match: matchCustomer(firstPart, [c]) }))
    .sort((a, b) => b.match.confidence - a.match.confidence);
  const customerId = ranked[0] && ranked[0].match.candidates.length > 0 ? ranked[0].c.id : null;

  // Naive total: grabs first number (misses self-corrections and per-unit rates)
  const total = spans.length > 0 ? spans[0].value : null;

  // Naive payment type: defaults to udhaar if omitted
  const hasCash = tokens.some((t) => t === "cash");
  const hasUpi = tokens.some((t) => t === "upi");
  const paymentType = hasCash ? "cash" : hasUpi ? "upi" : "udhaar";

  // Ungated commits whenever it has a customer and a number (or even guesses)
  const committed = customerId !== null && total !== null;
  return { committed, customerId, total, paymentType };
}

export function runBenchmark() {
  const dataset = buildDataset();
  const baseLedger = createDemoLedger();
  const fixedNow = () => new Date("2026-11-28T12:00:00.000Z");

  let ungatedSilentErrors = 0;
  let zaroSilentErrors = 0;
  let heldAsDraftCount = 0;

  // Confusion matrix counters
  let verifiedCorrect = 0;
  let verifiedWrong = 0;
  let heldCorrect = 0;
  let falseHolds = 0; // expected "verified" but held as "draft"

  // Unchecked cases count (no expectedTotal AND no expectedCustomer)
  let uncheckedCases = 0;

  const byCategory: Record<string, { total: number; ungated_errors: number; zaro_errors: number; held_as_draft: number }> = {};

  for (const tc of dataset) {
    if (!byCategory[tc.category]) {
      byCategory[tc.category] = { total: 0, ungated_errors: 0, zaro_errors: 0, held_as_draft: 0 };
    }
    const cat = byCategory[tc.category];
    cat.total++;

    let customers = Object.values(baseLedger.customers);
    if (tc.extraCustomers) {
      const map = new Map(customers.map((c) => [c.id, c]));
      for (const ec of tc.extraCustomers) map.set(ec.id, ec);
      customers = Array.from(map.values());
    }

    // 1. Ungated baseline
    const ungated = runUngatedBaseline(tc.transcript, customers);
    const ungatedError =
      ungated.committed &&
      (tc.expectedStatus === "draft" ||
        (tc.expectedCustomer !== undefined && ungated.customerId !== tc.expectedCustomer) ||
        (tc.expectedTotal !== undefined && ungated.total !== tc.expectedTotal));
    if (ungatedError) {
      ungatedSilentErrors++;
      cat.ungated_errors++;
    }

    // 2. Zaro confidence-gated engine
    const entry = extractEntry(tc.transcript, {
      merchantId: baseLedger.merchant.id,
      customers,
      now: fixedNow,
      newId: () => tc.id,
    });
    if (entry.status === "draft") {
      heldAsDraftCount++;
      cat.held_as_draft++;
    }
    // Check item correctness on verified entries
    const invalidItemWords = new Set([
      "rupaye", "rupay", "rupya", "rupee", "rupees", "rs", "re", "ruppe",
      "aaj", "kal", "parson", "subah", "shaam", "raat", "dopahar",
      "liya", "diya", "de", "do", "dena", "lena", "aaya", "gaya",
      "unknown item"
    ]);

    let hasInvalidItem = false;
    if (entry.status === "verified") {
      for (const it of entry.items) {
        const nameLower = it.name.trim().toLowerCase();
        if (invalidItemWords.has(nameLower) || /^\d+$/.test(nameLower)) {
          hasInvalidItem = true;
          break;
        }
      }
    }

    const zaroError =
      entry.status === "verified" &&
      (tc.expectedStatus === "draft" ||
        (tc.expectedCustomer !== undefined && entry.customer.value !== tc.expectedCustomer) ||
        (tc.expectedTotal !== undefined && entry.total.value !== tc.expectedTotal) ||
        (tc.expectedKind !== undefined && entry.kind !== tc.expectedKind) ||
        (tc.expectedPaymentType !== undefined && entry.payment_type.value !== tc.expectedPaymentType) ||
        hasInvalidItem);
    if (zaroError) {
      zaroSilentErrors++;
      cat.zaro_errors++;
    }
    if (tc.expectedTotal === undefined && tc.expectedCustomer === undefined) {
      uncheckedCases++;
    }

    if (entry.status === "verified") {
      if (zaroError) {
        verifiedWrong++;
      } else {
        verifiedCorrect++;
      }
    } else if (entry.status === "draft") {
      if (tc.expectedStatus === "verified") {
        falseHolds++;
      } else {
        heldCorrect++;
      }
    }
  }

  const expectedVerifiedTotal = verifiedCorrect + verifiedWrong + falseHolds;
  const falseHoldRatePct =
    expectedVerifiedTotal > 0
      ? Math.round((falseHolds / expectedVerifiedTotal) * 1000) / 10
      : 0;

  const heldAsDraftRatePct = Math.round((heldAsDraftCount / dataset.length) * 1000) / 10;
  const summary = {
    total_utterances: dataset.length,
    ungated_silent_errors: ungatedSilentErrors,
    zaro_silent_errors: zaroSilentErrors,
    held_as_draft_count: heldAsDraftCount,
    held_as_draft_rate_pct: heldAsDraftRatePct,
    confusion_matrix: {
      verified_correct: verifiedCorrect,
      verified_wrong: verifiedWrong,
      held_correct: heldCorrect,
      false_holds: falseHolds,
    },
    false_hold_rate_pct: falseHoldRatePct,
    unchecked_cases: uncheckedCases,
    by_category: byCategory,
  };

  const outPath = resolve(process.cwd(), "benchmarks", "hinglish-money-eval.json");
  writeFileSync(outPath, JSON.stringify(summary, null, 2) + "\n", "utf8");

  console.log("=== Ungated vs. Zaro Benchmark (100 Hinglish Counter Utterances) ===");
  console.log(`Ungated silent errors: ${ungatedSilentErrors}`);
  console.log(`Zaro silent errors (target: 0): ${zaroSilentErrors}`);
  console.log(`Held-as-draft rate (%): ${heldAsDraftRatePct}% (${heldAsDraftCount}/${dataset.length})`);
  console.log(`\n--- Confusion Matrix (Expected vs Actual) ---`);
  console.log(`Verified Correct: ${verifiedCorrect}`);
  console.log(`Verified Wrong: ${verifiedWrong}`);
  console.log(`Held Correct: ${heldCorrect}`);
  console.log(`False Holds (held but expected verified): ${falseHolds}`);
  console.log(`False-hold rate (%): ${falseHoldRatePct}% (${falseHolds}/${expectedVerifiedTotal})`);
  console.log(`Unchecked cases (no expectedTotal & no expectedCustomer): ${uncheckedCases}`);

  return summary;
}
