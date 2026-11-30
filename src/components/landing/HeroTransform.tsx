"use client";
import { useEffect, useMemo, useState } from "react";
import { createDemoLedger, extractEntry, formatQty, type ZaroEntry } from "../../adapters/kirana";
import { Pill, inr } from "../ui";

export const HERO_SCRIPT = [
  { tag: "Hinglish, with a mid-sentence fix", text: "Sunita didi ko aadha kilo dal, ek litre tel, 145... nahi 165 udhaar" },
  { tag: "Devanagari, as the mic returns it", text: "शर्मा जी कॉर्नर वाले को दो किलो चावल, एक पाव चीनी, 165 उधार" },
  { tag: "Payment received", text: "Ramesh bhai ne sau rupaye diye" },
] as const;

/** The card below is the real parser's output for each sentence (not a mockup). Deterministic, so server and client agree. */
export function heroFrames(): { text: string; tag: string; entry: ZaroEntry; customer: string }[] {
  const ledger = createDemoLedger();
  const customers = Object.values(ledger.customers);
  return HERO_SCRIPT.map((s) => {
    const entry = extractEntry(s.text, { merchantId: ledger.merchant.id, customers, now: () => new Date("2026-01-01T00:00:00Z"), newId: () => "hero" });
    return { text: s.text, tag: s.tag, entry, customer: ledger.customers[entry.customer.value ?? ""]?.name ?? "" };
  });
}

type Phase = "speak" | "parse" | "show";

export default function HeroTransform() {
  const frames = useMemo(heroFrames, []);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>("show");
  const [typed, setTyped] = useState(frames[0].text.length);
  const [animate, setAnimate] = useState(false);

  useEffect(() => { setAnimate(!window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => {
    if (!animate) return;
    let dead = false;
    const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    (async () => {
      let k = 0;
      while (!dead) {
        const idx = k % frames.length;
        setI(idx); setPhase("speak"); setTyped(0);
        for (let n = 1; n <= frames[idx].text.length && !dead; n++) { setTyped(n); await sleep(32); }
        if (dead) return;
        setPhase("parse"); await sleep(650);
        if (dead) return;
        setPhase("show"); await sleep(3800);
        k++;
      }
    })();
    return () => { dead = true; };
  }, [animate, frames]);

  const f = frames[i];
  const e = f.entry;
  const shown = phase === "speak" ? f.text.slice(0, typed) : f.text;

  return (
    <div className="ht" aria-label="Live example: a spoken sentence becomes a verified ledger entry">
      <div className="ht-say">
        <div className="ht-label"><span className="ht-dot" data-on={phase === "speak"} /> You say <span className="ht-tag">{f.tag}</span></div>
        <div className="ht-bars" data-on={phase === "speak"} aria-hidden="true">
          {Array.from({ length: 22 }, (_, k) => <span key={k} style={{ animationDelay: `${(k % 7) * 90}ms` }} />)}
        </div>
        <p className="ht-text" lang={i === 1 ? "hi" : "en"}>{shown}{phase === "speak" && <span className="ht-caret" />}</p>
      </div>

      <div className="ht-arrow" aria-hidden="true">↓</div>

      <div className="ht-write">
        <div className="ht-label">Zaro writes</div>
        {phase === "show" ? (
          <div className="ht-entry">
            <div className="ht-entry-head">
              <span className="status status-ok">Verified</span>
              <span className="kind">{e.kind === "payment" ? "Payment received" : "Sale"}</span>
            </div>
            <div className="fields">
              <Pill label="Customer" value={f.customer} conf={e.customer.confidence_score} state="ok" />
              <Pill label={e.kind === "payment" ? "Amount" : "Total"} value={e.total.value === null ? "" : inr(e.total.value)} conf={e.total.confidence_score} state="ok" />
              {e.kind === "sale" && <Pill label="Mode" value={e.payment_type.value} state="ok" />}
              {e.corrections_applied.map((c, k) => <span key={k} className="pill pill-note">Corrected {c.from} → {c.to}</span>)}
            </div>
            {e.items.length > 0 && (
              <ul className="items">
                {e.items.map((it, k) => <li key={k} className="item"><span>{formatQty(it.qty, it.unit)} {it.name}</span></li>)}
              </ul>
            )}
          </div>
        ) : (
          <div className="ht-skeleton" aria-hidden="true"><span /><span /><span /></div>
        )}
      </div>
      <p className="ht-foot">Real output of Zaro’s parser, not a mockup.</p>
    </div>
  );
}
