"use client";
import { useEffect, useRef } from "react";

/** Real phrases, first as spoken (faint), then as Zaro writes them (bold). Both loop along one curve. */
const SPOKEN = "sharma ji ko do kilo chawal… ek pao chini… 145 nahi 165… udhaar likho…  ramesh bhai ne sau rupaye diye…  aadha kilo dal, ek litre tel…  ";
const WRITTEN = "Sharma Ji · 2 kg Chawal · ₹165 · udhaar ✓     Ramesh Bhai · ₹100 · paid ✓     Sunita Didi · ½ kg Dal · ₹165 ✓     ";
const REPEAT = 4;

export default function VoiceRibbon() {
  const faint = useRef<SVGTextPathElement>(null);
  const bold = useRef<SVGTextPathElement>(null);
  const box = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let a = 0, b = 0, last = performance.now(), raf = 0, visible = true;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      a = (a + dt * 22) % 1400; b = (b + dt * 40) % 1900;
      faint.current?.setAttribute("startOffset", String(-a));
      bold.current?.setAttribute("startOffset", String(-b));
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    });
    if (box.current) io.observe(box.current);
    const onVis = () => { if (!document.hidden && visible) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  return (
    <div className="ribbon-clip" aria-hidden="true">
    <svg ref={box} className="ribbon" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <path id="ribbon-a" d="M -60 520 C 120 610, 260 330, 430 380 S 720 150, 880 40" />
        <path id="ribbon-b" d="M -60 420 C 140 500, 300 250, 470 300 S 740 90, 880 -20" />
      </defs>
      <text className="rb-faint"><textPath ref={faint} href="#ribbon-a" startOffset="0">{SPOKEN.repeat(REPEAT)}</textPath></text>
      <text className="rb-bold"><textPath ref={bold} href="#ribbon-b" startOffset="0">{WRITTEN.repeat(REPEAT)}</textPath></text>
    </svg>
    </div>
  );
}
