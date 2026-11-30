# Zaro: Milestone 2 design (parse API, pay page, single-screen app)

## Principles
1. **The demo can never error.** The M1 engine is pure TypeScript, so it runs in the browser. Sample chips never touch the network. Mic and typed input try `/api/parse` (LLM assist) with a 4.5 s timeout and fall back to the same local engine on any failure. No API key is needed for any of the 5 samples.
2. **The LLM can only help, never invent.** Deterministic parser first. If it yields a clean `verified` entry we return it (0 network). Only when it leaves a draft do we ask an LLM, and every number the LLM returns must exist in the transcript (number grounding). An ungrounded number becomes `null`, so the entry stays a draft.
3. **Every number on screen is measured or computed.** Latency is `performance.now()` from mic tap / chip click / first keystroke to the entry rendering. Stats are live counts. No hardcoded claims.

## Data flow
```
Mic (Web Speech hi-IN) | typed fallback | sample chip
        |                      |               |
        |                      |               +--> local extractEntry (no network)
        +----------+-----------+
                   v
        routeUtterance(session, text)  -> confirm | reject | patch | new
                   | new
                   v
        POST /api/parse (4.5 s)  -- fail/timeout/invalid --> local extractEntry
                   v
        server: deterministic -> if verified return
                              -> else LLM (Groq | Gemini) -> ground numbers -> finalizeEntry
                              -> return LLM entry only if strictly better, else deterministic
                   v
        commitNew: verified -> applyEntry (ledger) + 5 s Undo | draft -> Voice Draft queue
                   v
        UI: result card, readback (hi-IN TTS), receipt, ledger, audit
```

## Draft replies (voice or tap)
`interpretDraftReply`: "haan / sahi hai / ok" confirms, "nahi / sab dobara" rejects. Anything else is classified: a full new sentence (has items, or is a payment with a customer) creates a new entry; a short follow-up ("Total 85 hai", "Sharma Medical", "udhaar") patches the latest draft. A patched draft stays a draft and is re-read ("Sahi hai?"). Confirm is refused while review reasons remain.
Tap path: the highlighted field opens an inline editor (total, customer from candidates, udhaar/cash/UPI).

## Server pieces
- `/api/parse` (stateless): zod-validated body (transcript <= 500 chars, <= 50 customers), 4 s LLM timeout, in-memory call cap (30/min per instance) to protect keys, always returns 200 with an entry or a 4xx for malformed input.
- Providers: Groq (OpenAI-compatible JSON mode) first, Gemini second, both optional. Model names come from env (`GROQ_MODEL`, `GEMINI_MODEL`); defaults are unverified and must be checked before the finale.
- `/pay`: validates `pa` (VPA shape), `am` (0 < x <= 200000) and builds only a `upi://pay` URI from validated parts (no open redirect). Renders a server-side SVG QR plus an "Open UPI app" button, and tries the deep link on mobile after load.

## UI (single screen, mobile first)
Top: wordmark + "demo data" + reset. Hero: one line, and a strip of true statements (zero typing, confidence-gated, every entry audited) with live counters (entries, itemised x/y, drafts held). Counter: 88 px mic, interim transcript, 5 sample chips, "Type instead" fallback. Result card: Verified (emerald) or Voice Draft (amber, red only for missing/unclear numbers), field confidence pills, correction badge, latency badge, readback line, Haan/Nahi, inline field editors, Undo toast. Then receipt (WhatsApp link + pay page), ledger with balances and reminder state, audit drawer.
Style: stone `#FAFAF9`, ink `#111827`, system serif headline, system sans UI, system fonts only (no external font request, so the offline demo is not affected).

## Not in M2 (honest)
IndexedDB offline audio queue (the local engine already works offline for typed/sample input; recorded-audio queueing is deferred), service worker, real-audio accuracy testing, live-API testing of the Groq/Gemini adapters (covered by mocked-fetch tests only).

## Test plan
Unit: grounding, reply interpreter, session reducer (commit, confirm, patch, edit, undo, persistence), pay param validation, LLM adapters with mocked fetch, parse fallback matrix (no key / throws / ungrounded / better / not better), SSR render smoke. Integration: `next build`, then curl `/api/parse` and `/pay` against the running server.
