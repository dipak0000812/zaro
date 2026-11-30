import { LlmExtractionSchema, type LlmExtraction } from "../adapters/kirana/ground";

export const SYSTEM_PROMPT = `You extract one shopkeeper ledger entry from a spoken Indian-retail transcript.
The transcript may be Devanagari, Roman Hinglish, English, or mixed with Marathi/Gujarati/Punjabi words.
Return ONLY a JSON object, no prose, with exactly these keys:
{"kind":"sale"|"payment","customer_phrase":string|null,"items":[{"name":string,"qty":number|null,"unit":"kg"|"g"|"l"|"ml"|"pcs"|"packet"|"dozen"|"carton"|"pao"|null,"amount":number|null}],"total":number|null}
Rules:
1. Numbers: copy exactly what was spoken, as digits (ek sau paisath -> 165). NEVER add, subtract, estimate or infer a number. If a price or total was not spoken, use null.
2. Self-corrections: the LAST number said wins ("145 nahi 165" -> 165).
3. customer_phrase: the customer's name exactly as heard (e.g. "Sharma ji corner wale"). null if no name was said. Do not invent or complete names.
4. kind is "payment" only when the customer paid money to the shop (e.g. "Ramesh bhai ne sau rupaye diye"); otherwise "sale".
5. unit "pao" means a quarter kilo: return the qty as spoken (ek pao -> qty 1, unit "pao").
6. total is the bill total or payment amount. Item "amount" is only a price spoken for that single item.
Example: "Ramesh bhai ke naam par do kilo chawal aur ek packet maggi, total 120 udhaar likho"
-> {"kind":"sale","customer_phrase":"Ramesh bhai","items":[{"name":"chawal","qty":2,"unit":"kg","amount":null},{"name":"maggi","qty":1,"unit":"packet","amount":null}],"total":120}`;

/** Models sometimes wrap JSON in code fences; strip them, then validate strictly with zod. */
export function parseLlmJson(text: string): LlmExtraction {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return LlmExtractionSchema.parse(JSON.parse(cleaned));
}

export interface LlmEnv {
  GROQ_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GROQ_MODEL?: string;
  GEMINI_MODEL?: string;
}
type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

// Defaults are NOT verified for the finale date. Set GROQ_MODEL / GEMINI_MODEL explicitly after checking the providers' model lists.
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const DEFAULT_GEMINI_MODEL = "gemini-2.0-flash";

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await run(ctrl.signal); } finally { clearTimeout(t); }
}

export async function callGroq(transcript: string, key: string, model: string, fetchImpl: FetchLike, timeoutMs: number): Promise<LlmExtraction> {
  const res = await withTimeout(timeoutMs, (signal) =>
    fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model, temperature: 0, max_tokens: 400, response_format: { type: "json_object" },
        messages: [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: transcript }],
      }),
      signal,
    }),
  );
  if (!res.ok) throw new Error(`groq_http_${res.status}`);
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content;
  if (!text) throw new Error("groq_empty");
  return parseLlmJson(text);
}

export async function callGemini(transcript: string, key: string, model: string, fetchImpl: FetchLike, timeoutMs: number): Promise<LlmExtraction> {
  const res = await withTimeout(timeoutMs, (signal) =>
    fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: transcript }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 400, responseMimeType: "application/json" },
      }),
      signal,
    }),
  );
  if (!res.ok) throw new Error(`gemini_http_${res.status}`);
  const j = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = j.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("gemini_empty");
  return parseLlmJson(text);
}

/** Small in-memory cap so a public URL cannot burn through an API key (per server instance). */
export function makeLimiter(limit: number, windowMs: number, clock: () => number = Date.now) {
  let stamps: number[] = [];
  return () => {
    const now = clock();
    stamps = stamps.filter((t) => now - t < windowMs);
    if (stamps.length >= limit) return false;
    stamps.push(now);
    return true;
  };
}
const globalLimiter = makeLimiter(30, 60_000);

/** Returns undefined when no key is configured; the caller then stays fully deterministic. */
export function makeLlm(
  env: LlmEnv,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number; allow?: () => boolean } = {},
): ((transcript: string) => Promise<LlmExtraction>) | undefined {
  const fetchImpl = (opts.fetchImpl ?? (fetch as unknown as FetchLike));
  const timeoutMs = opts.timeoutMs ?? 4000;
  const allow = opts.allow ?? globalLimiter;
  const providers: Array<(t: string) => Promise<LlmExtraction>> = [];
  if (env.GROQ_API_KEY) providers.push((t) => callGroq(t, env.GROQ_API_KEY!, env.GROQ_MODEL || DEFAULT_GROQ_MODEL, fetchImpl, timeoutMs));
  if (env.GEMINI_API_KEY) providers.push((t) => callGemini(t, env.GEMINI_API_KEY!, env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL, fetchImpl, timeoutMs));
  if (providers.length === 0) return undefined;
  return async (transcript) => {
    if (!allow()) throw new Error("rate_limited");
    let last: unknown = new Error("no_provider");
    for (const p of providers) {
      try { return await p(transcript); } catch (e) { last = e; }
    }
    throw last;
  };
}
