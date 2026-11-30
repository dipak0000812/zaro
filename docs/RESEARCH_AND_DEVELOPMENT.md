# Zaro Research & Engineering Findings

This document records the empirical challenges, lexical ambiguities, and architectural solutions discovered while building and evaluating Zaro on real-world Indian kirana counter speech.

---

## 1. Case Study: The `"ande"` (Eggs) vs. `"aadha"` (Half) Lexical Collision

### The Problem
In spoken Hinglish, the word for eggs (*"ande"*, *"anda"*) and the fractional word for half (*"aadha"*, *"adhe"*) are phonetically adjacent, especially across noisy smartphone microphones and varying regional accents.
- Utterance A: *"Sharma ji ko aadha kilo dal"* (0.5 kg lentils)
- Utterance B: *"Mohan chacha ko ek dozen ande"* (12 eggs)

Speech recognition models frequently transcribe *"aadha kilo"* as *"adhe kilo"* or *"ande kilo"*, or conversely transcribe *"ande"* as *"aade"*. In an earlier prototype, a naive tokenizer parsed *"ande kilo"* as an item named *"ande"* with quantity `0.5`, or mis-parsed *"ek dozen ande"* as an orphan fraction.

### Root Cause & Engineering Solution
The tokenizer was decoupling quantity parsing from noun contextualisation. We resolved this through positional grammar in `src/core/numbers.ts` and `src/core/canon.ts`:
1. If the phonetic token matching `"aadh*"` is immediately followed by a standard mass/volume unit (`"kilo"`, `"kg"`, `"litre"`, `"gram"`), it is strictly categorised as a fractional multiplier ($0.5$).
2. If `"ande"` / `"anda"` is preceded by a count quantity (e.g. `"ek dozen"`, `"barah"`, `"chhe"`) or followed by a price, it is retained as a discrete item noun with unit `"pcs"` or `"dozen"`.

### Regression Verification
- Test: `tests/lexicon.test.ts`
- Probe: `tests/probes.test.ts` (*"fatima aunty ko ande barah saath rupaye"*) verifies that *"ande"* is extracted with quantity 12 and price 60, without creating unknown items or corrupted units.

---

## 2. Case Study: Devanagari Transliteration & Near-Miss Customer Mis-Bookings

### The Problem
Indian speech-to-text engines (such as Web Speech API `hi-IN`) frequently alternate between Romanized Hinglish (*"Sharma ji corner wale"*) and pure Devanagari script (*"शर्मा जी कॉर्नर वाले"*). 

Furthermore, customer names in Indian neighborhoods often differ by a single phoneme:
- Seeded customer: **Ramesh Bhai** (`c_ramesh`)
- Spoken customer: **Rajesh** (not in ledger)

In standard vector embeddings or unconstrained fuzzy string matching (e.g., Levenshtein or Dice string similarity), `"Rajesh"` and `"Ramesh"` score $\sim 0.75$, while `"Sumita"` and `"Sunita"` score $> 0.80$. A naive billing system auto-commits ₹200 spoken for Rajesh directly to Ramesh's ledger—a catastrophic silent error that creates neighborhood disputes.

### Root Cause & Engineering Solution
In `src/adapters/kirana/extract.ts`, we introduced the **Near-Miss Customer Confidence Cap**:
1. Spoken names are matched against all customer aliases.
2. A match is flagged as `exact = true` **only** if the canonical unigram token set matches an explicit stored alias ($\text{Dice unigram} \ge 0.999$).
3. To support Devanagari without dropping confidence, standard Devanagari forms are explicitly seeded in `src/adapters/kirana/demo.ts` (e.g., `["रमेश भाई", "रमेश"]` for `c_ramesh`).
4. If a match is fuzzy ($\text{score} \ge 0.60$) but `exact = false` (such as *"Rajesh"* matching *"Ramesh"*), the confidence score is strictly capped at `0.80`:
   $$\text{confidence} = \min(0.80, \text{raw\_confidence})$$
   Because Zaro's auto-commit threshold is `0.85`, this entry is blocked from auto-committing. It is held as an amber Voice Draft with the review reason `customer_fuzzy`, and the audio readback engine asks: *"Ramesh Bhai? Sahi hai?"*.

