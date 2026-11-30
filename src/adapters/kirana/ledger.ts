import type { ZaroEntry } from "./schema";

export interface Customer {
  id: string;
  name: string;
  aliases: string[];
  phone: string;
  /** positive = customer owes the shop */
  balance: number;
  creditLimit?: number;
  oldestDueDays?: number;
  reminder: { scheduled: boolean; cancelled_reason?: "paid" };
}
export interface Merchant { id: string; name: string; upi_vpa: string }
export interface LedgerState {
  merchant: Merchant;
  customers: Record<string, Customer>;
  entries: ZaroEntry[];
}
export type ApplyResult = { ok: true; state: LedgerState; customer: Customer } | { ok: false; error: string };

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Pure reducer. Only a verified entry mutates state:
 *  - udhaar sale  -> balance up, reminder scheduled
 *  - payment      -> balance down; at zero or below the pending reminder is cancelled ("paid")
 *  - cash/upi sale -> logged, balance unchanged
 */
export function applyEntry(state: LedgerState, entry: ZaroEntry): ApplyResult {
  if (entry.status !== "verified") return { ok: false, error: "entry_not_verified" };
  const cid = entry.customer.value;
  const amount = entry.total.value;
  if (!cid || amount === null) return { ok: false, error: "entry_incomplete" };
  const c = state.customers[cid];
  if (!c) return { ok: false, error: "unknown_customer" };
  if (state.entries.some((e) => e.id === entry.id)) return { ok: false, error: "already_applied" };

  let balance = c.balance;
  if (entry.kind === "payment") balance -= amount;
  else if (entry.payment_type.value === "udhaar") balance += amount;
  balance = round2(balance);

  let reminder = c.reminder;
  let oldestDueDays = c.oldestDueDays;
  if (balance <= 0) {
    reminder = { scheduled: false, cancelled_reason: c.reminder.scheduled ? "paid" : c.reminder.cancelled_reason };
    if (oldestDueDays !== undefined) oldestDueDays = 0;
  } else if (entry.kind === "sale" && entry.payment_type.value === "udhaar") {
    reminder = { scheduled: true };
  }

  const updated: Customer = { ...c, balance, reminder, ...(oldestDueDays !== undefined ? { oldestDueDays } : {}) };
  return {
    ok: true,
    customer: updated,
    state: { ...state, customers: { ...state.customers, [cid]: updated }, entries: [...state.entries, entry] },
  };
}

/** Same customer, kind, total and items logged again within `windowMs` (default 30 s): warn, don't block. */
export function isLikelyDuplicate(state: LedgerState, entry: ZaroEntry, windowMs = 30_000): boolean {
  const sig = (e: ZaroEntry) =>
    JSON.stringify([e.customer.value, e.kind, e.total.value, e.items.map((i) => [i.name, i.qty, i.unit])]);
  const t = Date.parse(entry.created_at);
  return state.entries.some(
    (e) => e.status === "verified" && sig(e) === sig(entry) && Math.abs(t - Date.parse(e.created_at)) <= windowMs,
  );
}
