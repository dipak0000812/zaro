# Zaro (`ज़ारो`) — Voice-First Khata & Dispute-Proof Billing for Indian Counters

> **Track:** Small Business / Livelihoods  
> **Links:** [Live Demo (Coming Soon)](#) · [YouTube Demo (Coming Soon)](#) · [Pitch Deck (Coming Soon)](#) · [Architecture Spec](docs/ARCHITECTURE.md) · [R&D Findings](docs/RESEARCH_AND_DEVELOPMENT.md) · [Benchmark Report](docs/BENCHMARK.md)

---

### The Problem: Why Kirana Billing Stays on Paper Scraps

In an Indian kirana store, the counter is chaos. A shopkeeper balances weighing scales, scoops grains, and hands out goods while a queue builds. 

- **Manual billing apps fail** because typing names, quantities, and prices on a smartphone takes 35–45 seconds per customer—the queue won't wait.
- **Paper khata scraps fail** because scribbling *"Sharma Ji 165"* lacks itemisation. Month-end reconciliations trigger disputes (*"Maine itna kab liya?"*), and sending payment reminders to customers who already paid destroys neighborhood trust.

**Zaro** turns spoken Hindi, English, and Hinglish into an audited, itemised ledger entry or an amber **Voice Draft** in **under 5 milliseconds**, completely offline with zero API keys required.

---

### Operational Contrast Matrix

| Dimension | Manual Smartphone Khata Apps | Paper Khata / Diary Scraps | **Zaro Voice OS** |
|---|---|---|---|
| **Entry Latency** | 35–45 seconds (multi-screen tap & type) | 5–10 seconds (scribble on pad) | **<5 ms deterministic voice parse** |
| **Physical Friction** | Both hands occupied, eyes locked to glass | One hand occupied, pad gets lost/soiled | **100% hands-free voice input** |
| **Itemisation Proof** | High friction to add line items | Lump-sum total only (no itemisation) | **Automatic itemisation** (e.g. 2 kg chawal + 250 g chini) |
| **Mid-Sentence Fixes** | Manual backspacing and field re-editing | Scribble-outs, unreadable corrections | **Deterministic correction grammar** (*"145... nahi 165"*) |
| **Ambiguity Protection** | Silent auto-selection or tedious pickers | Ambiguous names written identically | **Confidence-gated Voice Drafts** (<0.85 held for voice/tap confirmation) |
| **Phonetic Near-Misses** | Silent mis-bookings to nearest name | Frequent misattribution across customers | **Fuzzy cap holding** (*"Rajesh"* held as draft: *"Ramesh Bhai? Sahi hai?"*) |
| **Dispute Resolution** | App screenshot or text summary | Hand-written ledger shown in argument | **Instant WhatsApp receipt link** with itemised breakdown |
| **Payment Reminders** | Manual follow-ups, awkward reminders | Awkward verbal confrontations | **Auto-cancelled reminder kill-switch** on verified payment |
| **Connectivity Need** | Cloud sync required for parsing | Offline | **Parser runs 100% offline;** mic needs standard browser speech |

---

### 8-Intent Counter Voice OS Matrix

Zaro's deterministic parser handles the exact operational cadences of Indian kirana counters:

| # | Counter Intent / Pattern | Real Spoken Utterance | Deterministic Behavior & Safety Gate | Verification Status |
|---|---|---|---|---|
| **1** | **Clean Udhaar Sale** | *"Sharma ji corner wale ko do kilo chawal, ek pao chini, 165 udhaar"* | Extracted customer `c_sharma`, 2 kg rice, 250 g sugar, total ₹165. | **Verified** (auto-committed) |
| **2** | **Mid-Sentence Correction** | *"Sunita didi ko aadha kilo dal, ek litre tel, 145... nahi 165 udhaar"* | Recognises *"nahi"* retraction; commits ₹165 without double-counting ₹145. | **Verified** (auto-committed) |
| **3** | **Ambiguous Customer Hold** | *"Sharma ko teen kilo atta, sau rupaye udhaar"* | Detects 2 matching Sharmas (`Sharma Ji` vs `Sharma Medical`). Held as Voice Draft. | **Amber Draft** (`customer_ambiguous`) |
| **4** | **Phonetic Near-Miss Guard** | *"Rajesh ko do sau udhaar"* | Near-miss match to seeded *Ramesh Bhai* is capped below 0.85 threshold. | **Amber Draft** (`customer_fuzzy`) |
| **5** | **Per-Unit Rate Guard** | *"Sunita didi ko 50 rupaye kilo chawal udhaar"* | Unit price (`50/kg`) without quantity is held; never booked as total ₹50. | **Amber Draft** (`total_unclear`) |
| **6** | **Missing Amount Hold** | *"Mohan chacha ko ek kilo chini aur ek packet maggi udhaar"* | Unpriced item list held safely; prompts shopkeeper for the total amount. | **Amber Draft** (`total_missing`) |
| **7** | **Payment & Reminder Kill-Switch** | *"Ramesh bhai ne sau rupaye diye"* | Balance debited ₹100; pending payment reminder automatically cancelled with `paid`. | **Verified** (auto-committed) |
| **8** | **Voice Draft Disambiguation** | *Tap customer name or speak "Sharma Ji"* | Single-field patch resolves doubt and promotes draft to verified ledger entry. | **Promoted to Verified** |

---

### Verified Engineering & Benchmark Proof

Zaro enforces safety through mathematical confidence gates rather than probabilistic LLM hallucinations. All metrics are reproduced via continuous test suites:

- **Unit & System Tests:** **220 / 220 tests passing** across 14 test suites (`npm test`).
- **Type Safety:** **0 errors** on strict TypeScript compiler check (`npm run typecheck`).
- **Adversarial Benchmark (`npm run bench`):**
  - **146 labelled counter-utterances** testing 11 ambiguity categories.
  - **0 silent errors** on Zaro (71 correct, 75 held safely as Voice Drafts).
  - *Naive baseline made 33 silent errors* under identical inputs.
- **Hinglish Regression Suite (`benchmarks/run-eval.ts`):**
  - **100 adversarial Hinglish counter-utterances**.
  - **0 silent errors**, **0 false holds** (0% false-hold rate across 55 expected-verified cases).
- **In-Browser Deterministic Latency:** **<5 ms** median parse latency from speech-to-text string to structured entry card.

---

### Architecture at a Glance

```
  [ Spoken Audio ] -> Browser Web Speech API (hi-IN)
                             │
                             ▼
  [ Raw Transcript ] -> Indic / Hinglish Canonical Normalizer (src/core/canon.ts)
                             │
                             ▼
  [ Token Spans ] ----> Number & Unit Grammar + Retraction Rewriter (src/core/numbers.ts)
                             │
                             ▼
  [ Candidate Extraction ] -> Kirana Domain Extractor (src/adapters/kirana/extract.ts)
                                  ├── Customer Alias & Phonetic Matcher
                                  └── Lexicon & Item Span Extractor
                             │
                             ▼
  [ Confidence Gating ] ----> Confidence Evaluator (min_confidence >= 0.85)
                             ├── [ >= 0.85 ]  ──> Auto-Commit Verified Entry
                             └── [ < 0.85 ]   ──> Hold as Amber Voice Draft
```

*For complete dataflow diagrams and decoupling specs, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).*