### Regression Verification
- Test: `tests/nearmiss.test.ts`
  - `"rajesh ko do sau udhaar"` $\to$ held as draft with `customer_fuzzy` (targeted customer `c_ramesh`).
  - `"sumita ko sau udhaar"` $\to$ held as draft with `customer_fuzzy` (targeted customer `c_sunita`).
  - `"sunita didi ko sau udhaar"` $\to$ verified auto-commit.
  - `"रमेश भाई को सौ रुपये उधार"` $\to$ verified auto-commit.
- Adversarial Benchmark: `tests/bench/cases.ts` (Category `near_name`) dropped from 8 silent errors to **0 silent errors**.

---

## 3. Case Study: WhatsApp Stripping Clickability from `upi://pay` Deep Links

### The Problem
When sending digital receipts over WhatsApp, the ideal user experience is an instant payment link for the customer. Initially, the receipt included a raw UPI intent URI:
```
upi://pay?pa=guptakirana@upi&pn=GuptaKirana&am=165&tn=Bill_ze_123
```
In real-world mobile testing on Android and iOS, WhatsApp's spam prevention algorithms actively **strip hyperlinks from non-http(s) URI schemes** when received from numbers not saved in the recipient's contact book. Customers saw plain unclickable text, forcing them to manually open a UPI app and re-type the VPA and bill amount.

### Root Cause & Engineering Solution
Instead of emitting raw protocol schemes, Zaro generates a clean HTTPS receipt URL:
```
https://<domain>/pay?id=ze_mx3ckohh_0
```
When clicked, `/pay`:
1. Renders an itemised, authenticated digital receipt (shopkeeper name, date, itemised goods, total).
2. Generates a dynamic in-page UPI QR code (via SVG) scannable by any secondary phone.
3. Provides a high-contrast `"Pay via UPI App"` button that triggers the native `upi://` deep link from a verified browser user-gesture, bypassing messaging app URI restrictions.

### Regression Verification
- Test: `tests/ui.test.tsx` verifies that verified transactions generate proper receipt payloads with working origin URLs.
- Server Route: `src/app/pay/page.tsx` renders statically and client-hydrates without external network requests.

---

## 4. Case Study: Unpriced Line Items (`items[].amount = null`) vs. Math Validation

### The Problem
Standard e-commerce and accounting schemas enforce strict arithmetic closure:
$$\sum_{i=1}^n \text{items}[i].\text{amount} == \text{total}$$
At a kirana counter, shopkeepers do not speak itemized arithmetic aloud. They speak item descriptions followed by a mental total:
> *"Sharma ji ko do kilo chawal, ek pao chini, 165 udhaar likho"*

If the parser requires individual item prices ($\text{chawal} = 100$, $\text{chini} = 65$), voice khata becomes unusable. Conversely, if the parser is overly lenient, spoken quantities or packaging numbers could masquerade as currency amounts:
- *"Sharma ji ko 50 dabbi udhaar"* (50 boxes of matches) $\to$ naive parser booked as ₹50 total!
- *"Sunita didi ko 50 rupaye kilo chawal"* (price per kg, no quantity) $\to$ naive parser booked as ₹50 total!

### Root Cause & Engineering Solution
In `src/core/numbers.ts` and `src/adapters/kirana/extract.ts`:
1. Line items permit `amount: null`. The system records item quantities and units for dispute proof, without forcing fabricated item prices.
2. Spoken numbers are classified into semantic roles:
   - **Quantity Spans:** numbers tied directly to recognized units (`"kilo"`, `"packet"`, `"dabbi"`).
   - **Unit Price Spans:** numbers qualified by `"rupaye kilo"` or `"per unit"`. These are tagged as unit rates and **never** promote to bill totals.
   - **Bare / Orphan Numbers:** numbers followed by unknown words (e.g. `"50 dabbi"`) where `"dabbi"` is not in the currency lexicon. These trigger `total_unclear` and are held as Voice Drafts.
   - **Bill Total Spans:** explicitly marked with currency keywords (*"rupaye"*, *"rs"*) or sitting in the canonical sentence-final udhaar position.

### Regression Verification
- Test: `tests/probes3.test.ts`
  - `"sharma ji ko 50 dabbi udhaar"` $\to$ held as draft (`total_unclear`).
  - `"sharma ji ko 50 packet udhaar"` $\to$ held as draft (`total_unclear`).
  - `"sharma ji ko teen sabun 90 udhaar"` $\to$ verified with item `Sabun 3 pcs` and total `₹90`.
- Adversarial Benchmark: `tests/bench/cases.ts` (Categories `per_unit_price` and `orphan_number`) achieved **0 silent errors**.
