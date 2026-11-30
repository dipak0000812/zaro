import { z } from "zod";
import { canon, tokenize, normalizeTranscript } from "../../core/canon";
import { sim } from "../../core/fuzzy";
import type { AuditEvent } from "../../core/types";
import { COMMIT_THRESHOLD } from "../../core/gate";
import { finalizeEntry } from "./entry";
import { defaultId, detectPaymentType, matchCustomer, prepareTranscript, round2, sf, type ExtractContext } from "./extract";
import * as L from "./lexicon";
import { formatQty } from "./receipt";
import type { Unit, ZaroEntry } from "./schema";

/** What we ask an LLM to return. It is a *proposal*; nothing here reaches the ledger until grounded. */
export const LlmExtractionSchema = z.object({
  kind: z.enum(["sale", "payment"]).default("sale"),
  customer_phrase: z.string().max(80).nullable().default(null),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        qty: z.number().positive().nullable().default(null),
        unit: z.enum(["kg", "g", "l", "ml", "pcs", "packet", "dozen", "carton", "pao"]).nullable().default(null),
        amount: z.number().nonnegative().nullable().default(null),
      }),
    )
    .max(15)
    .default([]),
  total: z.number().nonnegative().nullable().default(null),
});
export type LlmExtraction = z.infer<typeof LlmExtractionSchema>;

const titleCase = (s: string) => s.replace(/\b\w/g, (m) => m.toUpperCase());

/**
 * Number grounding: every number the model returns must exist in the (correction-resolved) transcript.
 * A number the transcript does not contain becomes null, so the entry stays a Voice Draft.
 * Payment mode is recomputed from spoken words; the model's opinion is not used.
 */
export function entryFromExtraction(llm: LlmExtraction, raw: string, ctx: ExtractContext): { entry: ZaroEntry; ungrounded: string[] } {
  const now = ctx.now ?? (() => new Date());
  const audit: AuditEvent[] = [];
  const log = (step: AuditEvent["step"], detail: string, data?: Record<string, unknown>) =>
    audit.push({ ts: now().toISOString(), step, detail, ...(data ? { data } : {}) });
  const ungrounded: string[] = [];

  log("capture", "Transcript received", { raw });
  const { normalized, tokens, corrections, spans } = prepareTranscript(raw);
  log("normalize", "Devanagari/Hinglish normalised to Roman", { normalized });
  if (corrections.length) log("corrections", `${corrections.length} self-correction(s) resolved`, { corrections });

  const followedByUnit = (end: number) => tokens[end] !== undefined && L.UNITS.has(canon(tokens[end]));
  const allValues = new Set(spans.map((s) => round2(s.value)));
  const moneyValues = new Set(spans.filter((s) => !followedByUnit(s.end)).map((s) => round2(s.value)));
  const heard = tokens.map(canon);
  const wasHeard = (word: string) => heard.some((h) => sim(canon(word), h) >= 0.8);

  // customer: phrase must have been spoken, then fuzzy-matched like the deterministic path
  const phraseTokens = llm.customer_phrase ? tokenize(normalizeTranscript(llm.customer_phrase)).filter((t) => /[a-z]/.test(t)).map(canon) : [];
  const phraseGrounded = phraseTokens.length > 0 && phraseTokens.every((p) => heard.some((h) => sim(p, h) >= 0.8));
  if (phraseTokens.length > 0 && !phraseGrounded) ungrounded.push("customer");
  const match = phraseGrounded ? matchCustomer(phraseTokens, ctx.customers) : { id: null, confidence: 0.2, candidates: [] as { id: string; name: string; score: number }[] };
  log("match", match.id ? `customer matched: ${match.id}` : "customer not resolved", { phrase: phraseTokens, candidates: match.candidates });

  // items
  const items = llm.items.map((it) => {
    const unitInfo = it.unit === "pao" ? L.UNITS.get(canon("pao"))! : it.unit ? { unit: it.unit as Unit, factor: 1 } : null;
    let qty: number | null = null;
    let note: string | undefined;
    if (it.qty !== null && allValues.has(round2(it.qty))) qty = round2(it.qty * (unitInfo?.factor ?? 1));
    else if (it.qty !== null) { ungrounded.push(`qty:${it.name}`); note = "quantity not found in transcript"; }

    let amount: number | null = null;
    if (it.amount !== null && moneyValues.has(round2(it.amount))) amount = round2(it.amount);
    else if (it.amount !== null) { ungrounded.push(`item_amount:${it.name}`); note = "price not found in transcript"; }
    const span = amount === null ? undefined : spans.find((s) => round2(s.value) === amount);

    const nameTokens = tokenize(normalizeTranscript(it.name)).filter((t) => /[a-z]/.test(t));
    const known = L.ITEMS.get(nameTokens.map(canon).join(" ")) ?? (nameTokens[0] ? L.ITEMS.get(canon(nameTokens[0])) : undefined);
    const nameHeard = nameTokens.length > 0 && nameTokens.every(wasHeard);
    let conf = known ? 0.95 : 0.75;
    if (!nameHeard && !known) { conf = 0.3; note = note ?? "item name not heard"; }
    const unit = unitInfo?.unit ?? null;
    return {
      name: known ?? titleCase(it.name),
      qty,
      unit,
      spoken_qty: qty !== null && unit ? formatQty(qty, unit) : null,
      amount,
      amount_confidence: span ? span.confidence : null,
      confidence_score: conf,
      needs_review: conf < COMMIT_THRESHOLD,
      ...(note ? { note } : {}),
    };
  });

  const kind = llm.kind === "payment" && items.length === 0 ? "payment" : "sale";

  // total
  let totalValue: number | null = null;
  let totalConf = 0;
  let totalNote: string | undefined;
  if (llm.total !== null && moneyValues.has(round2(llm.total))) {
    totalValue = round2(llm.total);
    const span = spans.find((s) => round2(s.value) === totalValue && !followedByUnit(s.end));
    totalConf = span?.confidence ?? 0.9;
    const c = corrections.find((x) => x.applies_to === "amount" && x.to === totalValue);
    if (c) { totalConf *= 0.95; totalNote = `self-corrected ${c.from} -> ${c.to}`; }
  } else if (llm.total !== null) {
    ungrounded.push("total");
    totalNote = "number not found in transcript";
  } else if (kind === "sale" && items.length > 0 && items.every((i) => i.amount !== null)) {
    totalValue = round2(items.reduce((a, i) => a + (i.amount as number), 0));
    totalConf = 0.9;
    totalNote = "derived from spoken item prices";
  }

  const pt = detectPaymentType(heard, kind);
  log("parse", `LLM proposal grounded against ${spans.length} spoken number(s)`, { engine: "llm", ungrounded, numbers: [...allValues] });

  const base: ZaroEntry = {
    id: (ctx.newId ?? defaultId)(),
    merchant_id: ctx.merchantId,
    created_at: now().toISOString(),
    status: "draft",
    kind,
    raw_transcript: raw,
    normalized_transcript: normalized,
    customer: sf(match.id, match.confidence),
    customer_candidates: match.candidates,
    items,
    total: sf(totalValue, totalConf, totalNote),
    payment_type: sf(pt.type, pt.confidence, pt.note || undefined),
    corrections_applied: corrections,
    needs_review: true,
    review_reasons: [],
    min_confidence: 0,
    audit_trail: audit,
  };
  return { entry: finalizeEntry(base, { customers: ctx.customers, autoCommit: true, now }), ungrounded };
}
