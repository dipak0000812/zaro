import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import Landing from "../src/components/landing/Landing";
import { heroFrames } from "../src/components/landing/HeroTransform";

describe("landing page (server render)", () => {
  const html = renderToString(<Landing />);

  it("has one h1, one main landmark, and the pitch line", () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html.match(/<main[ >]/g)).toHaveLength(1);
    expect(html).toContain("Don’t type your khata.");
    expect(html).toContain("Just speak it.");
  });
  it("renders every section and the live demo anchor", () => {
    for (const id of ['id="demo"', 'id="how"', 'id="trust"', 'id="built-for"', 'id="top"']) expect(html).toContain(id);
    expect(html).toContain('href="#demo"');
    expect(html).toContain("Play sample");
  });
  it("is fully visible without JavaScript (no hidden reveal state in the server HTML)", () => {
    expect(html).not.toContain("reveal-armed");
    expect(html).toContain("reveal-ssr");
  });
  it("decorative art is hidden from assistive tech and nothing renders as undefined", () => {
    expect(html).not.toMatch(/undefined|NaN|\[object/);
    const svgs = html.match(/<svg[^>]*>/g) ?? [];
    expect(svgs.length).toBeGreaterThan(10);
    // every svg is either hidden decoration or an explicitly labelled image (the logo)
    expect(svgs.every((s) => s.includes('aria-hidden="true"') || s.includes('role="img"'))).toBe(true);
  });
  it("makes no unverifiable claims: no invented stats, logos or testimonials", () => {
    expect(html).not.toMatch(/\d+\s?(million|lakh|crore|%\s+faster|x faster)|trusted by|testimonial|as seen/i);
  });
});

describe("hero card shows the REAL parser output", () => {
  const frames = heroFrames();
  it("all three examples are verified entries", () => {
    expect(frames.map((f) => f.entry.status)).toEqual(["verified", "verified", "verified"]);
  });
  it("Hinglish example carries the 145 -> 165 correction", () => {
    expect(frames[0].customer).toBe("Sunita Didi");
    expect(frames[0].entry.total.value).toBe(165);
    expect(frames[0].entry.corrections_applied).toEqual([{ applies_to: "amount", from: 145, to: 165, cue: "nahi" }]);
  });
  it("Devanagari example resolves to the same customer and total as Roman", () => {
    expect(frames[1].customer).toBe("Sharma Ji (Corner Wale)");
    expect(frames[1].entry.items.map((i) => i.name)).toEqual(["Chawal", "Chini"]);
    expect(frames[1].entry.total.value).toBe(165);
  });
  it("payment example is a payment from Ramesh for 100", () => {
    expect(frames[2].entry.kind).toBe("payment");
    expect(frames[2].customer).toBe("Ramesh Bhai");
    expect(frames[2].entry.total.value).toBe(100);
  });
});
