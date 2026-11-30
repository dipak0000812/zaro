import { addAudit, confirmDraft, rejectEntry } from "../adapters/kirana/entry";
import { extractEntry } from "../adapters/kirana/extract";
import { createDemoLedger } from "../adapters/kirana/demo";
import { applyEntry, isLikelyDuplicate, type Customer, type LedgerState } from "../adapters/kirana/ledger";
import { applyFieldEdit, patchDraft, type FieldEdit } from "../adapters/kirana/patch";
import { interpretDraftReply } from "../adapters/kirana/reply";
import { ZaroEntrySchema, type ZaroEntry } from "../adapters/kirana/schema";
import type { Clock } from "../core/types";

export interface Session {
  ledger: LedgerState;
  /** open Voice Drafts, newest last; confirm/patch act on the newest */
  drafts: ZaroEntry[];
  rejected: ZaroEntry[];
  undo: { entry: ZaroEntry; prev: Customer } | null;
  last_touched: string | null;
  stats: { voice_ms: number[]; typed_ms: number[] };
}

export const newSession = (): Session => ({
  ledger: createDemoLedger(),
  drafts: [],
  rejected: [],
  undo: null,
  last_touched: null,
  stats: { voice_ms: [], typed_ms: [] },
});

const customersOf = (s: Session) => Object.values(s.ledger.customers);

export type Route = { type: "new" | "confirm" | "reject" | "patch" };

/** With an open draft, a spoken reply is a yes/no, a short patch, or (if it is a whole new sentence) a new entry. */
export function routeUtterance(s: Session, transcript: string): Route {
  if (s.drafts.length === 0) return { type: "new" };
  const reply = interpretDraftReply(transcript);
  if (reply === "confirm") return { type: "confirm" };
  if (reply === "reject") return { type: "reject" };
  const probe = extractEntry(transcript, { merchantId: s.ledger.merchant.id, customers: customersOf(s), newId: () => "probe" });
  const looksNew = probe.items.length > 0 || (probe.kind === "payment" && probe.customer.value !== null);
  return { type: looksNew ? "new" : "patch" };
}

export interface Outcome {
  kind: "committed" | "drafted" | "patched" | "rejected" | "undone" | "error";
  entry?: ZaroEntry;
  balance_after?: number;
  duplicate?: boolean;
  error?: string;
}

function commitVerified(s: Session, entry: ZaroEntry, now: Clock): { session: Session; outcome: Outcome } {
  const cid = entry.customer.value;
  const prev = cid ? s.ledger.customers[cid] : undefined;
  if (!cid || !prev) return { session: { ...s, drafts: [...s.drafts, { ...entry, status: "draft" }] }, outcome: { kind: "error", error: "unknown_customer" } };
  const duplicate = isLikelyDuplicate(s.ledger, entry);
  const committed = addAudit(entry, { step: "commit", detail: "applied to ledger" }, now);
  const r = applyEntry(s.ledger, committed);
  if (!r.ok) return { session: { ...s, drafts: [...s.drafts, { ...entry, status: "draft" }] }, outcome: { kind: "error", error: r.error } };
  return {
    session: { ...s, ledger: r.state, undo: { entry: committed, prev }, last_touched: cid },
    outcome: { kind: "committed", entry: committed, balance_after: r.customer.balance, duplicate },
  };
}

/** A freshly parsed entry: verified ones hit the ledger (with undo), everything else becomes a Voice Draft. */
export function commitNew(s: Session, entry: ZaroEntry, now: Clock = () => new Date()): { session: Session; outcome: Outcome } {
  if (entry.status === "verified") return commitVerified({ ...s }, entry, now);
  return { session: { ...s, drafts: [...s.drafts, entry], undo: null }, outcome: { kind: "drafted", entry } };
}

