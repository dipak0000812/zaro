# Zaro brand notes

## Logo
Source: the logo concept board (stacked-stroke Z with a check, lowercase "zaro"). The shapes were traced from the concept, then straightened and re-rounded into clean vectors (`src/components/brand/logo-data.ts`, generated; do not hand-edit).
- `Logo` component: `variant` full | mark | wordmark, `accent` (check in Deep Emerald), `fluid`, `decorative`.
- Files in `public/brand/`: `zaro-logo.svg`, `zaro-logo-cream.svg` (for dark backgrounds), `zaro-logo-accent.svg`, `zaro-mark(.svg|-cream.svg)`, `zaro-wordmark.svg`, `favicon.svg`.
- Icons: `public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon.ico`. Social card: `public/og-image.png` (1200x630).
- Motion: three strokes slide in, the check pops, letters rise (plays once on scroll-in; static under reduced motion).
- Minimum size: mark 16 px, full lockup 90 px wide. Keep clear space equal to the check's height.
- Before launch: do a reverse-image search on the mark. It came from an AI-assisted concept, so uniqueness is unchecked.

## Colour (from the logo board)
| Token | Hex | Use |
|---|---|---|
| Deep Emerald | #059669 | Verified: fills, borders, the logo check |
| Warm Amber | #D97706 | Voice Draft: fills, borders |
| Crisp Coral | #DC2626 | Missing or unclear numbers only |
| Vast Ink | #111827 | Primary text, logo |
| Lumen Cream | #FAFAF9 | Canvas |
Text on a colour, or white on a colour, uses the darker `-ink` shades (#047857, #B45309, #B91C1C) to meet WCAG AA. Marigold #FFB627 and the pastel washes are illustration accents only.

## Type
Fraunces (display), Inter (UI), Noto Sans Devanagari (Hindi). All self-hosted through fontsource, so there are no external font requests.

## Imagery
Original vector illustrations (`src/components/art.tsx`) plus two photos in `public/photos/` (see `PHOTO-CREDITS.md`). Photos are WebP, each under 250 KB, and never upscaled past their native size.

## Motion
Floating stickers use three layers (position + pointer/scroll parallax, spring-in + hover, endless float). The hero ribbon carries real phrases along a curve. The shopkeeper's phone and sound arcs pulse. Everything stops under `prefers-reduced-motion`; parallax runs only for fine pointers.
