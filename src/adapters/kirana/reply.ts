import { canon, normalizeTranscript, tokenize } from "../../core/canon";

const set = (w: string[]) => new Set(w.map(canon));
const AFFIRM = set(["haan", "han", "ha", "ji", "sahi", "hai", "theek", "thik", "yes", "yeah", "ok", "okay", "confirm", "done", "bilkul", "pakka", "correct", "right"]);
const REJECT = set(["nahi", "nahin", "nai", "no", "cancel", "galat", "reject", "hatao", "delete", "sab", "dobara", "phir", "se", "baar"]);

/**
 * Reply to a "Sahi hai?" readback. Anything containing a number, name or other content is "other"
 * (so "145 nahi 165" and "Sharma Medical" are patches, never a bare yes/no).
 */
export function interpretDraftReply(transcript: string): "confirm" | "reject" | "other" {
  const words = tokenize(normalizeTranscript(transcript)).filter((t) => t !== "," && t !== "…").map(canon);
  if (words.length === 0) return "other";
  if (words.every((w) => AFFIRM.has(w))) return "confirm";
  if (words.every((w) => REJECT.has(w)) && words.some((w) => ["nahi", "nahin", "nai", "no", "cancel", "galat", "reject", "hatao", "delete"].map(canon).includes(w))) return "reject";
  return "other";
}
