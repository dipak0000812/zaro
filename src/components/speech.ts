"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface SpeechHandlers {
  lang: string;
  onInterim: (t: string) => void;
  onFinal: (t: string) => void;
  onError: (code: string) => void;
}

/** Browser Web Speech API (Chrome/Edge/Android). `supported` is resolved after mount to avoid hydration mismatch. */
export function useSpeechRecognition(h: SpeechHandlers) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);
  const handlers = useRef(h);
  handlers.current = h;

  useEffect(() => {
    const w = window as any;
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => { try { recRef.current?.abort(); } catch { /* noop */ } };
  }, []);

  const start = useCallback(() => {
    const w = window as any;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) { handlers.current.onError("unsupported"); return; }
    const rec = new Ctor();
    rec.lang = handlers.current.lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let delivered = false;
    let last = "";
    rec.onresult = (ev: any) => {
      let text = "";
      let isFinal = false;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        text += ev.results[i][0].transcript;
        if (ev.results[i].isFinal) isFinal = true;
      }
      last = text;
      if (isFinal && !delivered) { delivered = true; handlers.current.onFinal(text); }
      else if (!isFinal) handlers.current.onInterim(text);
    };
    rec.onerror = (ev: any) => { handlers.current.onError(String(ev.error || "error")); };
    rec.onend = () => {
      setListening(false);
      if (!delivered && last.trim()) { delivered = true; handlers.current.onFinal(last); }
    };
    try { rec.start(); recRef.current = rec; setListening(true); } catch { handlers.current.onError("start_failed"); }
  }, []);

  const stop = useCallback(() => { try { recRef.current?.stop(); } catch { /* noop */ } }, []);
  return { supported, listening, start, stop };
}

/** Short two-note chime via WebAudio (no asset file, works offline). */
export function chime() {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new AC();
    const t = ctx.currentTime;
    [880, 1318.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.09 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.25);
    });
    setTimeout(() => ctx.close(), 700);
  } catch { /* audio is a nicety, never fatal */ }
}

export function speak(text: string, enabled: boolean) {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch { /* noop */ }
}
