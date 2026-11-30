"use client";
import { useState } from "react";
import { SOFT_REASONS } from "../adapters/kirana/entry";
import type { Customer, LedgerState } from "../adapters/kirana/ledger";
import type { FieldEdit } from "../adapters/kirana/patch";
import { formatQty, type Receipt } from "../adapters/kirana/receipt";
import type { ReviewReason, ZaroEntry } from "../adapters/kirana/schema";

export const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const fmtMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
const pct = (c: number) => `${Math.round(c * 100)}%`;

const REASON_TEXT: Record<ReviewReason, string> = {
  customer_unknown: "Customer not found",
  customer_ambiguous: "Which customer?",
  customer_fuzzy: "Name is close, not exact. Please check it",
  multi_customer: "Two customers in one sentence",
  total_missing: "Total not heard",
  total_unclear: "Several amounts, which is the total?",
  per_unit_rate: "Per-unit rate spoken — total missing",
  item_sum_mismatch: "Item prices don’t add up to the total",
  payment_type_missing: "Udhaar or cash?",
  payment_exceeds_balance: "More than the balance owed",
  amount_unusually_large: "Unusually large amount",
  credit_limit_or_overdue: "Credit limit or overdue alert (>30 days)",
  low_confidence_field: "Low confidence",
};

export interface View {
  entry_id: string;
  latency_ms: number;
  source: "mic" | "typed" | "sample";
  engine: "deterministic" | "llm_grounded";
  fallback_reason?: string;
  balance_after?: number;
}

