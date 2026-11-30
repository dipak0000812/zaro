import { extractEntry, type ExtractContext } from "../adapters/kirana/extract";
import { entryFromExtraction, type LlmExtraction } from "../adapters/kirana/ground";
import type { ZaroEntry } from "../adapters/kirana/schema";

export interface ParseResult {
  entry: ZaroEntry;
  engine: "deterministic" | "llm_grounded";
  fallback_reason?: string;
}

/** Higher = better. A verified entry always beats a draft; fewer review reasons beat more. */
export function score(e: ZaroEntry): number {
  return (e.status === "verified" ? 100 : 50) - e.review_reasons.length * 10 + (e.customer.value ? 5 : 0) + (e.total.value !== null ? 5 : 0);
}

/**
 * Deterministic first. The LLM is consulted only when that leaves a draft, its numbers are grounded
 * against the transcript, and its entry is used only if strictly better. Any failure returns the
 * deterministic entry, so the endpoint never errors on valid input.
 */
export async function parseUtterance(
  transcript: string,
  ctx: ExtractContext,
  llm?: (t: string) => Promise<LlmExtraction>,
): Promise<ParseResult> {
  const det = extractEntry(transcript, ctx);
  if (det.status === "verified") return { entry: det, engine: "deterministic" };
  if (!llm) return { entry: det, engine: "deterministic", fallback_reason: "no_llm_key" };

  let proposal: LlmExtraction;
  try {
    proposal = await llm(transcript);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    return { entry: det, engine: "deterministic", fallback_reason: `llm_error:${msg.slice(0, 60)}` };
  }
  const { entry, ungrounded } = entryFromExtraction(proposal, transcript, ctx);
  if (score(entry) > score(det)) {
    return { entry, engine: "llm_grounded", ...(ungrounded.length ? { fallback_reason: `ungrounded:${ungrounded.join(",")}` } : {}) };
  }
  return { entry: det, engine: "deterministic", fallback_reason: ungrounded.length ? `ungrounded:${ungrounded.join(",")}` : "llm_not_better" };
}
