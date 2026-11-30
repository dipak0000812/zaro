# Zaro Architecture Specification

This document details the engineering architecture, data-flow pipelines, decoupled subsystem design, and safety gating mechanisms of Zaro.

---

## 1. System Data-Flow Diagram

```mermaid
flowchart TD
    subgraph Input ["1. Multimodal Input Layer"]
        A1["Browser Web Speech API<br/>(Chrome / Edge · hi-IN)"] --> In["Spoken Transcript"]
        A2["1-Tap Sample Chips<br/>(Deterministic Audio Emulation)"] --> In
        A3["Typed Fallback Input<br/>(No-mic / Noisy environments)"] --> In
    end

    subgraph Core ["2. Domain-Free Core Engine (src/core)"]
        In --> B1["Unicode Transliteration & Normalizer<br/>(src/core/canon.ts)"]
        B1 --> B2["Number Word & Fraction Grammar<br/>(src/core/numbers.ts)"]
        B2 --> B3["Self-Correction Retraction Rewriter<br/>('145... nahi 165' -> 165)"]
    end

    subgraph Adapter ["3. Kirana Domain Adapter (src/adapters/kirana)"]
        B3 --> C1["Customer Alias Matcher<br/>(Exact token set & Dice similarity)"]
        B3 --> C2["Grocery Lexicon Extractor<br/>(Quantities, Units, Item names)"]
        B3 --> C3["Payment Intent Classifier<br/>(udhaar vs cash vs upi vs payment)"]
    end

    subgraph SafetyGate ["4. Confidence Gate & State Machine"]
        C1 & C2 & C3 --> D1["Confidence Scoring Engine<br/>(src/core/gate.ts)"]
        D1 --> D2{"min_confidence >= 0.85<br/>AND no hard review reasons?"}
    end

    subgraph Output ["5. Execution & Audit"]
        D2 -- Yes --> E1["Verified Entry Auto-Commit<br/>• Ledger balance mutated<br/>• Reminder kill-switch activated"]
        D2 -- No --> E2["Amber Voice Draft<br/>• Held safely with review reasons<br/>• Colloquial Hindi readback: 'Sahi hai?'<br/>• 1-tap/voice disambiguation"]
        
        E1 --> F1["Immutable Audit Trail<br/>(Full token, rule & confidence trace)"]
        E1 --> F2["WhatsApp Dispute-Proof Receipt<br/>(Itemised text + HTTPS /pay UPI link)"]
        E2 --> F1
    end
```

---

## 2. Decoupled Architecture (`src/core` vs. `src/adapters/kirana`)

Zaro separates generic speech and numerical semantics from the specific business rules of Indian retail credit:

```
src/
├── core/                  # Domain-free parsing and gating engine
│   ├── canon.ts           # Devanagari transliteration, phonetic normalisation, tokenisation
│   ├── numbers.ts         # Hinglish number grammar, fractions, units, and retractions
│   ├── gate.ts            # Mathematical confidence scoring and safety threshold validation
│   └── types.ts           # Generic scored field definitions and state machine primitives
│
├── adapters/kirana/       # Kirana store domain implementation
│   ├── schema.ts          # Zod schemas for ledger entries, customers, and review reasons
│   ├── lexicon.ts         # Kirana items (dal, chawal, tel, ande), units (kg, litre, pao)
│   ├── extract.ts         # Customer alias resolution and item extraction logic
│   ├── ledger.ts          # Customer account ledger, credit limits, and reminder state
│   ├── readback.ts        # Colloquial Hindi readbacks for voice draft confirmation
│   ├── receipt.ts         # WhatsApp message formatting and /pay link generation
│   └── grounding.ts       # LLM transcript number-grounding safety guardrail
│
├── session/               # Pure session state management
│   ├── session.ts         # Immutable state reducer (commit, confirm, patch, undo)
│   └── storage.ts         # Browser localStorage persistence
│
├── server/                # Server-side API and optional LLM orchestration
│   ├── parse.ts           # API entry point combining deterministic parser with fallback
│   └── llm.ts             # Grounded Groq / Gemini integration
│
└── app/                   # Next.js 14 App Router UI
    ├── page.tsx           # Single-screen voice khata interface
    ├── api/parse/route.ts # REST API for transcript parsing
    └── pay/page.tsx       # Standalone customer receipt & UPI QR payment screen
```

### Key Subsystem Responsibilities

