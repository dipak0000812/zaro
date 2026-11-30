import type { CSSProperties } from "react";

/** Original Zaro illustration set. Flat sticker style: ink outline, pastel fills. Vector = crisp at any resolution. */
export const C = {
  ink: "#111827", paper: "#FAFAF9", cream: "#FFF4DC", marigold: "#FFB627", tomato: "#FF6B4A",
  mint: "#BFEBD7", leaf: "#2F9E6E", sky: "#CFE3FF", lilac: "#DCD3FF", blush: "#FFD6D0",
  butter: "#FFF0A8", peach: "#FFD9B0", skin1: "#E8B48A", skin2: "#C98B5E", skin3: "#8D5A3B", wood: "#E4A15D",
} as const;
const S = { stroke: C.ink, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
interface P { className?: string; style?: CSSProperties }
const svgProps = (p: P, viewBox: string) => ({ viewBox, className: p.className, style: p.style, "aria-hidden": true as const, focusable: false as const });

/** Outlined limb: ink stroke under a coloured stroke. */
function Limb({ d, color, w = 20 }: { d: string; color: string; w?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={C.ink} strokeWidth={w + 6} strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" />
    </>
  );
}

function Face({ cx, cy, r, skin, mustache, bindi }: { cx: number; cy: number; r: number; skin: string; mustache?: boolean; bindi?: boolean }) {
  return (
    <g>
      <circle cx={cx - r + 2} cy={cy + 4} r={r * 0.17} fill={skin} {...S} />
      <circle cx={cx + r - 2} cy={cy + 4} r={r * 0.17} fill={skin} {...S} />
      <circle cx={cx} cy={cy} r={r} fill={skin} {...S} />
      <circle cx={cx - r * 0.36} cy={cy - 2} r={r * 0.075} fill={C.ink} />
      <circle cx={cx + r * 0.36} cy={cy - 2} r={r * 0.075} fill={C.ink} />
      <path d={`M${cx - r * 0.52} ${cy - r * 0.26} q${r * 0.16} -${r * 0.12} ${r * 0.32} 0`} fill="none" {...S} strokeWidth={2.4} />
      <path d={`M${cx + r * 0.2} ${cy - r * 0.26} q${r * 0.16} -${r * 0.12} ${r * 0.32} 0`} fill="none" {...S} strokeWidth={2.4} />
      <path d={`M${cx - r * 0.3} ${cy + r * 0.38} q${r * 0.3} ${r * 0.3} ${r * 0.6} 0`} fill="#fff" {...S} strokeWidth={2.6} />
      {mustache && <path d={`M${cx - r * 0.34} ${cy + r * 0.26} q${r * 0.34} -${r * 0.2} ${r * 0.68} 0 q-${r * 0.18} ${r * 0.14} -${r * 0.34} 0 q-${r * 0.16} ${r * 0.14} -${r * 0.34} 0z`} fill={C.ink} {...S} strokeWidth={1.5} />}
      {bindi && <circle cx={cx} cy={cy - r * 0.5} r={r * 0.07} fill={C.tomato} />}
    </g>
  );
}

export function Shopkeeper(p: P) {
  return (
    <svg {...svgProps(p, "0 0 240 250")}>
      <Limb d="M70 160 Q52 190 58 218" color={C.cream} w={24} />
      <circle cx="58" cy="222" r="13" fill={C.skin2} {...S} />
      <path d="M52 250 V176 Q52 136 92 130 H148 Q188 136 188 176 V250 Z" fill={C.cream} {...S} />
      <path d="M84 156 H156 V250 H84 Z" fill={C.marigold} {...S} />
      <rect x="100" y="204" width="40" height="28" rx="7" fill={C.peach} {...S} />
      <path d="M96 156 L120 176 L144 156" fill="none" {...S} />
      <rect x="106" y="108" width="28" height="30" fill={C.skin2} {...S} />
      <Face cx={120} cy={86} r={40} skin={C.skin2} mustache />
      <path d="M78 70 Q120 24 162 70 L162 76 Q120 62 78 76 Z" fill="#fff" {...S} />
      <Limb d="M172 160 Q206 156 208 118" color={C.cream} w={24} />
      <circle cx="208" cy="110" r="13" fill={C.skin2} {...S} />
      <rect x="196" y="58" width="30" height="50" rx="7" fill={C.ink} />
      <rect x="200" y="64" width="22" height="34" rx="3" fill="#fff" />
      {["M204 86 v-6", "M208 86 v-14", "M212 86 v-10", "M216 86 v-18"].map((d, i) => (
        <path key={i} d={d} className={`sk-bar sk-b${i + 1}`} stroke={C.marigold} strokeWidth="3" strokeLinecap="round" />
      ))}
      {["M170 76 q10 10 0 20", "M180 70 q16 16 0 32", "M190 64 q22 22 0 44"].map((d, i) => (
        <path key={i} d={d} className={`sk-wave sk-w${i + 1}`} fill="none" stroke={C.marigold} strokeWidth="3.5" strokeLinecap="round" />
      ))}
    </svg>
  );
}

export function Customer(p: P) {
  return (
    <svg {...svgProps(p, "0 0 200 240")}>
      <path d="M44 240 V170 Q44 130 84 124 H116 Q156 130 156 170 V240 Z" fill={C.lilac} {...S} />
      <path d="M70 130 Q100 190 150 150 L156 176 Q100 214 62 160 Z" fill={C.blush} {...S} />
      <rect x="86" y="104" width="28" height="28" fill={C.skin1} {...S} />
      <circle cx="100" cy="40" r="20" fill={C.ink} {...S} />
      <path d="M58 82 Q60 30 100 32 Q140 30 142 82 Q120 56 100 58 Q80 56 58 82Z" fill={C.ink} {...S} />
      <Face cx={100} cy={82} r={36} skin={C.skin1} bindi />
      <Limb d="M74 164 Q92 186 100 168" color={C.lilac} w={20} />
      <Limb d="M126 164 Q108 186 100 168" color={C.lilac} w={20} />
      <circle cx="100" cy="166" r="11" fill={C.skin1} {...S} />
    </svg>
  );
}

function QueueFigure({ x, body, skin, hair }: { x: number; body: string; skin: string; hair: string }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="-15" y="270" width="30" height="40" rx="12" fill={body} {...S} />
      <circle cx="0" cy="256" r="15" fill={skin} {...S} />
      <path d="M-15 252 Q0 232 15 252 Q0 246 -15 252Z" fill={hair} {...S} strokeWidth={2} />
    </g>
  );
}

