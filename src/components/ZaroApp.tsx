"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildReadback, extractEntry, SAMPLE_UTTERANCES, ZaroEntrySchema, type ZaroEntry } from "../adapters/kirana";
import { buildReceipt } from "../adapters/kirana/receipt";
import type { FieldEdit } from "../adapters/kirana/patch";
import {
  commitNew, confirmLatest, editLatestField, loadSession, median, newSession, patchLatest, recordLatency,
  rejectLatest, routeUtterance, serializeSession, undoLast, type Outcome, type Session,
} from "../session/session";
import { chime, speak, useSpeechRecognition } from "./speech";
import { AuditDrawer, EntryCard, LedgerList, ReceiptCard, StatsStrip, type View } from "./ui";

const STORAGE_KEY = "zaro:session:v1";
type Source = View["source"];
interface Toast { msg: string; kind: "ok" | "warn"; undoId?: string }

/** Only ask the LLM when it could plausibly help: unknown customer or a missing/unclear amount. */
const llmCanHelp = (e: ZaroEntry) => e.review_reasons.some((r) => ["customer_unknown", "total_missing", "total_unclear"].includes(r));

export default function ZaroApp({ embedded = false }: { embedded?: boolean } = {}) {
  const [session, setSession] = useState<Session>(() => newSession());
  const sref = useRef(session);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [interim, setInterim] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [speakOn, setSpeakOn] = useState(true);
  const [typedOpen, setTypedOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const typedT0 = useRef<number | null>(null);
  const micT0 = useRef(0);
  const [origin, setOrigin] = useState("");

  const apply = useCallback((s: Session) => {
    sref.current = s;
    setSession(s);
    try { localStorage.setItem(STORAGE_KEY, serializeSession(s)); } catch { /* private mode etc. */ }
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    try {
      const loaded = loadSession(localStorage.getItem(STORAGE_KEY));
      sref.current = loaded;
      setSession(loaded);
    } catch { /* keep demo ledger */ }
  }, []);

  const showToast = useCallback((t: Toast) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      if (t.undoId && sref.current.undo?.entry.id === t.undoId) apply({ ...sref.current, undo: null });
    }, t.undoId ? 5000 : 6000);
  }, [apply]);

  const customers = useMemo(() => Object.values(session.ledger.customers), [session.ledger.customers]);

  const feedback = useCallback((s: Session, o: Outcome, heardText?: string) => {
    const cs = Object.values(s.ledger.customers);
    if (o.kind === "committed" && o.entry) {
      chime();
      const name = s.ledger.customers[o.entry.customer.value ?? ""]?.name ?? "";
      showToast({
        msg: o.duplicate ? `Saved, but this looks like a bill you just logged for ${name}. Undo if it’s a repeat.` : `Saved · ${name}`,
        kind: o.duplicate ? "warn" : "ok",
        undoId: o.entry.id,
      });
    } else if ((o.kind === "drafted" || o.kind === "patched") && o.entry) {
      speak(buildReadback(o.entry, cs), speakOn);
    } else if (o.kind === "rejected") {
      showToast({ msg: "Draft discarded", kind: "ok" });
    } else if (o.kind === "undone") {
      showToast({ msg: "Undone. Balance restored.", kind: "ok" });
    } else if (o.kind === "error") {
      if (o.error === "unresolved_review_reasons" && o.entry) {
        showToast({ msg: "Fix the highlighted field first.", kind: "warn" });
        speak(buildReadback(o.entry, cs), speakOn);
      } else if (o.error === "nothing_to_patch") {
        showToast({ msg: `Couldn’t use “${heardText ?? ""}”. Try “Total 165 hai” or tap the highlighted field.`, kind: "warn" });
      } else {
        showToast({ msg: "That didn’t work. Please try again.", kind: "warn" });
      }
    }
  }, [showToast, speakOn]);

  /** Local engine first; the API (LLM assist) only for free-form speech the local engine could not finish. Never throws. */
  const parseEntry = useCallback(async (text: string, s: Session, source: Source) => {
    const cs = Object.values(s.ledger.customers);
    const local = extractEntry(text, { merchantId: s.ledger.merchant.id, customers: cs });
    if (source === "sample" || local.status === "verified" || !llmCanHelp(local)) {
      return { entry: local, engine: "deterministic" as const, fallback_reason: undefined as string | undefined };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transcript: text, merchantId: s.ledger.merchant.id, customers: cs }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const j = await res.json();
      return { entry: ZaroEntrySchema.parse(j.entry), engine: j.engine as View["engine"], fallback_reason: j.fallback_reason as string | undefined };
    } catch {
      return { entry: local, engine: "deterministic" as const, fallback_reason: "api_unreachable" };
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const afterOutcome = useCallback((s: Session, o: Outcome, heardText?: string) => {
    apply(s);
    if (o.entry && (o.kind === "committed" || o.kind === "patched" || o.kind === "rejected")) {
      setView((v) => (v ? { ...v, entry_id: o.entry!.id, balance_after: o.balance_after ?? v.balance_after } : null));
    }
    feedback(s, o, heardText);
  }, [apply, feedback]);

  const handle = useCallback(async (text: string, t0: number, source: Source) => {
    const clean = text.trim();
    if (!clean) return;
    setBusy(true);
    setInterim("");
    try {
      const before = sref.current;
      const route = routeUtterance(before, clean);
      if (route.type === "confirm") { const r = confirmLatest(before, "voice"); afterOutcome(r.session, r.outcome, clean); return; }
      if (route.type === "reject") { const r = rejectLatest(before, "voice"); afterOutcome(r.session, r.outcome, clean); return; }
      if (route.type === "patch") { const r = patchLatest(before, clean); afterOutcome(r.session, r.outcome, clean); return; }

      const parsed = await parseEntry(clean, before, source);
      let { session: s, outcome } = commitNew(sref.current, parsed.entry);
      const ms = performance.now() - t0;
      if (source !== "sample") s = recordLatency(s, source === "mic" ? "voice" : "typed", ms);
      if (outcome.entry) {
        setView({ entry_id: outcome.entry.id, latency_ms: ms, source, engine: parsed.engine, fallback_reason: parsed.fallback_reason, balance_after: outcome.balance_after });
      }
      apply(s);
      feedback(s, outcome, clean);
    } finally {
      setBusy(false);
    }
  }, [afterOutcome, apply, feedback, parseEntry]);

  const speech = useSpeechRecognition({
    lang: "hi-IN",
    onInterim: setInterim,
    onFinal: (t) => { void handle(t, micT0.current, "mic"); },
    onError: (code) => {
      const msg: Record<string, string> = {
        "not-allowed": "Mic permission is blocked. Use the sample chips or type instead.",
        "service-not-allowed": "Mic permission is blocked. Use the sample chips or type instead.",
        "no-speech": "Nothing heard. Tap the mic and try again.",
        "audio-capture": "No microphone found. Use the sample chips or type instead.",
        network: "Speech service unreachable. Type it instead; everything else still works.",
        unsupported: "This browser has no speech recognition. Type it or use the sample chips.",
      };
      setInterim("");
      setTypedOpen(true);
      showToast({ msg: msg[code] ?? "Mic problem. Type it instead.", kind: "warn" });
    },
  });

  const onMic = () => {
    if (speech.listening) { speech.stop(); return; }
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    micT0.current = performance.now();
    setInterim("");
    speech.start();
  };

  const submitTyped = () => {
    const t0 = typedT0.current ?? performance.now();
    const text = typed;
    setTyped("");
    typedT0.current = null;
    void handle(text, t0, "typed");
  };

  const findEntry = (id: string | undefined): ZaroEntry | undefined =>
    id ? [...session.drafts, ...session.ledger.entries, ...session.rejected].find((e) => e.id === id) : undefined;
  const focus = findEntry(view?.entry_id);
  const waiting = session.drafts.at(-1);

  const receipt = useMemo(() => {
    if (!focus || focus.status !== "verified" || !focus.customer.value) return null;
    const c = session.ledger.customers[focus.customer.value];
    if (!c) return null;
    return buildReceipt(focus, c, session.ledger.merchant, view?.balance_after ?? c.balance, { payPageBase: origin || "https://example.invalid" });
  }, [focus, session.ledger, view?.balance_after, origin]);

  const sales = session.ledger.entries.filter((e) => e.kind === "sale");
  const reset = () => {
    if (!window.confirm("Reset the demo ledger and clear this session?")) return;
    apply(newSession());
    setView(null);
    setToast(null);
  };

  const Wrapper = embedded ? "div" : "main";
  return (
    <Wrapper className={embedded ? "app app-embedded" : "app"}>
      {embedded ? (
        <div className="toolbar">
          <button type="button" className="link" onClick={() => setSpeakOn((v) => !v)} aria-pressed={speakOn}>{speakOn ? "Voice readback on" : "Voice readback off"}</button>
          <button type="button" className="link" onClick={reset}>Reset demo</button>
        </div>
      ) : (
      <>
      <header className="top">
        <span className="wordmark">Zaro</span>
        <span className="top-sub">Gupta Kirana · demo data</span>
        <button type="button" className="link" onClick={() => setSpeakOn((v) => !v)} aria-pressed={speakOn}>{speakOn ? "Voice readback on" : "Voice readback off"}</button>
        <button type="button" className="link" onClick={reset}>Reset</button>
      </header>

      <section className="hero">
        <h1 className="hero-title">Don’t type your khata. Just speak it.</h1>
        <ul className="truths">
          <li>Zero typing</li>
          <li>Confidence-gated</li>
          <li>Every entry audited</li>
        </ul>
      </section>
      </>
      )}

      <section className="card counter" aria-label="Counter">
        <div className="mic-row">
          <button type="button" className="mic" data-on={speech.listening} onClick={onMic} aria-pressed={speech.listening} aria-label={speech.listening ? "Stop listening" : "Start listening"} disabled={busy}>
            <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2Z" /></svg>
          </button>
          <div className="mic-text" aria-live="polite">
            <p className="mic-status">{speech.listening ? "Listening… say it, then tap again" : busy ? "Working…" : speech.supported ? "Tap the mic and say it. Hindi, English or both." : "Type it or tap a sample below."}</p>
            <p className="interim">{interim || "\u00A0"}</p>
          </div>
        </div>

        <div className="chips" role="group" aria-label="Play a sample">
          <span className="chips-label">Play sample</span>
          {SAMPLE_UTTERANCES.map((s) => (
            <button key={s.id} type="button" className="chip" disabled={busy} onClick={() => void handle(s.transcript, performance.now(), "sample")} title={s.transcript}>{s.label}</button>
          ))}
        </div>

        <details className="typed" open={typedOpen || !speech.supported} onToggle={(e) => setTypedOpen((e.target as HTMLDetailsElement).open)}>
          <summary>Mic not working? Type instead</summary>
          <div className="typed-row">
            <textarea
              value={typed}
              rows={2}
              placeholder="Sharma ji ko do kilo chawal, 165 udhaar"
              onChange={(e) => { if (typedT0.current === null && e.target.value) typedT0.current = performance.now(); setTyped(e.target.value); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (typed.trim()) submitTyped(); } }}
            />
            <button type="button" className="btn btn-ink" disabled={!typed.trim() || busy} onClick={submitTyped}>Add</button>
          </div>
        </details>
      </section>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          <span>{toast.msg}</span>
          {toast.undoId && (
            <button type="button" className="link link-light" onClick={() => { const r = undoLast(sref.current); apply(r.session); feedback(r.session, r.outcome); }}>Undo</button>
          )}
        </div>
      )}

      {waiting && focus && waiting.id !== focus.id && (
        <p className="waiting">
          {session.drafts.length} Voice Draft{session.drafts.length > 1 ? "s" : ""} waiting. “haan” / “nahi” applies to the newest.{" "}
          <button type="button" className="link" onClick={() => setView((v) => ({ entry_id: waiting.id, latency_ms: v?.latency_ms ?? 0, source: v?.source ?? "typed", engine: "deterministic" }))}>Open it</button>
        </p>
      )}

      {focus && (
        <>
          <EntryCard
            entry={focus}
            customers={customers}
            view={view}
            readback={buildReadback(focus, customers)}
            onSpeak={() => speak(buildReadback(focus, customers), true)}
            busy={busy}
            onConfirm={() => { const r = confirmLatest(sref.current, "tap"); afterOutcome(r.session, r.outcome); }}
            onReject={() => { const r = rejectLatest(sref.current, "tap"); afterOutcome(r.session, r.outcome); }}
            onEdit={(edit: FieldEdit) => { const r = editLatestField(sref.current, edit); afterOutcome(r.session, r.outcome); if (r.outcome.entry) speak(buildReadback(r.outcome.entry, Object.values(r.session.ledger.customers)), speakOn); }}
          />
          {receipt && <ReceiptCard receipt={receipt} />}
          <AuditDrawer entry={focus} />
        </>
      )}

      <StatsStrip
        entries={session.ledger.entries.length}
        itemised={sales.filter((e) => e.items.length > 0).length}
        sales={sales.length}
        drafts={session.drafts.length}
        voiceMs={median(session.stats.voice_ms)}
        typedMs={median(session.stats.typed_ms)}
      />
      <LedgerList ledger={session.ledger} touched={session.last_touched} />
      <footer className="foot">Demo data is fictional. Numbers on this page are computed or measured in your browser.</footer>
    </Wrapper>
  );
}
