import { canon, normalizeTranscript, tokenize } from "../../core/canon";
import { resolveCorrections } from "../../core/corrections";
import { parseNumberSpans } from "../../core/numbers";
import type { Clock } from "../../core/types";
import { addAudit, finalizeEntry } from "./entry";
import { customerPhrase, matchCustomer } from "./extract";
import * as L from "./lexicon";
import type { Customer } from "./ledger";
import type { ZaroEntry } from "./schema";

export type PatchResult = { ok: true; entry: ZaroEntry; changed: string[] } | { ok: false; error: string };

/**
 * Fast partial correction on an open Voice Draft. A short follow-up ("Total 165 hai", "Sharma Medical",
 * "udhaar") patches that draft; it never creates a second entry. The patched draft stays a draft and is
 * re-read for a fresh "Sahi hai?" before it can be confirmed.
 */
export function patchDraft(entry: ZaroEntry, transcript: string, ctx: { customers: Customer[]; now?: Clock }): PatchResult {
  if (entry.status !== "draft") return { ok: false, error: "not_a_draft" };
  const normalized = normalizeTranscript(transcript);
  const fixed = resolveCorrections(tokenize(normalized), { cues: L.CUES, units: L.UNIT_KEYS });
  const tokens = fixed.tokens;
  const spans = parseNumberSpans(tokens);
  const words = tokens.map(canon);

  let next: ZaroEntry = { ...entry };
  const changed: string[] = [];

  // 1) amount: exactly one bare number (not a quantity) patches the total
  const bare = spans.filter((s) => !(tokens[s.end] !== undefined && L.UNITS.has(canon(tokens[s.end]))));
  if (bare.length === 1) {
    const s = bare[0];
    next = { ...next, total: { value: s.value, confidence_score: s.confidence, needs_review: false, note: "patched by voice" } };
    changed.push("total");
  }

  // 2) customer: only when unresolved; match within the earlier candidates first
  if (entry.customer.value === null) {
    const pool = entry.customer_candidates.length > 1
      ? ctx.customers.filter((c) => entry.customer_candidates.some((k) => k.id === c.id))
      : ctx.customers;
    const phrase = customerPhrase(tokens, spans).phrase;
    const m = matchCustomer(phrase.length ? phrase : words.filter((w) => !L.FILLERS.has(w)).slice(0, 5), pool);
    if (m.id) {
      next = { ...next, customer: { value: m.id, confidence_score: Math.round(m.confidence * 100) / 100, needs_review: false, note: "patched by voice" } };
      changed.push("customer");
    }
  }

  // 3) payment type for a sale
  if (entry.kind === "sale" && entry.payment_type.value === "unspecified") {
    const t = words.some((w) => L.UDHAAR_WORDS.has(w)) ? "udhaar" : words.some((w) => L.CASH_WORDS.has(w)) ? "cash" : words.some((w) => L.UPI_WORDS.has(w)) ? "upi" : null;
    if (t) {
      next = { ...next, payment_type: { value: t, confidence_score: 0.95, needs_review: false, note: "patched by voice" } };
      changed.push("payment_type");
    }
  }

  if (changed.length === 0) return { ok: false, error: "nothing_to_patch" };
  next = addAudit(next, { step: "patch", detail: `voice patch: ${changed.join(", ")}`, data: { transcript, normalized, changed } }, ctx.now);
  return { ok: true, entry: finalizeEntry(next, { customers: ctx.customers, autoCommit: false, now: ctx.now }), changed };
}

export type FieldEdit =
  | { field: "total"; value: number }
  | { field: "customer"; value: string }
  | { field: "payment_type"; value: "udhaar" | "cash" | "upi" };

/**
 * Tap-to-edit on a highlighted field. A value typed or tapped by the shopkeeper is not a guess,
 * so it carries confidence 1; the draft still needs its own "haan" before it commits.
 */
export function applyFieldEdit(entry: ZaroEntry, edit: FieldEdit, ctx: { customers: Customer[]; now?: Clock }): PatchResult {
  if (entry.status !== "draft") return { ok: false, error: "not_a_draft" };
  let next: ZaroEntry = { ...entry };
  const note = "edited by tap";
  if (edit.field === "total") {
    if (!Number.isFinite(edit.value) || edit.value < 0 || edit.value > 10_000_000) return { ok: false, error: "invalid_total" };
    next = { ...next, total: { value: Math.round(edit.value * 100) / 100, confidence_score: 1, needs_review: false, note } };
  } else if (edit.field === "customer") {
    if (!ctx.customers.some((c) => c.id === edit.value)) return { ok: false, error: "unknown_customer" };
    next = { ...next, customer: { value: edit.value, confidence_score: 1, needs_review: false, note } };
  } else {
    if (entry.kind !== "sale") return { ok: false, error: "not_a_sale" };
    next = { ...next, payment_type: { value: edit.value, confidence_score: 1, needs_review: false, note } };
  }
  next = addAudit(next, { step: "patch", detail: `tap edit: ${edit.field}`, data: { edit } }, ctx.now);
  return { ok: true, entry: finalizeEntry(next, { customers: ctx.customers, autoCommit: false, now: ctx.now }), changed: [edit.field] };
}
