import type { CSSProperties } from "react";

/** Real-photo die-cut sticker (white outline baked in). Decorative, so hidden from assistive tech. */
export function StickerChaiPhoto({ className, style }: { className?: string; style?: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/photos/chai-sticker.webp" width={412} height={412} alt="" aria-hidden="true" className={className} style={style} draggable={false} />;
}