/** Wide shop-front scene for the closing section. */
export function CounterScene(p: P) {
  const awning = Array.from({ length: 12 }, (_, i) => i);
  const jars = [["#CFE3FF", 0], ["#FFD6D0", 1], ["#BFEBD7", 2], ["#FFF0A8", 3], ["#DCD3FF", 4], ["#FFD9B0", 5], ["#CFE3FF", 6], ["#BFEBD7", 7]] as const;
  return (
    <svg {...svgProps(p, "0 0 880 380")}>
      <rect width="880" height="380" fill="none" />
      <ellipse cx="440" cy="352" rx="420" ry="16" fill="#ECE7DD" />
      <rect x="130" y="96" width="620" height="236" rx="8" fill="#FFE7BE" {...S} />
      <rect x="170" y="150" width="540" height="118" rx="6" fill={C.cream} {...S} />
      <path d="M170 208 H710" {...S} strokeWidth={2.5} />
      {jars.map(([c, i]) => (
        <g key={i}>
          <rect x={196 + i * 62} y={166} width="40" height="38" rx="9" fill={c} {...S} strokeWidth={2.4} />
          <rect x={202 + i * 62} y={158} width="28" height="9" rx="3" fill={C.ink} />
          <rect x={196 + i * 62} y={224} width="40" height="38" rx="9" fill={jars[(i + 3) % 8][0]} {...S} strokeWidth={2.4} />
          <rect x={202 + i * 62} y={216} width="28" height="9" rx="3" fill={C.ink} />
        </g>
      ))}
      <rect x="150" y="38" width="580" height="54" rx="12" fill={C.ink} />
      <text x="440" y="75" textAnchor="middle" fontSize="30" fontWeight="800" fill={C.cream} fontFamily="Georgia, serif" letterSpacing="3">GUPTA KIRANA</text>
      {awning.map((i) => (
        <g key={i}>
          <rect x={120 + i * 53.4} y="96" width="53.4" height="44" fill={i % 2 ? "#fff" : C.marigold} {...S} strokeWidth={2.4} />
          <path d={`M${120 + i * 53.4} 140 a26.7 24 0 0 0 53.4 0`} fill={i % 2 ? "#fff" : C.marigold} {...S} strokeWidth={2.4} />
        </g>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <path d={`M${230 + i * 140} 164 v22`} stroke={C.ink} strokeWidth="2" />
          <rect x={218 + i * 140} y="186" width="24" height="32" rx="4" fill={[C.blush, C.mint, C.butter, C.sky][i]} {...S} strokeWidth={2.4} />
        </g>
      ))}
      <svg aria-hidden="true" x="345" y="104" width="190" height="198" viewBox="0 0 240 250"><Shopkeeper /></svg>
      <rect x="150" y="286" width="580" height="46" rx="8" fill={C.wood} {...S} />
      <rect x="140" y="272" width="600" height="18" rx="6" fill="#F2B876" {...S} />
      <path d="M190 300 v20 M290 300 v20 M390 300 v20 M490 300 v20 M590 300 v20 M690 300 v20" stroke={C.ink} strokeWidth="2" opacity="0.35" />
      <svg aria-hidden="true" x="8" y="204" width="118" height="142" viewBox="0 0 200 240"><Customer /></svg>
      <g transform="translate(0 30)">
        <QueueFigure x={790} body={C.sky} skin={C.skin1} hair={C.ink} />
        <QueueFigure x={832} body={C.butter} skin={C.skin3} hair={C.ink} />
      </g>
      <svg aria-hidden="true" x="722" y="120" width="64" height="64" viewBox="0 0 120 120"><StickerCoin /></svg>
    </svg>
  );
}

