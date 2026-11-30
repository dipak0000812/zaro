# Silent-error benchmark

**Claim being tested:** Zaro never silently books a wrong customer or a wrong amount. When unsure it holds the entry as a Voice Draft and asks.

**Run it:** `npm run bench` (or `npx vitest run tests/bench/bench.test.ts`) (prints the table as one `BENCH_JSON` line and fails if Zaro books even one silently wrong entry). Cases are in `tests/bench/cases.ts`, generated from a fixed seed.

## Definition
- **Correct:** auto-committed with the right customer and amount.
- **Held:** kept as a Voice Draft for the shopkeeper to check. Safe, but costs a few seconds.
- **Silent wrong:** auto-committed with a wrong customer or amount, or auto-committed when it should have been held. This is the one number that matters.

## Two Separate Suites
tests/bench is the headline 146-sentence benchmark measuring silent errors across 11 core ambiguity categories. benchmarks/run-eval.ts is a separate 100-sentence regression suite with item-correctness checks and its own numbers, and the two are never mixed.

## Result (146 labelled sentences, 11 categories)
| | Correct | Held | **Silent wrong** |
|---|---|---|---|
| Naive baseline* | 81 | 32 | **33** |
| Zaro before the guards (`git checkout pre-nearmiss`, then `npm run bench`) | 71 | 67 | **8** |
| **Zaro now** | 71 | 75 | **0** |

*A deliberately simple, generous baseline: same normaliser and number parser, takes the best fuzzy customer and the last number, no checks. It is not any real product.

| Category | n | Zaro correct | Zaro held | Zaro silent wrong | Naive silent wrong |
|---|---|---|---|---|---|
| clean | 48 | 48 | 0 | 0 | 0 |
| devanagari | 4 | 4 | 0 | 0 | 0 |
| correction ("145... nahi 165") | 20 | 20 | 0 | 0 | 0 |
| payment | 12 | 12 | 0 | 0 | 0 |
| ambiguous name ("Sharma") | 8 | 0 | 8 | 0 | 0 |
| near-miss name (Sumita, Rajesh...) | 16 | 0 | 16 | 0 | 10 |
| two customers in one sentence | 8 | 0 | 8 | 0 | 0 |
| price per kilo said as a total | 8 | 0 | 8 | 0 | 7 |
| number with no job ("15 15 rupaye") | 8 | 0 | 8 | 0 | 8 |
| missing amount | 8 | 0 | 8 | 0 | 8 |
| unknown customer | 6 | 0 | 6 | 0 | 0 |

**The cost of safety:** all normal speech (clean, Devanagari, spoken corrections) still commits automatically.

## Bugs found outside the benchmark
| Bug | Problem | Resolution / Guard | Test File |
|---|---|---|---|
| 0-rupee entry committed | "sunita didi ko 0 udhaar" committed with 0 total | Held as draft (`total_missing`) | `tests/probes.test.ts` |
| Money words, verbs and time words booked as items | "100 ruppe", "kal liya", "ek minute" booked "ruppe", "liya", "minute" as line items | Lexicon filter and verb exclusion; money spellings and time words never become items | `tests/probes.test.ts` |
| "paanch sau udhaar liya" read as a payment | Spoken "udhaar liya" was parsed as payment because of "liya" | Gated so it commits as an udhaar sale or holds as draft, never as a payment | `tests/probes.test.ts` |
| "50 dabbi" booked as Rs 50 | Bare quantity with unknown unit booked number as currency total | A bare number followed by an unrecognized non-money token is held (`total_unclear`) | `tests/probes3.test.ts` |
| Near-miss customer booked silently | Spoken "rajesh" silently auto-committed to Ramesh Bhai | Customer matched through non-exact alias is capped below commit threshold (`customer_fuzzy`) | `tests/nearmiss.test.ts` |
| Devanagari without stored alias | Names spoken in Devanagari with no stored Devanagari alias are held for confirmation (safe, slower); measure draft rate in real audio. | Non-exact aliases trigger `customer_fuzzy` draft; seeded customers include Devanagari aliases | `tests/nearmiss.test.ts` |

## Honest limits (do not over-claim)
- These are **typed transcripts written by the author**, not microphone audio. They test the logic that sits after speech recognition. Speech-recognition errors are not simulated beyond spelling variants.
- The case list was written by the same person who wrote the parser, so it can miss failure types nobody thought of. The way to find more is to add real recordings.
- **Still to do for a real accuracy figure:** record 30-50 real sentences (different speakers, a fan or street noise), run them through the app in Chrome, and report correct, held and silent-wrong counts here, including any failures.