1. **`src/core/canon.ts`**:
   - Converts Devanagari script to ASCII phonetic representations (e.g., `"शर्मा जी कॉर्नर वाले"` $\to$ `"sarma ji kornar vale"`).
   - Normalises phonetic vowel lengthenings (`"chiniii"` $\to$ `"chini"`, `"daaal"` $\to$ `"dal"`).
   - Strips Hindi sentence particles (*"ko"*, *"ne"*, *"ka"*, *"se"*, *"likho"*) without corrupting names.

2. **`src/core/numbers.ts`**:
   - Maps Devanagari numerals (`१२३`), Roman digits (`123`), and Hindi words (*"ek"*, *"do"*, *"paanch sau"*, *"hazaar"*) to floating-point numbers.
   - Parses traditional Indian fractional quantities (*"aadha"* = 0.5, *"pao"* / *"paav"* = 0.25, *"sawa"* = 1.25, *"dedh"* = 1.5, *"dhai"* = 2.5).
   - Identifies retraction markers (*"nahi"*, *"arre nahi"*, *"kat ke"*) and applies right-precedence replacement: `"145... nahi 165"` resolves to `165` while cleanly purging the retractee.

3. **`src/adapters/kirana/extract.ts`**:
   - Matches spoken name tokens against customer alias lists using a hybrid strategy: exact canonical token equality checks combined with bigram Dice similarity.
   - Applies the **Near-Miss Confidence Cap**: if a customer is matched purely on fuzzy similarity without an exact alias match, confidence is capped at `0.80`, forcing the entry into an amber Voice Draft.

4. **`src/session/session.ts`**:
   - Implements a pure, predictable state container:
     $$\text{State}_{t+1} = \text{Reducer}(\text{State}_t, \text{Action})$$
   - Handles `ADD_ENTRY`, `CONFIRM_DRAFT`, `PATCH_FIELD`, `TOGGLE_REMINDER`, and multi-step `UNDO` without side effects.

---

## 3. The LLM Transcript Number-Grounding Guardrail

When an optional cloud LLM (Groq LLaMA or Google Gemini) is configured via environment variables, Zaro **never** blindly trusts numbers or totals produced by the model. 

```
  [ Spoken Transcript ] ──────────────┬───────────────┐
                                      │               │
                                      ▼               ▼
                             [ Optional LLM ]    [ Deterministic ]
                             [  Extraction  ]    [ Number Parser ]
                                      │               │
                                      ▼               ▼
                             [ Candidate Entry ]  [ Grounded Spans ]
                                      │               │
                                      └───────┬───────┘
                                              ▼
                                   { Are all candidate }
                                   { numbers present   }
                                   { in raw transcript?}
                                              │
                                    ┌─────────┴─────────┐
                                   Yes                  No
                                    │                   │
                                    ▼                   ▼
                           [ Proceed to Gate ]   [ Reject LLM Output ]
                                                 [ Force Amber Draft ]
```

### Mathematical Enforcement
Every numerical value $v$ extracted by an LLM (whether a line-item quantity, per-unit rate, or final bill total) must satisfy:
$$\exists s \in \text{TranscriptNumberSpans} \quad \text{such that} \quad |v - \text{value}(s)| < 0.001$$

If the LLM invents a phantom total, extrapolates unstated taxes, or misinterprets background chatter as an amount, the validation guardrail in `src/adapters/kirana/grounding.ts` immediately triggers `reasons.push("total_unclear")` and drops confidence to `0.50`, holding the entry for explicit shopkeeper review.

---

## 4. Confidence Thresholds & State Transition Rules

The confidence gate operates as a hard gate on state transitions:

| Entry State | Condition | UI Indication | Ledger Action |
|---|---|---|---|
| **Verified** | $\min(\text{scores}) \ge 0.85$ AND $\text{review\_reasons.length} = 0$ | Green badge, audible confirmation chime | Auto-committed to ledger immediately; WhatsApp receipt link generated; reminders auto-cancelled on payment |
| **Voice Draft** | $\min(\text{scores}) < 0.85$ OR $\text{review\_reasons.length} > 0$ | Amber card, specific doubt badge (e.g. `customer_ambiguous`, `total_unclear`) | Held in staging; ledger balance is NOT mutated; audio readback asks for confirmation |
| **Confirmed Draft**| Shopkeeper taps resolution chip or speaks confirmation | Transitions to **Verified** | Mutates ledger with verified status and updated audit trail |
