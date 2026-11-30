import { buildUpiUri } from "../adapters/kirana/receipt";

export type PayParams =
  | { ok: true; vpa: string; name: string; amount: number; note: string | undefined; uri: string }
  | { ok: false; error: string };

const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * /pay only ever builds a upi://pay URI from validated parts, so it cannot be abused as an open redirect.
 */
export function parsePayParams(sp: Record<string, string | string[] | undefined>): PayParams {
  const vpa = (first(sp.pa) ?? "").trim();
  if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(vpa)) return { ok: false, error: "Invalid UPI ID" };
  const am = (first(sp.am) ?? "").trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(am)) return { ok: false, error: "Invalid amount" };
  const amount = Number(am);
  if (!(amount > 0 && amount <= 200000)) return { ok: false, error: "Amount out of range" };
  const name = clean(first(sp.pn) ?? "", 60) || "Merchant";
  const note = clean(first(sp.tn) ?? "", 50) || undefined;
  return { ok: true, vpa, name, amount, note, uri: buildUpiUri({ vpa, name, amount, note }) };
}