type PillState = "ok" | "review" | "missing";
export function Pill({ label, value, conf, state, onClick }: { label: string; value: string; conf?: number; state: PillState; onClick?: () => void }) {
  const inner = (
    <>
      <span className="pill-label">{label}</span>
      <span className="pill-value">{value}</span>
      {conf !== undefined && <span className="pill-conf">{pct(conf)}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className={`pill pill-${state} pill-tap`} onClick={onClick} aria-label={`Edit ${label}`}>{inner}</button>
  ) : (
    <span className={`pill pill-${state}`}>{inner}</span>
  );
}

export function EntryCard(p: {
  entry: ZaroEntry;
  customers: Customer[];
  view: View | null;
  readback: string;
  onSpeak: () => void;
  onConfirm: () => void;
  onReject: () => void;
  onEdit: (e: FieldEdit) => void;
  busy: boolean;
}) {
  const { entry: e } = p;
  const [editing, setEditing] = useState<null | "total" | "customer" | "payment_type">(null);
  const [totalInput, setTotalInput] = useState("");
  const isDraft = e.status === "draft";
  const hard = e.review_reasons.filter((r) => !SOFT_REASONS.has(r));
  const cust = p.customers.find((c) => c.id === e.customer.value);
  const needsTotalFix = e.review_reasons.some((r) => ["total_missing", "total_unclear", "item_sum_mismatch"].includes(r));
  const statusClass = e.status === "verified" ? "ok" : e.status === "draft" ? "draft" : "rej";
  const statusText = e.status === "verified" ? "Verified" : e.status === "draft" ? "Voice Draft" : "Rejected";
  const candidates = e.customer_candidates.length ? p.customers.filter((c) => e.customer_candidates.some((k) => k.id === c.id)) : p.customers;

  return (
    <section className={`card result result-${statusClass}`} aria-live="polite">
      <header className="result-head">
        <span className={`status status-${statusClass}`}>{statusText}</span>
        <span className="kind">{e.kind === "payment" ? "Payment received" : "Sale"}</span>
        {p.view && (
          <span className="badge" title="From mic tap, chip click or first keystroke to this card appearing. Measured in your browser.">
            {p.view.source === "sample" ? "sample · " : ""}Logged in {fmtMs(p.view.latency_ms)}
          </span>
        )}
        {p.view?.engine === "llm_grounded" && <span className="badge badge-soft" title="Every number was checked against what you said">AI-assisted · numbers grounded</span>}
      </header>

      <p className="heard">Heard: <q>{e.raw_transcript}</q></p>

      <div className="fields">
        <Pill
          label="Customer"
          value={cust?.name ?? (e.customer_candidates.length > 1 ? e.customer_candidates.slice(0, 2).map((c) => c.name.split(" (")[0]).join(" or ") + "?" : "not found")}
          conf={e.customer.value ? e.customer.confidence_score : undefined}
          state={e.customer.value ? (e.customer.needs_review ? "review" : "ok") : "review"}
          onClick={isDraft ? () => setEditing(editing === "customer" ? null : "customer") : undefined}
        />
        <Pill
          label={e.kind === "payment" ? "Amount" : "Total"}
          value={e.total.value === null ? "not heard" : inr(e.total.value)}
          conf={e.total.value === null ? undefined : e.total.confidence_score}
          state={e.total.value === null || needsTotalFix ? "missing" : e.total.needs_review ? "review" : "ok"}
          onClick={isDraft ? () => setEditing(editing === "total" ? null : "total") : undefined}
        />
        {e.kind === "sale" && (
          <Pill
            label="Mode"
            value={e.payment_type.value === "unspecified" ? "udhaar or cash?" : e.payment_type.value}
            state={e.payment_type.value === "unspecified" ? "review" : "ok"}
            onClick={isDraft ? () => setEditing(editing === "payment_type" ? null : "payment_type") : undefined}
          />
        )}
        {e.corrections_applied.map((c, i) => (
          <span key={i} className="pill pill-note" title={`Heard "${c.cue}" and kept the last number`}>
            Corrected {c.from} → {c.to}
          </span>
        ))}
      </div>

      {e.items.length > 0 && (
        <ul className="items" aria-label="Items">
          {e.items.map((i, k) => (
            <li key={k} className={i.needs_review && i.confidence_score < 0.85 ? "item item-review" : "item"}>
              <span>{formatQty(i.qty, i.unit)} {i.name}</span>
              {i.amount !== null && <span className="item-amt">{inr(i.amount)}</span>}
            </li>
          ))}
        </ul>
      )}

      {isDraft && e.review_reasons.length > 0 && (
        <ul className="reasons">
          {e.review_reasons.map((r) => <li key={r}>{REASON_TEXT[r]}</li>)}
        </ul>
      )}

      {editing === "total" && (
        <div className="editor">
          <label>{e.kind === "payment" ? "Amount" : "Total"} (₹)
            <input inputMode="decimal" type="number" min="0" value={totalInput} onChange={(ev) => setTotalInput(ev.target.value)} placeholder="e.g. 165" autoFocus />
          </label>
          <button className="btn btn-ink" type="button" disabled={totalInput === ""} onClick={() => { p.onEdit({ field: "total", value: Number(totalInput) }); setEditing(null); setTotalInput(""); }}>Set</button>
        </div>
      )}
      {editing === "customer" && (
        <div className="editor editor-wrap">
          {candidates.map((c) => (
            <button key={c.id} type="button" className="btn btn-line" onClick={() => { p.onEdit({ field: "customer", value: c.id }); setEditing(null); }}>{c.name}</button>
          ))}
        </div>
      )}
      {editing === "payment_type" && (
        <div className="editor">
          {(["udhaar", "cash", "upi"] as const).map((m) => (
            <button key={m} type="button" className="btn btn-line" onClick={() => { p.onEdit({ field: "payment_type", value: m }); setEditing(null); }}>{m === "upi" ? "UPI" : m}</button>
          ))}
        </div>
      )}

      {isDraft && (
        <>
          <p className="readback">
            <span>“{p.readback}”</span>
            <button type="button" className="link" onClick={p.onSpeak}>Play</button>
          </p>
          <div className="actions">
            <button type="button" className="btn btn-emerald" disabled={p.busy || hard.length > 0} onClick={p.onConfirm}>
              {hard.length > 0 ? "Fix the highlighted field first" : e.review_reasons.length > 0 ? "Yes, this is correct" : "Haan, sahi hai"}
            </button>
            <button type="button" className="btn btn-line" disabled={p.busy} onClick={p.onReject}>Nahi</button>
          </div>
          <p className="hint">Say “haan” or “nahi”, speak just the fix (“Total 165 hai”), or tap a highlighted field.</p>
        </>
      )}
    </section>
  );
}

export function ReceiptCard({ receipt }: { receipt: Receipt }) {
  return (
    <section className="card receipt">
      <h2 className="h2">Receipt</h2>
      <pre className="receipt-text">{receipt.text}</pre>
      <div className="actions">
        <a className="btn btn-whatsapp" href={receipt.whatsapp_url} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
        {receipt.pay_page_url && <a className="btn btn-line" href={receipt.pay_page_url} target="_blank" rel="noopener noreferrer">Open pay page</a>}
      </div>
    </section>
  );
}

export function LedgerList({ ledger, touched }: { ledger: LedgerState; touched: string | null }) {
  const rows = Object.values(ledger.customers).sort((a, b) => b.balance - a.balance);
  return (
    <section className="card ledger">
      <h2 className="h2">{ledger.merchant.name} · Khata</h2>
      <ul className="ledger-list">
        {rows.map((c) => (
          <li key={`${c.id}:${c.balance}`} className={`ledger-row${touched === c.id ? " flash" : ""}`}>
            <span className="ledger-name">{c.name}</span>
            <span className={`ledger-bal ${c.balance > 0 ? "owes" : c.balance < 0 ? "adv" : "clear"}`}>
              {c.balance > 0 ? inr(c.balance) : c.balance < 0 ? `advance ${inr(-c.balance)}` : "clear"}
            </span>
            <span className="ledger-rem">
              {c.reminder.scheduled ? "Reminder on" : c.reminder.cancelled_reason === "paid" ? "Reminder cancelled · paid" : "No reminder"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AuditDrawer({ entry }: { entry: ZaroEntry }) {
  return (
    <details className="card audit">
      <summary>Audit trail · raw transcript → structured entry</summary>
      <ol className="audit-list">
        {entry.audit_trail.map((a, i) => (
          <li key={i}><span className="audit-step">{a.step}</span> {a.detail}</li>
        ))}
      </ol>
      <details>
        <summary>Entry JSON</summary>
        <pre className="json">{JSON.stringify({ ...entry, audit_trail: undefined }, null, 2)}</pre>
      </details>
    </details>
  );
}

export function StatsStrip(p: { entries: number; itemised: number; sales: number; drafts: number; voiceMs: number | null; typedMs: number | null }) {
  return (
    <ul className="stats" aria-label="Live session stats">
      <li><strong>{p.entries}</strong> committed</li>
      <li><strong>{p.itemised}/{p.sales}</strong> sales itemised</li>
      <li><strong>{p.drafts}</strong> drafts held</li>
      {p.voiceMs !== null && <li>voice median <strong>{fmtMs(p.voiceMs)}</strong></li>}
      {p.typedMs !== null && <li>typed median <strong>{fmtMs(p.typedMs)}</strong></li>}
    </ul>
  );
}
