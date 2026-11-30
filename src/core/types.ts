import { z } from "zod";

/** Every utterance leaves a trail: raw transcript -> normalised -> corrections -> fields -> gate decision. */
export const AuditStepSchema = z.enum([
  "capture", "normalize", "corrections", "parse", "match", "gate", "patch", "confirm", "reject", "commit",
]);
export const AuditEventSchema = z.object({
  ts: z.string(),
  step: AuditStepSchema,
  detail: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const ConfidenceSchema = z.number().min(0).max(1);

/** A value plus how sure we are about it. Domain schemas build on this. */
export function scored<T extends z.ZodTypeAny>(value: T) {
  return z.object({
    value,
    confidence_score: ConfidenceSchema,
    needs_review: z.boolean(),
    note: z.string().optional(),
  });
}

export type Clock = () => Date;