export function confirmLatest(s: Session, by: "voice" | "tap", now: Clock = () => new Date()): { session: Session; outcome: Outcome } {
  const target = s.drafts.at(-1);
  if (!target) return { session: s, outcome: { kind: "error", error: "no_draft" } };
  const c = confirmDraft(target, by, now);
  if (!c.ok) return { session: s, outcome: { kind: "error", error: c.error, entry: target } };
  return commitVerified({ ...s, drafts: s.drafts.slice(0, -1) }, c.entry, now);
}

export function rejectLatest(s: Session, by: "voice" | "tap", now: Clock = () => new Date()): { session: Session; outcome: Outcome } {
  const target = s.drafts.at(-1);
  if (!target) return { session: s, outcome: { kind: "error", error: "no_draft" } };
  const r = rejectEntry(target, by, now);
  if (!r.ok) return { session: s, outcome: { kind: "error", error: r.error } };
  return { session: { ...s, drafts: s.drafts.slice(0, -1), rejected: [...s.rejected, r.entry].slice(-20), undo: null }, outcome: { kind: "rejected", entry: r.entry } };
}

export function patchLatest(s: Session, transcript: string, now: Clock = () => new Date()): { session: Session; outcome: Outcome } {
  const target = s.drafts.at(-1);
  if (!target) return { session: s, outcome: { kind: "error", error: "no_draft" } };
  const p = patchDraft(target, transcript, { customers: customersOf(s), now });
  if (!p.ok) return { session: s, outcome: { kind: "error", error: p.error, entry: target } };
  return { session: { ...s, drafts: [...s.drafts.slice(0, -1), p.entry] }, outcome: { kind: "patched", entry: p.entry } };
}

export function editLatestField(s: Session, edit: FieldEdit, now: Clock = () => new Date()): { session: Session; outcome: Outcome } {
  const target = s.drafts.at(-1);
  if (!target) return { session: s, outcome: { kind: "error", error: "no_draft" } };
  const p = applyFieldEdit(target, edit, { customers: customersOf(s), now });
  if (!p.ok) return { session: s, outcome: { kind: "error", error: p.error, entry: target } };
  return { session: { ...s, drafts: [...s.drafts.slice(0, -1), p.entry] }, outcome: { kind: "patched", entry: p.entry } };
}

/** Reverts the last auto-commit (UI offers this for 5 s). Restores the customer exactly and keeps the entry as rejected for audit. */
export function undoLast(s: Session): { session: Session; outcome: Outcome } {
  if (!s.undo) return { session: s, outcome: { kind: "error", error: "nothing_to_undo" } };
  const { entry, prev } = s.undo;
  const undone: ZaroEntry = addAudit({ ...entry, status: "rejected" }, { step: "reject", detail: "undone by shopkeeper" });
  return {
    session: {
      ...s,
      ledger: { ...s.ledger, customers: { ...s.ledger.customers, [prev.id]: prev }, entries: s.ledger.entries.filter((e) => e.id !== entry.id) },
      rejected: [...s.rejected, undone].slice(-20),
      undo: null,
      last_touched: prev.id,
    },
    outcome: { kind: "undone", entry: undone },
  };
}

export function recordLatency(s: Session, kind: "voice" | "typed", ms: number): Session {
  const key = kind === "voice" ? "voice_ms" : "typed_ms";
  return { ...s, stats: { ...s.stats, [key]: [...s.stats[key], Math.round(ms)].slice(-20) } };
}

export const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
};

export const serializeSession = (s: Session): string => JSON.stringify({ ...s, undo: null });

/** Corrupt or tampered storage never crashes the app: anything invalid resets to the demo ledger. */
export function loadSession(json: string | null): Session {
  if (!json) return newSession();
  try {
    const o = JSON.parse(json) as Session;
    const ok =
      o?.ledger?.merchant?.id && typeof o.ledger.customers === "object" &&
      [o.ledger.entries, o.drafts, o.rejected].every((arr) => Array.isArray(arr) && arr.every((e) => ZaroEntrySchema.safeParse(e).success)) &&
      Array.isArray(o.stats?.voice_ms) && Array.isArray(o.stats?.typed_ms);
    return ok ? { ...o, undo: null } : newSession();
  } catch {
    return newSession();
  }
}
