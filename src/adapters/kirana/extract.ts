import { canon, normalizeTranscript, tokenize } from "../../core/canon";
import { resolveCorrections } from "../../core/corrections";
import { COMMIT_THRESHOLD } from "../../core/gate";
import { dice } from "../../core/fuzzy";
import { parseNumberSpans, type NumberSpan } from "../../core/numbers";
import type { AuditEvent, Clock } from "../../core/types";
import { finalizeEntry, NOTE_MULTI_CUSTOMER, NOTE_PER_UNIT_RATE, NOTE_UNCLEAR_TOTAL } from "./entry";
import * as L from "./lexicon";
import type { Customer } from "./ledger";
import type { Item, PaymentType, Unit, ZaroEntry } from "./schema";

export interface ExtractContext {
  merchantId: string;
  customers: Customer[];
  now?: Clock;
  newId?: () => string;
}

let idCounter = 0;
export const defaultId = () => `ze_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const sf = <T,>(value: T, confidence: number, note?: string) => ({
  value,
  confidence_score: round2(confidence),
  needs_review: value === null || confidence < COMMIT_THRESHOLD,
  ...(note ? { note } : {}),
});

/* ---------- customer ---------- */

export interface CustomerMatch {
  id: string | null;
  confidence: number;
  candidates: { id: string; name: string; score: number }[];
  exact?: boolean;
}

const aliasTokens = (a: string) => tokenize(normalizeTranscript(a)).map(canon);

/** Token-set fuzzy match of the spoken name phrase against each customer's aliases. Never guesses between near-ties. */
export function matchCustomer(phrase: string[], customers: Customer[]): CustomerMatch {
  const P = phrase.map(canon).filter(Boolean);
  if (P.length === 0) return { id: null, confidence: 0.2, candidates: [], exact: false };
  const ranked = customers
    .map((c) => {
      const al = c.aliases.map(aliasTokens);
      return { c, score: Math.max(...al.map((x) => dice(P, x))), exact: al.some((x) => dice(P, x, 1) >= 0.999) };
    })
    .sort((a, b) => b.score - a.score);
  const candidates = ranked
    .filter((r) => r.score >= 0.5)
    .slice(0, 3)
    .map((r) => ({ id: r.c.id, name: r.c.name, score: round2(r.score) }));
  const top = ranked[0];
  const second = ranked[1];
  if (!top || top.score < 0.6) return { id: null, confidence: 0.2, candidates, exact: false };
  if (second && top.score - second.score < 0.2) return { id: null, confidence: 0.5, candidates, exact: false };
  const raw = 0.5 + 0.47 * top.score;
  return { id: top.c.id, confidence: top.exact ? raw : Math.min(0.8, raw), candidates, exact: top.exact };
}

/** Detects when a single sentence mentions two or more distinct customers via their aliases. */
function detectMultipleCustomers(
  tokens: string[],
  customers: Customer[],
): { multi: boolean; candidates: { id: string; name: string; score: number }[] } {
  const C = tokens.map(canon);
  const hits: Array<{ c: Customer; start: number; end: number }> = [];
  for (const c of customers) {
    for (const a of c.aliases) {
      const A = tokenize(a).map(canon).filter(Boolean);
      if (A.length === 0) continue;
      for (let i = 0; i <= C.length - A.length; i++) {
        if (A.every((tok, k) => C[i + k] === tok)) {
          hits.push({ c, start: i, end: i + A.length });
        }
      }
    }
  }
  hits.sort((a, b) => (b.end - b.start) - (a.end - a.start));
  const used = new Set<number>();
  const picked: Customer[] = [];
  for (const h of hits) {
    if (picked.some((p) => p.id === h.c.id)) continue;
    let overlaps = false;
    for (let i = h.start; i < h.end; i++) {
      if (used.has(i)) { overlaps = true; break; }
    }
    if (overlaps) continue;
    for (let i = h.start; i < h.end; i++) used.add(i);
    picked.push(h.c);
  }
  if (picked.length < 2) return { multi: false, candidates: [] };
  return {
    multi: true,
    candidates: picked.slice(0, 3).map((c) => ({ id: c.id, name: c.name, score: 0.9 })),
  };
}

/** The spoken name is everything before the first particle (ko/ne/...), number, unit, item or payment word. */
export function customerPhrase(tokens: string[], spans: NumberSpan[]): { phrase: string[]; particle: string | null } {
  const starts = new Set(spans.map((s) => s.start));
  const phrase: string[] = [];
  let particle: string | null = null;
  for (let i = 0; i < tokens.length && phrase.length < 5; i++) {
    const t = tokens[i];
    const c = canon(t);
    if (L.PARTICLES.has(c)) { particle = c; break; }
    if (starts.has(i) || L.UNITS.has(c) || L.PAYMENT_WORDS.has(c) || L.isItemStart(tokens, i) || t === "," || t === "…") break;
    if (!L.FILLERS.has(c)) phrase.push(c);
  }
  return { phrase, particle };
}

/* ---------- number roles ---------- */

interface Role {
  span: NumberSpan;
  kind: "qty" | "money";
  isRate?: boolean;
  unit?: { unit: Unit; factor: number };
  unitIdx?: number;
  unrecognizedFollower?: boolean;
}

function isPerUnitRate(tokens: string[], span: NumberSpan): boolean {
  const t0 = tokens[span.end] !== undefined ? canon(tokens[span.end]) : "";
  const t1 = tokens[span.end + 1] !== undefined ? canon(tokens[span.end + 1]) : "";
  const t2 = tokens[span.end + 2] !== undefined ? canon(tokens[span.end + 2]) : "";
  const isPerWord = (w: string) => w === "per" || w === "prati";
  const isUnit = (w: string) => w !== "" && L.UNITS.has(w);
  const isMoney = (w: string) => w !== "" && L.MONEY_WORDS.has(w);
  const isGen = (w: string) => w === "ka" || w === "ke" || w === "ki";
  if (isPerWord(t0) && isUnit(t1)) return true;
  if (isMoney(t0) && isUnit(t1)) return true;
  if (isMoney(t0) && isPerWord(t1) && isUnit(t2)) return true;
  if (isMoney(t0) && isGen(t1) && (isUnit(t2) || t2 === "hisab")) return true;
  if (isGen(t0) && isUnit(t1)) return true;
  return false;
}

const MONEY_WORD_SPELLINGS = new Set([
  ...L.MONEY_WORDS,
  "ruppe", "ruppee", "rupees", "rupee", "rupya", "rupye", "rupiya", "rupaye", "rupay", "rupaya", "rs", "inr",
]);
const TRANSACTION_VERBS = new Set(["liya", "liye", "lia", "le", "lo", "leta", "leti"]);
const TIME_WORDS = new Set(["aaj", "kal", "parso", "subah", "shaam"]);

function classify(tokens: string[], spans: NumberSpan[]): Role[] {
  return spans.map((span): Role => {
    if (isPerUnitRate(tokens, span)) return { span, kind: "money", isRate: true };
    const nextTok = tokens[span.end];
    const nextC = nextTok === undefined ? undefined : canon(nextTok);
    const prevC = span.start > 0 ? canon(tokens[span.start - 1]) : undefined;
    if (nextC && L.UNITS.has(nextC)) return { span, kind: "qty", unit: L.UNITS.get(nextC)!, unitIdx: span.end };
    if (prevC && (L.MONEY_WORDS.has(prevC) || MONEY_WORD_SPELLINGS.has(prevC) || L.TOTAL_MARKERS.has(prevC))) return { span, kind: "money" };
    const moneyish =
      nextTok === undefined || nextTok === "," || nextTok === "…" ||
      (nextC !== undefined &&
        [L.MONEY_WORDS, MONEY_WORD_SPELLINGS, L.PAYMENT_WORDS, L.AUX_WORDS, L.PARTICLES, L.PAYMENT_VERBS, TRANSACTION_VERBS, TIME_WORDS, L.CONNECTORS].some((s) => s.has(nextC)));
    if (moneyish) return { span, kind: "money" };

    const isNextKnownItem = nextC !== undefined && (L.ITEMS.has(nextC) || L.isItemStart(tokens, span.end));
    const isPrevKnownItem = prevC !== undefined && L.ITEMS.has(prevC);
    if (isNextKnownItem || isPrevKnownItem) {
      return { span, kind: "qty", unit: { unit: "pcs", factor: 1 } };
    }

    return { span, kind: "money", unrecognizedFollower: true };
  });
}

const isBoundary = (t: string) =>
  t === "," || t === "…" ||
  [L.PARTICLES, L.CONNECTORS, L.PAYMENT_WORDS, L.PAYMENT_VERBS, L.MONEY_WORDS, L.TOTAL_MARKERS, L.AUX_WORDS, L.CUES, MONEY_WORD_SPELLINGS, TRANSACTION_VERBS, TIME_WORDS].some((s) => s.has(canon(t)));

const titleCase = (s: string) => s.replace(/\b\w/g, (m) => m.toUpperCase());

interface ItemDraft extends Item { _start: number; _end: number }

function buildItems(tokens: string[], roles: Role[]): ItemDraft[] {
  const roleStarts = new Set(roles.map((r) => r.span.start));
  const items: ItemDraft[] = [];
  for (const r of roles.filter((x) => x.kind === "qty")) {
    const hasUnit = r.unitIdx !== undefined;
    const nameStart = hasUnit ? (r.unitIdx as number) + 1 : r.span.end;
    const nameTokens: string[] = [];
    let j = nameStart;
    while (j < tokens.length && nameTokens.length < 3 && !isBoundary(tokens[j]) && !roleStarts.has(j)) {
      nameTokens.push(tokens[j]);
      j++;
    }
    const key = nameTokens.map(canon).join(" ");
    let name = L.ITEMS.get(key);
    let conf = 0.95;
    let note: string | undefined;
    if (!name && nameTokens.length > 1 && L.ITEMS.has(canon(nameTokens[0]))) {
      name = `${L.ITEMS.get(canon(nameTokens[0]))} ${nameTokens.slice(1).join(" ")}`;
    }
    if (!name && r.span.start > 0) {
      const prev = canon(tokens[r.span.start - 1]);
      if (L.ITEMS.has(prev)) {
        name = L.ITEMS.get(prev);
        conf = 0.95;
      }
    }
    if (!name && hasUnit && nameTokens.length > 0) {
      name = titleCase(nameTokens.join(" "));
      conf = 0.75;
      note = "item not in lexicon";
    }
    if (!name) continue;

    const lowerName = name.toLowerCase();
    if (MONEY_WORD_SPELLINGS.has(lowerName) || TRANSACTION_VERBS.has(lowerName) || TIME_WORDS.has(lowerName)) {
      continue;
    }

    const u = r.unit ?? { unit: "pcs" as Unit, factor: 1 };
    items.push({
      name,
      qty: round2(r.span.value * u.factor) || null,
      unit: u.unit,
      spoken_qty: tokens.slice(r.span.start, hasUnit ? (r.unitIdx as number) + 1 : r.span.end).join(" "),
      amount: null,
      amount_confidence: null,
      confidence_score: conf,
      needs_review: conf < COMMIT_THRESHOLD,
      ...(note ? { note } : {}),
      _start: r.span.start,
      _end: j,
    });
  }
  return items;
}


/** Shared by the deterministic extractor and the LLM grounding path. */
export function prepareTranscript(raw: string) {
  const normalized = normalizeTranscript(raw);
  const fixed = resolveCorrections(tokenize(normalized), { cues: L.CUES, units: L.UNIT_KEYS });
  const corrections = fixed.corrections.map((c) => ({
    applies_to: (c.followed_by_unit ? "quantity" : "amount") as "quantity" | "amount",
    from: c.from, to: c.to, cue: c.cue,
  }));
  const tokens = fixed.tokens;
  return { normalized, tokens, corrections, spans: parseNumberSpans(tokens) };
}

/** Payment mode comes from words actually spoken, never from a model's opinion. */
export function detectPaymentType(words: string[], kind: "sale" | "payment"): { type: PaymentType; confidence: number; note: string } {
  const has = (set: Set<string>) => words.some((w) => set.has(w));
  const modes: PaymentType[] = [];
  if (has(L.UDHAAR_WORDS)) modes.push("udhaar");
  if (has(L.CASH_WORDS)) modes.push("cash");
  if (has(L.UPI_WORDS)) modes.push("upi");
  if (modes.length === 1 && !(kind === "payment" && modes[0] === "udhaar")) return { type: modes[0], confidence: 0.95, note: "" };
  if (modes.length > 1) return { type: "unspecified", confidence: 0.5, note: "conflicting payment words" };
  return { type: "unspecified", confidence: kind === "payment" ? 0.95 : 0.5, note: "payment mode not stated" };
}

/* ---------- main ---------- */

export function extractEntry(raw: string, ctx: ExtractContext): ZaroEntry {
  const now = ctx.now ?? (() => new Date());
  const audit: AuditEvent[] = [];
  const log = (step: AuditEvent["step"], detail: string, data?: Record<string, unknown>) =>
    audit.push({ ts: now().toISOString(), step, detail, ...(data ? { data } : {}) });

  log("capture", "Transcript received", { raw });
  const prep = prepareTranscript(raw);
  const { normalized, corrections, tokens, spans } = prep;
  log("normalize", "Devanagari/Hinglish normalised to Roman", { normalized });
  if (corrections.length) log("corrections", `${corrections.length} self-correction(s) resolved`, { corrections });
  const roles = classify(tokens, spans);
  log("parse", `${spans.length} number(s) found`, {
    tokens,
    numbers: spans.map((s) => ({ text: tokens.slice(s.start, s.end).join(" "), value: s.value })),
  });

  // customer
  const { phrase, particle } = customerPhrase(tokens, spans);
  const multi = detectMultipleCustomers(tokens, ctx.customers);
  const match = multi.multi
    ? { id: null, confidence: 0.4, candidates: multi.candidates, note: NOTE_MULTI_CUSTOMER }
    : (() => {
        const m = matchCustomer(phrase, ctx.customers);
        return {
          ...m,
          note: m.id && !m.exact ? `fuzzy match: heard "${phrase.join(" ")}"` : undefined,
        };
      })();
  log("match", multi.multi ? "multiple customers mentioned" : match.id ? `customer matched: ${match.id}` : "customer not resolved", {
    phrase,
    candidates: match.candidates,
  });

  // items + kind
  const items = buildItems(tokens, roles);
  const words = tokens.map(canon);
  const payVerb = words.some((w) => L.PAYMENT_VERBS.has(w));
  const hasUdhaar = words.some((w) => L.UDHAAR_WORDS.has(w));
  const hasLiya = words.some((w) => TRANSACTION_VERBS.has(w));
  const kind = !hasUdhaar && !hasLiya && items.length === 0 && (particle === canon("ne") || payVerb) ? "payment" : "sale";

  // money
  const moneyRoles = roles.filter((r) => r.kind === "money");
  const hasRate = moneyRoles.some((r) => r.isRate);
  const nonRateMoney = moneyRoles.filter((r) => !r.isRate);
  const explicit = nonRateMoney.find((r) => r.span.start > 0 && L.TOTAL_MARKERS.has(canon(tokens[r.span.start - 1])));
  const uniqueNonRate = Array.from(new Set(nonRateMoney.map((r) => r.span.value)));
  const totalRole = explicit ?? (uniqueNonRate.length === 1 && !hasRate ? nonRateMoney[0] : undefined);

  let assignedMoney = 0;
  if (kind === "sale") {
    for (const r of nonRateMoney.filter((x) => x !== totalRole)) {
      const owner = [...items].reverse().find((it) => it._end <= r.span.start);
      if (owner && owner.amount === null) {
        owner.amount = r.span.value;
        owner.amount_confidence = r.span.confidence;
        assignedMoney++;
      }
    }
  }

  let totalValue: number | null = null;
  let totalConf = 0;
  let totalNote: string | undefined;
  if (totalRole && (kind === "sale" || nonRateMoney.length === 1)) {
    if (totalRole.span.value === 0) {
      totalValue = null;
      totalConf = 0;
      totalNote = undefined;
    } else if (totalRole.unrecognizedFollower) {
      totalValue = null;
      totalConf = 0;
      totalNote = NOTE_UNCLEAR_TOTAL;
    } else {
      totalValue = totalRole.span.value;
      totalConf = totalRole.span.confidence;
      const c = corrections.find((x) => x.applies_to === "amount" && x.to === totalValue);
      if (c) { totalConf *= 0.95; totalNote = `self-corrected ${c.from} -> ${c.to}`; }
    }
  } else if (kind === "sale" && items.length > 0 && items.every((i) => i.amount !== null) && assignedMoney === nonRateMoney.length) {
    totalValue = round2(items.reduce((a, i) => a + (i.amount as number), 0));
    totalConf = 0.9;
    totalNote = "derived from spoken item prices";
  } else if (kind === "sale" && hasRate && !explicit) {
    totalNote = NOTE_PER_UNIT_RATE;
  } else if (uniqueNonRate.length > 1) {
    totalNote = NOTE_UNCLEAR_TOTAL;
  }

  const pt = detectPaymentType(words, kind);
  const payType = pt.type;
  const payConf = pt.confidence;
  const payNote = pt.note;

  const base: ZaroEntry = {
    id: (ctx.newId ?? defaultId)(),
    merchant_id: ctx.merchantId,
    created_at: now().toISOString(),
    status: "draft",
    kind,
    raw_transcript: raw,
    normalized_transcript: normalized,
    customer: sf(match.id, match.confidence, match.note),
    customer_candidates: match.candidates,
    items: items.map(({ _start, _end, ...it }) => it),
    total: sf(totalValue, totalConf, totalNote),
    payment_type: sf(payType, payConf, payNote || undefined),
    corrections_applied: corrections,
    needs_review: true,
    review_reasons: [],
    min_confidence: 0,
    audit_trail: audit,
  };
  return finalizeEntry(base, { customers: ctx.customers, autoCommit: true, now });
}