export function StickerCoin(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <circle cx="60" cy="60" r="44" fill={C.marigold} {...S} />
      <circle cx="60" cy="60" r="33" fill="none" {...S} strokeWidth={2.4} strokeDasharray="3 6" />
      <text x="60" y="76" textAnchor="middle" fontSize="46" fontWeight="800" fill={C.ink} fontFamily="Georgia, serif">₹</text>
    </svg>
  );
}
export function StickerMic(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <rect x="44" y="14" width="32" height="58" rx="16" fill={C.lilac} {...S} />
      <path d="M52 30 h16 M52 40 h16 M52 50 h16" stroke={C.ink} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M28 58 a32 32 0 0 0 64 0" fill="none" {...S} />
      <path d="M60 90 v16 M42 106 h36" fill="none" {...S} />
    </svg>
  );
}
export function StickerChat(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <path d="M16 30 Q16 14 32 14 H92 Q108 14 108 30 V66 Q108 82 92 82 H52 L30 104 V82 H32 Q16 82 16 66 Z" fill={C.mint} {...S} />
      <path d="M32 34 h46 M32 48 h34" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
      <path d="M70 66 l7 7 l13 -15 M80 66 l7 7 l13 -15" fill="none" stroke={C.leaf} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function StickerReceipt(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <path d="M28 10 H92 V106 l-8 -7 l-8 7 l-8 -7 l-8 7 l-8 -7 l-8 7 l-8 -7 l-8 7 Z" fill="#fff" {...S} />
      <path d="M38 28 h24 M38 42 h20 M38 56 h26" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
      <path d="M72 28 h10 M72 42 h10 M72 56 h10" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
      <rect x="36" y="70" width="48" height="16" rx="4" fill={C.marigold} {...S} strokeWidth={2.4} />
    </svg>
  );
}
export function StickerQR(p: P) {
  const dots = [[52, 52], [64, 52], [52, 64], [76, 64], [64, 76], [76, 76], [88, 52], [88, 88], [52, 88], [64, 88], [76, 52]];
  const finder = (x: number, y: number) => (
    <g>
      <rect x={x} y={y} width="26" height="26" fill="#fff" {...S} strokeWidth={3} />
      <rect x={x + 8} y={y + 8} width="10" height="10" fill={C.ink} />
    </g>
  );
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <rect x="10" y="10" width="100" height="100" rx="12" fill="#fff" {...S} />
      {finder(20, 20)}{finder(74, 20)}{finder(20, 74)}
      {dots.map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="8" fill={C.ink} />)}
    </svg>
  );
}
export function StickerChai(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <path d="M44 22 q-8 10 0 18 M60 18 q-8 12 0 22 M76 22 q-8 10 0 18" fill="none" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
      <path d="M30 48 H90 L84 104 Q83 110 77 110 H43 Q37 110 36 104 Z" fill={C.peach} {...S} />
      <path d="M34 62 H86" stroke={C.ink} strokeWidth="2.5" />
      <path d="M90 58 q22 2 18 22 q-4 14 -22 12" fill="none" {...S} />
    </svg>
  );
}
export function StickerJar(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <rect x="32" y="12" width="56" height="16" rx="5" fill={C.ink} />
      <rect x="28" y="28" width="64" height="82" rx="14" fill={C.sky} {...S} />
      <rect x="38" y="52" width="44" height="32" rx="6" fill="#fff" {...S} strokeWidth={2.4} />
      <path d="M46 62 h28 M46 72 h18" stroke={C.ink} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
export function StickerBell(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <path d="M60 14 v8" {...S} />
      <path d="M32 84 Q38 70 38 52 Q38 28 60 26 Q82 28 82 52 Q82 70 88 84 Z" fill={C.butter} {...S} />
      <path d="M50 92 q10 12 20 0" fill="none" {...S} />
      <circle cx="90" cy="30" r="16" fill={C.mint} {...S} />
      <path d="M82 30 l6 6 l11 -12" fill="none" stroke={C.leaf} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function StickerShield(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <path d="M60 10 L100 24 V58 Q100 90 60 110 Q20 90 20 58 V24 Z" fill={C.mint} {...S} />
      <path d="M40 60 l14 14 l28 -30" fill="none" stroke={C.ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function StickerNote(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <path d="M22 14 L92 10 L100 100 L30 108 Z" fill={C.butter} {...S} />
      <path d="M36 34 q8 -8 16 0 t16 0 M36 52 q8 -8 16 0 t16 0 M36 70 q8 -8 16 0" fill="none" stroke={C.ink} strokeWidth="3" strokeLinecap="round" />
      <path d="M32 88 L88 24" stroke={C.tomato} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
export function StickerQueue(p: P) {
  const heads = [[28, C.skin2, C.sky], [60, C.skin1, C.blush], [92, C.skin3, C.mint]] as const;
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      {heads.map(([x, skin, body], i) => (
        <g key={i}>
          <rect x={x - 15} y="66" width="30" height="40" rx="13" fill={body} {...S} />
          <circle cx={x} cy="48" r="15" fill={skin} {...S} />
          <path d={`M${x - 15} 44 Q${x} 22 ${x + 15} 44 Q${x} 38 ${x - 15} 44Z`} fill={C.ink} {...S} strokeWidth={2} />
        </g>
      ))}
    </svg>
  );
}
export function StickerCapsule(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <g transform="rotate(-35 60 60)">
        <path d="M60 36 H36 a24 24 0 0 0 0 48 H60 Z" fill={C.blush} {...S} />
        <path d="M60 36 H84 a24 24 0 0 1 0 48 H60 Z" fill="#fff" {...S} />
      </g>
    </svg>
  );
}
export function StickerWrench(p: P) {
  return (
    <svg {...svgProps(p, "0 0 120 120")}>
      <g transform="rotate(38 60 60)">
        <rect x="52" y="30" width="16" height="78" rx="7" fill={C.wood} {...S} />
        <rect x="26" y="12" width="68" height="28" rx="7" fill={C.sky} {...S} />
        <path d="M34 22 h20" stroke={C.ink} strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Logomark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill={C.ink} />
      <rect x="9" y="17" width="4.5" height="8" rx="2.25" fill={C.paper} />
      <rect x="17" y="11" width="4.5" height="20" rx="2.25" fill={C.paper} />
      <rect x="25" y="15" width="4.5" height="12" rx="2.25" fill={C.paper} />
      <circle cx="32.5" cy="12" r="3.2" fill={C.marigold} />
    </svg>
  );
}
