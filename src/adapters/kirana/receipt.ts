import type { Customer, Merchant } from "./ledger";
import type { Unit, ZaroEntry } from "./schema";

export function formatQty(qty: number | null, unit: Unit | null): string {
  if (qty === null || unit === null) return "";
  if (unit === "kg" && qty < 1) return `${Math.round(qty * 1000)} g`;
  return `${qty} ${unit}`;
}

/** UPI intent URI. Amount carries two decimals as UPI apps expect. */
export function buildUpiUri(p: { vpa: string; name: string; amount: number; note?: string }): string {
  const q = new URLSearchParams({ pa: p.vpa, pn: p.name, am: p.amount.toFixed(2), cu: "INR" });
  if (p.note) q.set("tn", p.note);
  return `upi://pay?${q.toString()}`;
}

/**
 * WhatsApp usually does not make custom-scheme links like upi:// tappable, so the receipt carries an
 * https "pay page" link on our own domain whose only job is to redirect to the upi:// URI above.
 */
export function buildPayPageUrl(baseUrl: string, p: { vpa: string; name: string; amount: number; note?: string }): string {
  const q = new URLSearchParams({ pa: p.vpa, pn: p.name, am: p.amount.toFixed(2) });
  if (p.note) q.set("tn", p.note);
  return `${baseUrl.replace(/\/$/, "")}/pay?${q.toString()}`;
}

export interface Receipt {
  text: string;
  whatsapp_url: string;
  upi_uri: string | null;
  pay_page_url: string | null;
}

/** Itemised receipt for a verified entry. `balanceAfter` is the customer's balance after the entry was applied. */
export function buildReceipt(
  entry: ZaroEntry,
  customer: Customer,
  merchant: Merchant,
  balanceAfter: number,
  opts: { payPageBase: string },
): Receipt {
  const total = entry.total.value ?? 0;
  const lines: string[] = [`*${merchant.name}*`];

  if (entry.kind === "payment") {
    lines.push(`${customer.name}: ₹${total} mile, dhanyavaad.`);
    lines.push(balanceAfter > 0 ? `Baaki: ₹${balanceAfter}` : "Khata clear hai.");
  } else {
    lines.push(`${customer.name} — aaj ka bill`);
    for (const i of entry.items) {
      const q = formatQty(i.qty, i.unit);
      lines.push(`• ${i.name}${q ? " — " + q : ""}${i.amount !== null ? ` — ₹${i.amount}` : ""}`);
    }
    const mode = entry.payment_type.value === "udhaar" ? " (udhaar)" : entry.payment_type.value === "upi" ? " (UPI)" : "";
    lines.push(`Total: ₹${total}${mode}`);
    if (entry.payment_type.value === "udhaar") lines.push(`Kul baaki: ₹${balanceAfter}`);
  }

  let upi_uri: string | null = null;
  let pay_page_url: string | null = null;
  if (entry.kind === "sale" && entry.payment_type.value === "udhaar" && total > 0) {
    const p = { vpa: merchant.upi_vpa, name: merchant.name, amount: total, note: `Bill ${entry.id}` };
    upi_uri = buildUpiUri(p);
    pay_page_url = buildPayPageUrl(opts.payPageBase, p);
    lines.push(`Pay karein: ${pay_page_url}`);
  }

  const text = lines.join("\n");
  const phone = customer.phone.replace(/\D/g, "");
  return { text, whatsapp_url: `https://wa.me/${phone}?text=${encodeURIComponent(text)}`, upi_uri, pay_page_url };
}
