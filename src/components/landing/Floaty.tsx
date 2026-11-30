import type { CSSProperties, ComponentType } from "react";

type Anim = "a" | "b" | "c" | "d";
const v = (o: Record<string, string | number>) => o as CSSProperties;

/**
 * Three nested layers so the motions never fight:
 *  wrap = position + parallax, pop = spring-in + hover, art = endless float.
 */
export default function Floaty({
  Art, anim = "a", depth = 14, delay = 0, pop = 0, rot = 0, className = "", style = {},
}: {
  Art: ComponentType<{ className?: string; style?: CSSProperties }>;
  anim?: Anim; depth?: number; delay?: number; pop?: number; rot?: number; className?: string; style?: CSSProperties;
}) {
  return (
    <div className={`fl-wrap ${className}`} style={{ ...style, ...v({ "--depth": depth }) }}>
      <div className="fl-pop" style={v({ "--pd": `${pop}s` })}>
        <Art className="fl-art" style={v({ "--fa": `float-${anim}`, "--d": `${delay}s`, "--r": `${rot}deg` })} />
      </div>
    </div>
  );
}
