import type { Customer } from "./ledger";
import type { ZaroEntry } from "./schema";

const clean = (s: string) => s.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
const MODE: Record<string, string> = { udhaar: "udhaar", cash: "cash", upi: "UPI", unspecified: "" };

/**
 * What the app says aloud (hi-IN text-to-speech). For a draft it asks about the doubtful field first
 * (one short question), otherwise it reads the whole line back and asks "Sahi hai?".
 */
export function buildReadback(entry: ZaroEntry, customers: Customer[]): string {
  const byId = new Map(customers.map((c) => [c.id, c]));
  const name = entry.customer.value ? clean(byId.get(entry.customer.value)?.name ?? "") : "";
  const total = entry.total.value;
  const first = entry.review_reasons[0];

  if (first === "customer_ambiguous") {
    const names = entry.customer_candidates.slice(0, 2).map((c) => clean(c.name));
    return `${names.join(" ya ")}?`;
  }
  if (first === "customer_fuzzy") return `${name}? Sahi hai?`;
  if (first === "multi_customer") {
    const names = entry.customer_candidates.slice(0, 2).map((c) => clean(c.name));
    return `${names.join(" ya ")}? Ek baar mein ek grahak boliye.`;
  }
  if (first === "customer_unknown") return "Kiska khata hai? Naam dobara bataiye.";
  if (first === "per_unit_rate") return "Rate bataya hai, kul total kitna hua?";
  if (first === "total_missing" || first === "total_unclear") return "Total kitna hua?";
  if (first === "payment_type_missing") return "Udhaar hai ya cash?";
  if (first === "item_sum_mismatch") return "Items ka jod total se match nahi karta. Total kitna hai?";
  if (first === "amount_unusually_large") return `${total} rupaye. Pakka?`;
  if (first === "credit_limit_or_overdue") {
    const c = entry.customer.value ? byId.get(entry.customer.value) : undefined;
    if (c && (c.oldestDueDays ?? 0) > 30 && c.balance > 0) {
      return `${name} ke ${c.balance} rupaye ${c.oldestDueDays} din se baaki hain. Phir bhi naya udhaar likhun?`;
    }
    const projected = (c?.balance ?? 0) + (total ?? 0);
    return `${name} ka baaki ${projected} rupaye ho jayega, jo limit ${c?.creditLimit ?? 1000} se zyada hai. Phir bhi naya udhaar likhun?`;
  }
  if (first === "payment_exceeds_balance") {
    const bal = entry.customer.value ? byId.get(entry.customer.value)?.balance : undefined;
    return `${name} ka baaki ${bal ?? 0} rupaye hai, aap ${total} bata rahe hain. Sahi hai?`;
  }

  if (entry.kind === "payment") {
    const via = entry.payment_type.value === "upi" ? " UPI se" : entry.payment_type.value === "cash" ? " cash" : "";
    return `${name} ne${via} ${total} rupaye diye. Sahi hai?`;
  }
  const items = entry.items.map((i) => `${i.spoken_qty ?? ""} ${i.name}`.trim()).join(", ");
  const mode = MODE[entry.payment_type.value];
  return [name, items, `total ${total} rupaye${mode ? " " + mode : ""}`].filter(Boolean).join(", ") + ". Sahi hai?";
}
