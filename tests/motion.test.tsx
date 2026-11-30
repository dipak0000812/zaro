// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import Parallax from "../src/components/landing/Parallax";
import VoiceRibbon from "../src/components/landing/VoiceRibbon";
import LogoInView from "../src/components/brand/LogoInView";

class IO { constructor(public cb: (e: { isIntersecting: boolean }[]) => void) {} observe() { this.cb([{ isIntersecting: true }]); } disconnect() {} unobserve() {} }
function media(reduced: boolean, fine: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("reduce") ? reduced : q.includes("pointer: fine") ? fine : false,
    media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  }));
}
beforeEach(() => { vi.stubGlobal("IntersectionObserver", IO); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("reduced motion is respected everywhere", () => {
  it("Parallax sets nothing", () => {
    media(true, true);
    const { container } = render(<Parallax className="s"><i /></Parallax>);
    const el = container.firstChild as HTMLElement;
    expect(el.style.getPropertyValue("--mx")).toBe("");
  });
  it("VoiceRibbon never moves (startOffset stays 0)", () => {
    media(true, true);
    const raf = vi.fn(); vi.stubGlobal("requestAnimationFrame", raf);
    const { container } = render(<VoiceRibbon />);
    expect(raf).not.toHaveBeenCalled();
    expect(container.querySelectorAll("textPath")[0].getAttribute("startOffset")).toBe("0");
  });
  it("LogoInView leaves the finished logo visible", () => {
    media(true, true);
    const { container } = render(<LogoInView />);
    expect((container.firstChild as HTMLElement).className).toContain("logo-done");
  });
});

describe("motion runs when allowed", () => {
  it("Parallax converges on the pointer position and reports scroll depth", () => {
    media(false, true);
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { queue.push(cb); return queue.length; });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const frames = (n: number) => { for (let i = 0; i < n; i++) { const cbs = queue.splice(0); cbs.forEach((cb) => cb(performance.now())); } };
    const { container } = render(<Parallax className="s"><i /></Parallax>);
    const el = container.firstChild as HTMLElement;
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0, toJSON() {} });

    frames(3);
    expect(Math.abs(Number(el.style.getPropertyValue("--mx")))).toBeLessThan(0.01);     // idle: centred
    el.dispatchEvent(new PointerEvent("pointermove", { clientX: 400, clientY: 400 }));  // bottom-right corner
    frames(80);
    expect(Number(el.style.getPropertyValue("--mx"))).toBeGreaterThan(0.95);             // eased to +1
    expect(Number(el.style.getPropertyValue("--my"))).toBeGreaterThan(0.95);
    el.dispatchEvent(new PointerEvent("pointerleave"));
    frames(80);
    expect(Math.abs(Number(el.style.getPropertyValue("--mx")))).toBeLessThan(0.05);      // eases back to centre
    expect(el.style.getPropertyValue("--sy")).not.toBe("");
  });
  it("LogoInView arms then plays when scrolled into view", () => {
    media(false, true);
    const { container } = render(<LogoInView />);
    expect((container.firstChild as HTMLElement).className).toContain("logo-play");
  });
});
