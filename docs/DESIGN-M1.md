# Zaro: Milestone 1 design (core engine + kirana adapter)

## Goal
One spoken sentence becomes a verified, itemised, auditable ledger mutation, or a Voice Draft that cannot be committed until its doubt is resolved. Core is domain-free; only `/adapters/kirana` knows about udhaar. If the Nov 27 problem statement is not kirana, we write a new adapter and keep the core.

## Data flow
```
Web Speech (hi-IN) transcript, Devanagari | Roman | mixed
  -> normalizeTranscript   (core/canon)       Devanagari -> Roman, lowercase
  -> tokenize              (core/canon)       words, numbers, commas, "..." pause
  -> resolveCorrections    (core/corrections) "145... nahi 165", "do kilo chawal nahi teen kilo chawal"
  -> parseNumberSpans      (core/numbers)     digits + Hindi words + sau/hazaar/lakh + dedh/sawa/paune/sade
  -> classify roles        (kirana/extract)   quantity vs money, by what follows the number
  -> customer match        (kirana/extract)   fuzzy token-set Dice vs aliases; near-ties are NOT guessed
  -> items, total, mode    (kirana/extract)   amount nullable; math check only when prices were spoken
  -> finalizeEntry         (kirana/entry)     review reasons + confidence gate (>= 0.85) -> verified | draft
  -> readback / patch / confirm                maker-checker
  -> applyEntry            (kirana/ledger)    pure reducer: balance, reminder
  -> buildReceipt          (kirana/receipt)   itemised text + wa.me + https pay page -> upi://
```
Every stage appends to `audit_trail` (raw transcript -> normalised -> corrections -> numbers -> match -> gate).

## State machine
`draft -> verified` (auto-commit when clean, or confirm), `draft -> rejected`, `verified -> rejected` (undo only). A draft with any review reason cannot be confirmed (`unresolved_review_reasons`). A voice patch keeps the entry a draft and re-asks "Sahi hai?". Only `verified` entries touch the ledger, once each.

## Review reasons (hard blockers)
customer_unknown, customer_ambiguous, total_missing, total_unclear, item_sum_mismatch, payment_type_missing, payment_exceeds_balance, amount_unusually_large (> 20000), low_confidence_field.

## Schema essentials
`ZaroEntry`: status, kind (sale | payment), customer / total / payment_type as `{ value, confidence_score, needs_review, note }`, `items[].amount` nullable with `amount_confidence`, `corrections_applied`, `review_reasons`, `min_confidence`, `audit_trail`. Validated with Zod in every sample test.

## Edge cases covered by tests
Devanagari and mixed-script input, Devanagari digits, number words (ek sau paisath, paune do sau), amount and quantity self-corrections including repeated phrases, ambiguous and unknown names, missing amount, unpriced vs priced items, overpayment, misheard magnitude, cash/UPI sales, duplicate within 30 s, empty or garbage input never throwing or committing.

## Known limits (be honest in the demo)
- The deterministic extractor handles the phrasing patterns above. Free-form speech goes through the LLM layer in M2; its numbers must be grounded against `parseNumberSpans` output (an LLM number the transcript does not contain forces a draft).
- Not tested on real audio. Browser hi-IN accuracy in noise is unmeasured; Play Sample chips and typed-transcript fallback cover the demo.
- Customer name must come before the amount ("Sharma ji ko ..."). Amount-first speech becomes a draft, not a guess.
- Name corrections ("Ramesh nahi Rakesh") are not handled; numeric corrections only.
- WhatsApp generally does not make upi:// links tappable, so the receipt carries an https pay-page link that redirects to upi://. Verify on a real phone.

## Milestone 2 (next)
1. `/api/parse` serverless route + number-grounding check on LLM output, keys server-side only.
2. Single-screen UI: hero strip, mic, 5 Play Sample chips, Verified / Draft cards, confidence pills, audit drawer, measured latency.
3. localStorage persistence, `/pay` redirect page, Hindi TTS readback loop.
