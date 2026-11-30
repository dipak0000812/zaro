"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Fade-up on scroll. Server HTML is fully visible, so nothing is hidden if JS or IntersectionObserver is missing. */
export default function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"ssr" | "armed" | "in">("ssr");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setState("in"); return; }
    if (el.getBoundingClientRect().top < window.innerHeight * 0.95) { setState("in"); return; }
    setState("armed");
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { setState("in"); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal reveal-${state} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}