---

### Quickstart

#### Option A: Docker (Zero Configuration — Recommended for Judging)
```bash
# Clone and enter the repository
git clone <repo-url>
cd zaro

# Build and start container (no .env or external API keys needed)
docker compose up --build

# Open in Chrome or Edge:
# http://localhost:3000
```

#### Option B: Local Node.js
```bash
# Requirements: Node.js 22+ (for local test runner)
npm ci
npm test              # Runs all 220 tests across 14 test files
npm run bench         # Runs 146-case silent-error benchmark
npm run typecheck     # Runs strict TypeScript check
npm run dev           # Starts development server at http://localhost:3000
```

---

### API Reference

#### `POST /api/parse`
Parses free-form speech transcripts against the merchant's customer ledger.

**Request:**
```json
POST /api/parse
Content-Type: application/json

{
  "transcript": "Sharma ji corner wale ko do kilo chawal, ek pao chini, 165 udhaar",
  "merchantId": "gupta_kirana",
  "customers": [
    {
      "id": "c_sharma",
      "name": "Sharma Ji (Corner Wale)",
      "aliases": ["sharma ji", "sharmaji", "corner wale", "शर्मा जी"],
      "phone": "910000000001",
      "balance": 320,
      "reminder": { "scheduled": true }
    }
  ]
}
```

**Response (`200 OK`):**
```json
{
  "entry": {
    "id": "ze_mx3ckohh_0",
    "merchant_id": "gupta_kirana",
    "status": "verified",
    "kind": "sale",
    "raw_transcript": "Sharma ji corner wale ko do kilo chawal, ek pao chini, 165 udhaar",
    "customer": { "value": "c_sharma", "confidence_score": 0.97, "needs_review": false },
    "items": [
      { "name": "chawal", "qty": 2, "unit": "kg", "amount": null },
      { "name": "chini", "qty": 0.25, "unit": "kg", "amount": null }
    ],
    "total": { "value": 165, "confidence_score": 0.97, "needs_review": false },
    "payment_type": { "value": "udhaar", "confidence_score": 0.95, "needs_review": false },
    "audit_trail": [
      { "step": "capture", "detail": "Transcript received" },
      { "step": "normalize", "detail": "Devanagari/Hinglish normalised to Roman" },
      { "step": "gate", "detail": "passed gate, auto-committed" }
    ]
  },
  "engine": "deterministic",
  "server_ms": 3
}
```

---

### Known Limits & Tradeoffs

1. **Browser Speech API Requirement:** Voice recognition relies on the browser's native `webkitSpeechRecognition` (fixed to `hi-IN`). It is fully supported on **Chrome and Edge** on Android, Windows, and macOS. On Safari or Firefox, use the 1-tap sample chips or the built-in **"Type instead"** input.
2. **Offline Parser vs. Microphone Speech:** The deterministic parser, ledger reducer, confidence gate, and audit logging run 100% offline inside the client bundle. Speech-to-text requires device internet as dictated by Google Chrome's Web Speech engine.
3. **Optional LLM Keys:** Zero external keys are needed for the app or demo. Setting `GROQ_API_KEY` or `GEMINI_API_KEY` in `.env.local` enables secondary fallback for irregular phrasing; however, all LLM extractions remain strictly grounded against the transcript numbers.
4. **WhatsApp Receipt Link Resolution:** WhatsApp links resolve to `<origin>/pay?id=...`. On `localhost`, desktop mobile hand-off cannot reach the container; a deployed HTTPS origin (e.g., Vercel) is required for live customer device testing.
5. **Demo Seed Data:** Customer names, fictional phone numbers (`91000000000X`), and ledger balances are pre-seeded test fixtures, not real shopkeeper data.
6. **Local Persistence:** Ledger state is persisted directly in browser `localStorage`.
