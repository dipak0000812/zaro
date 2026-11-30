"use client";
import { useEffect, useRef, useState } from "react";
import Logo from "./Logo";

/** Plays the logo's draw-in once when it scrolls into view. Server HTML is the finished logo, so nothing is hidden without JS. */
export default function LogoInView(props: React.ComponentProps<typeof Logo>) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"done" | "pending" | "play">("done");
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setState("pending");
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setState("play"); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`logo-inview logo-${state}`}><Logo {...props} /></div>;
}
