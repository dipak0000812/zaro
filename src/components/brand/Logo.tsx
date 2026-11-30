import { LOGO } from "./logo-data";

type Variant = "full" | "mark" | "wordmark";

/**
 * Zaro logo. Paths are split so the mark can animate (three strokes slide in, the check pops).
 * Colour follows `currentColor`; `accent` turns the check Deep Emerald (the "Verified" colour).
 * `fluid` makes it fill its container width; otherwise it is `height` px tall.
 */
export default function Logo({
  variant = "full", height = 32, accent = false, fluid = false, decorative = false, className = "",
}: { variant?: Variant; height?: number; accent?: boolean; fluid?: boolean; decorative?: boolean; className?: string }) {
  const vb = LOGO.viewBox[variant];
  const [, , w, h] = vb.split(" ").map(Number);
  const size = fluid ? { style: { width: "100%", height: "auto" } } : { width: Math.round((height * w) / h), height };
  return (
    <svg
      viewBox={vb}
      fill="currentColor"
      fillRule="evenodd"
      className={`zlogo ${className}`}
      {...size}
      {...(decorative ? { "aria-hidden": true, focusable: false } : { role: "img", "aria-label": "Zaro" })}
    >
      {variant !== "wordmark" && (
        <>
          {LOGO.strokes.map((d, i) => <path key={i} d={d} className={`zl-s zl-s${i + 1}`} />)}
          <path d={LOGO.check} className="zl-check" fill={accent ? "var(--emerald)" : undefined} />
        </>
      )}
      {variant !== "mark" && LOGO.letters.map((d, i) => <path key={`l${i}`} d={d} className={`zl-l zl-l${i + 1}`} />)}
    </svg>
  );
}
