import { COMMIT_THRESHOLD, evaluateGate, type GateField } from "../../core/gate";
import { canTransition } from "../../core/state";
import type { AuditEvent, Clock } from "../../core/types";
import { LARGE_AMOUNT } from "./lexicon";
import type { Customer } from "./ledger";
import type { ReviewReason, ZaroEntry } from "./schema";

export const NOTE_UNCLEAR_TOTAL = "multiple amounts spoken, none marked as total";
export const NOTE_PER_UNIT_RATE = "per-unit rate spoken without total";
export const NOTE_MULTI_CUSTOMER = "multiple customers mentioned in one sentence";
const round2 = (n: number) => Math.round(n * 100) / 100;

export function addAudit(entry: ZaroEntry, ev: Omit<AuditEvent, "ts">, now: Clock = () => new Date()): ZaroEntry {
  return { ...entry, audit_trail: [...entry.audit_trail, { ts: now().toISOString(), ...ev }] };
}

/**
 * Recompute review reasons, per-field needs_review flags, and status from the entry's current fields.
 * autoCommit=true  (fresh extraction): a clean entry becomes `verified`.
 * autoCommit=false (after a voice patch): a clean entry stays `draft` awaiting the shopkeeper's "haan".
 */
export function finalizeEntry(
  entry: ZaroEntry,
  opts: { customers: Customer[]; autoCommit: boolean; now?: Clock },
): ZaroEntry {
  const th = COMMIT_THRESHOLD;
  const reasons: ReviewReason[] = [];
  const { customer, total } = entry;

  if (customer.value === null) {
    reasons.push(
      customer.note === NOTE_MULTI_CUSTOMER
        ? "multi_customer"
        : entry.customer_candidates.length > 1
          ? "customer_ambiguous"
          : "customer_unknown",
    );
  } else if (customer.note?.startsWith("fuzzy")) {
    reasons.push("customer_fuzzy");
  }
  if (total.value === null || total.value === 0) {
    reasons.push(
      total.note === NOTE_PER_UNIT_RATE
        ? "per_unit_rate"
        : total.note === NOTE_UNCLEAR_TOTAL
          ? "total_unclear"
          : "total_missing",
    );
  }
  if (entry.kind === "sale" && entry.payment_type.value === "unspecified") reasons.push("payment_type_missing");

  // Math check only when item prices were actually spoken.
  const priced = entry.items.filter((i) => i.amount !== null);
  if (total.value !== null && priced.length > 0) {
    const sum = round2(priced.reduce((a, i) => a + (i.amount as number), 0));
    const allPriced = priced.length === entry.items.length;
    const bad = allPriced ? Math.abs(sum - total.value) > 0.01 : sum > total.value + 0.01;
    if (bad) reasons.push("item_sum_mismatch");
  }
  if (total.value !== null && total.value > LARGE_AMOUNT) reasons.push("amount_unusually_large");
  if (entry.kind === "sale" && entry.payment_type.value === "udhaar" && customer.value && total.value !== null) {
    const c = opts.customers.find((x) => x.id === customer.value);
    if (c) {
      const overLimit = c.creditLimit !== undefined && c.balance + total.value > c.creditLimit;
      const overdue = c.oldestDueDays !== undefined && c.oldestDueDays > 30 && c.balance > 0;
      if (overLimit || overdue) reasons.push("credit_limit_or_overdue");
    }
  }
  if (entry.kind === "payment" && customer.value && total.value !== null) {
    const c = opts.customers.find((x) => x.id === customer.value);
    if (c && total.value > c.balance) reasons.push("payment_exceeds_balance");
  }

  const fields: GateField[] = [
    { name: "customer", confidence: customer.value === null ? 0 : customer.confidence_score, critical: true },
    { name: "total", confidence: total.value === null || total.value === 0 ? 0 : total.confidence_score, critical: true },
    { name: "payment_type", confidence: entry.payment_type.confidence_score, critical: entry.kind === "sale" },
    ...entry.items
      .filter((i) => i.amount !== null)
      .map((i) => ({ name: `item_amount:${i.name}`, confidence: i.amount_confidence ?? 0, critical: true })),
  ];
  const gate = evaluateGate(fields, reasons, th);
  if (!gate.pass && reasons.length === 0) reasons.push("low_confidence_field");

  const next: ZaroEntry = {
    ...entry,
    customer: { ...customer, needs_review: customer.value === null || customer.confidence_score < th },
    total: { ...total, needs_review: total.value === null || total.value === 0 || total.confidence_score < th },
    payment_type: {
      ...entry.payment_type,
      needs_review: (entry.kind === "sale" && entry.payment_type.value === "unspecified") || entry.payment_type.confidence_score < th,
    },
    items: entry.items.map((i) => ({
      ...i,
      needs_review: i.confidence_score < th || (i.amount !== null && (i.amount_confidence ?? 0) < th),
    })),
    review_reasons: reasons,
    needs_review: reasons.length > 0,
    min_confidence: gate.min_confidence,
    status: opts.autoCommit && reasons.length === 0 ? "verified" : "draft",
  };
  return addAudit(
    next,
    {
      step: "gate",
      detail: reasons.length ? `held as Voice Draft: ${reasons.join(", ")}` : opts.autoCommit ? "passed gate, auto-committed" : "clean, awaiting confirmation",
      data: { threshold: th, min_confidence: gate.min_confidence, low_fields: gate.low_fields, reasons },
    },
    opts.now,
  );
}

export type TransitionResult = { ok: true; entry: ZaroEntry } | { ok: false; error: string };

/**
 * "Surprising but possibly true" warnings. The readback asks about them directly ("500 rupaye. Pakka?"),
 * so an explicit yes acknowledges them. Everything else is missing or contradictory data and is a hard block.
 */
export const SOFT_REASONS: ReadonlySet<ReviewReason> = new Set<ReviewReason>([
  "amount_unusually_large",
  "payment_exceeds_balance",
  "credit_limit_or_overdue",
  "customer_fuzzy",
]);

/** Maker-checker: a draft with an unresolved HARD review reason can never be confirmed, however it is asked. */
export function confirmDraft(entry: ZaroEntry, by: "voice" | "tap", now: Clock = () => new Date()): TransitionResult {
  if (!canTransition(entry.status, "verified")) return { ok: false, error: `illegal_transition:${entry.status}->verified` };
  if (entry.review_reasons.some((r) => !SOFT_REASONS.has(r))) return { ok: false, error: "unresolved_review_reasons" };
  const acknowledged = entry.review_reasons.filter((r) => SOFT_REASONS.has(r));
  return {
    ok: true,
    entry: addAudit(
      { ...entry, status: "verified" },
      { step: "confirm", detail: acknowledged.length ? `confirmed by ${by}, acknowledged: ${acknowledged.join(", ")}` : `confirmed by ${by}`, ...(acknowledged.length ? { data: { acknowledged } } : {}) },
      now,
    ),
  };
}

export function rejectEntry(entry: ZaroEntry, by: "voice" | "tap", now: Clock = () => new Date()): TransitionResult {
  if (!canTransition(entry.status, "rejected")) return { ok: false, error: `illegal_transition:${entry.status}->rejected` };
  return { ok: true, entry: addAudit({ ...entry, status: "rejected" }, { step: "reject", detail: `rejected by ${by}` }, now) };
}
