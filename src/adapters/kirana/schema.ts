import { z } from "zod";
import { AuditEventSchema, scored } from "../../core/types";

export const UnitSchema = z.enum(["kg", "g", "l", "ml", "pcs", "packet", "dozen", "carton"]);
export type Unit = z.infer<typeof UnitSchema>;

export const KindSchema = z.enum(["sale", "payment"]);
export const StatusSchema = z.enum(["draft", "verified", "rejected"]);
export const PaymentTypeSchema = z.enum(["udhaar", "cash", "upi", "unspecified"]);

/** Why an entry is still a Voice Draft. Hard blockers: confirming is refused until each is resolved. */
export const ReviewReasonSchema = z.enum([
  "customer_unknown",
  "customer_ambiguous",
  "customer_fuzzy",
  "multi_customer",
  "total_missing",
  "total_unclear",
  "per_unit_rate",
  "item_sum_mismatch",
  "payment_type_missing",
  "payment_exceeds_balance",
  "amount_unusually_large",
  "credit_limit_or_overdue",
  "low_confidence_field",
]);
export type ReviewReason = z.infer<typeof ReviewReasonSchema>;

export const ItemSchema = z.object({
  name: z.string(),
  qty: z.number().positive().nullable(),
  unit: UnitSchema.nullable(),
  /** exactly what was said, for readback: "ek pao", "aadha kilo" */
  spoken_qty: z.string().nullable(),
  /** null when the price was not spoken. Never guessed. */
  amount: z.number().nonnegative().nullable(),
  amount_confidence: z.number().min(0).max(1).nullable(),
  /** confidence in the item name + quantity (informational; amounts are what gate commits) */
  confidence_score: z.number().min(0).max(1),
  needs_review: z.boolean(),
  note: z.string().optional(),
});
export type Item = z.infer<typeof ItemSchema>;

export const CorrectionSchema = z.object({
  applies_to: z.enum(["amount", "quantity"]),
  from: z.number(),
  to: z.number(),
  cue: z.string(),
});

export const CustomerCandidateSchema = z.object({ id: z.string(), name: z.string(), score: z.number() });

export const ZaroEntrySchema = z.object({
  id: z.string(),
  merchant_id: z.string(),
  created_at: z.string(),
  status: StatusSchema,
  kind: KindSchema,
  raw_transcript: z.string(),
  normalized_transcript: z.string(),
  customer: scored(z.string().nullable()),
  customer_candidates: z.array(CustomerCandidateSchema),
  items: z.array(ItemSchema),
  /** Bill total for a sale, amount received for a payment. */
  total: scored(z.number().nonnegative().nullable()),
  payment_type: scored(PaymentTypeSchema),
  corrections_applied: z.array(CorrectionSchema),
  needs_review: z.boolean(),
  review_reasons: z.array(ReviewReasonSchema),
  min_confidence: z.number().min(0).max(1),
  audit_trail: z.array(AuditEventSchema),
});
export type ZaroEntry = z.infer<typeof ZaroEntrySchema>;
export type PaymentType = z.infer<typeof PaymentTypeSchema>;
