import { describe, expect, it } from "vitest";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import Logo from "../src/components/brand/Logo";
import { LOGO } from "../src/components/brand/logo-data";
import Floaty from "../src/components/landing/Floaty";
import VoiceRibbon from "../src/components/landing/VoiceRibbon";
import Landing from "../src/components/landing/Landing";
import { StickerCoin } from "../src/components/art";

const pub = (p: string) => `public/${p}`;
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

describe("logo", () => {
  it("full lockup = 3 strokes + check + 4 letters", () => {
    const h = renderToStaticMarkup(<Logo />);
    expect(count(h, /class="zl-s zl-s\d"/g)).toBe(3);
    expect(count(h, /class="zl-check"/g)).toBe(1);
    expect(count(h, /class="zl-l zl-l\d"/g)).toBe(4);
    expect(h).toContain('role="img"');
    expect(h).toContain('aria-label="Zaro"');
  });
  it("mark and wordmark variants contain only their own parts", () => {
    const m = renderToStaticMarkup(<Logo variant="mark" />);
    const w = renderToStaticMarkup(<Logo variant="wordmark" />);
    expect(count(m, /zl-l /g)).toBe(0);
    expect(count(w, /zl-s /g) + count(w, /zl-check/g)).toBe(0);
  });
  it("accent colours only the check, decorative hides it from assistive tech, fluid fills its box", () => {
    const h = renderToStaticMarkup(<Logo accent decorative fluid />);
    expect(h).toContain('fill="var(--emerald)"');
    expect(h).toContain('aria-hidden="true"');
    expect(h).not.toContain('role="img"');
    expect(h).toContain("width:100%");
  });
  it("height drives width from the lockup's real aspect ratio", () => {
    const h = renderToStaticMarkup(<Logo height={30} />);
    const [, , w, ht] = LOGO.viewBox.full.split(" ").map(Number);
    expect(h).toContain(`width="${Math.round((30 * w) / ht)}"`);
  });
});

describe("brand kit files", () => {
  it.each(["zaro-logo.svg", "zaro-logo-cream.svg", "zaro-logo-accent.svg", "zaro-mark.svg", "zaro-mark-cream.svg", "zaro-wordmark.svg", "favicon.svg"])("brand/%s is valid SVG with paths", (f) => {
    const t = readFileSync(pub(`brand/${f}`), "utf8");
    expect(t.startsWith("<svg")).toBe(true);
    expect(count(t, /<path /g)).toBeGreaterThanOrEqual(4);
  });
  it("PNG icons have the right dimensions", () => {
    const dims = (f: string) => { const b = readFileSync(pub(f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
    expect(dims("icon-192.png")).toEqual([192, 192]);
    expect(dims("icon-512.png")).toEqual([512, 512]);
    expect(dims("icon-maskable-512.png")).toEqual([512, 512]);
    expect(dims("apple-touch-icon.png")).toEqual([180, 180]);
    expect(dims("og-image.png")).toEqual([1200, 630]);
    expect(existsSync(pub("favicon.ico"))).toBe(true);
  });
});

describe("photos", () => {
  const files = ["phone-hand", "gupta-kirana", "counter-grain", "counter-bills", "counter-weight", "counter-colour", "chai-sticker"].map((n) => `photos/${n}.webp`);
  it.each(files)("%s is a WebP under the 250 KB page-weight budget", (f) => {
    const b = readFileSync(pub(f));
    expect(b.subarray(0, 4).toString()).toBe("RIFF");
    expect(b.subarray(8, 12).toString()).toBe("WEBP");
    expect(statSync(pub(f)).size).toBeLessThan(250 * 1024);
  });
  it("only the reviewed files are shipped (no raw uploads or moodboard images)", () => {
    expect(readdirSync(pub("photos")).sort()).toEqual(files.map((f) => f.replace("photos/", "")).sort());
  });
  it("every photo on the page has real alt text, and the sticker is decorative", () => {
    const html = renderToString(<Landing />);
    for (const f of files.filter((x) => !x.includes("chai"))) {
      expect(html).toContain(f);
      const m = html.match(new RegExp(`<img[^>]*src="/${f}"[^>]*>`));
      expect(m, f).not.toBeNull();
      expect(m![0]).toMatch(/alt="[^"]{25,}"/);
    }
    expect(html).toMatch(/<img[^>]*chai-sticker\.webp[^>]*alt=""[^>]*aria-hidden="true"/);
  });
  it("the counter gallery renders four captioned tiles", () => {
    const html = renderToString(<Landing />);
    expect(html).toContain('id="counter"');
    expect(count(html, /<figure class="gtile"/g)).toBe(4);
    for (const c of ["Grains by the sack", "Paper bills, one calculator", "Sold by weight", "Every shelf, every day"]) expect(html).toContain(c);
  });
  it("photos are never displayed larger than their native width", () => {
    const html = renderToString(<Landing />);
    const widths: Record<string, number> = { "counter-grain": 735, "counter-bills": 720, "counter-weight": 675, "counter-colour": 736 };
    for (const [n, w] of Object.entries(widths)) {
      const m = html.match(new RegExp(`src="/photos/${n}\\.webp"[^>]*width="(\\d+)"|width="(\\d+)"[^>]*src="/photos/${n}\\.webp"`));
      expect(Number(m?.[1] ?? m?.[2])).toBeLessThanOrEqual(w);
    }
  });
});

describe("motion building blocks", () => {
  it("Floaty nests wrap > pop > art so parallax, spring-in and float never fight", () => {
    const h = renderToStaticMarkup(<Floaty Art={StickerCoin} anim="b" depth={22} pop={0.3} rot={-10} style={{ width: 90 }} />);
    expect(h).toMatch(/class="fl-wrap[^"]*"[^>]*--depth:22/);
    expect(h.indexOf("fl-wrap")).toBeLessThan(h.indexOf("fl-pop"));
    expect(h.indexOf("fl-pop")).toBeLessThan(h.indexOf("fl-art"));
    expect(h).toContain("--fa:float-b");
    expect(h).toContain("--pd:0.3s");
  });
  it("VoiceRibbon is decorative and carries real phrases", () => {
    const h = renderToString(<VoiceRibbon />);
    expect(h).toContain('aria-hidden="true"');
    expect(h).toContain("145 nahi 165");
    expect(h).toContain("Sharma Ji · 2 kg Chawal · ₹165");
    expect(count(h, /<textPath/g)).toBe(2);
  });
});
