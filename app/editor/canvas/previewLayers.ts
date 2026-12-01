/**
 * The preview of the finished pressing (plan 1.1): stones on the colour of the flock, with a shadow under each and a spark of light on top.
 * Drawn as a few paths, one for all the shadows and one for all the sparks, so a design of five thousand stones is three elements more, not ten thousand.
 * A view only: nothing here reaches the exported file.
 */

/** The flock colours the preview can show (the owner's material comes in many colours). */
export const FLOCK_COLOURS: ReadonlyArray<{ id: string; label: string; hex: string }> = [
  { id: 'black', label: 'Black', hex: '#141414' },
  { id: 'white', label: 'White', hex: '#f1eee8' },
  { id: 'red', label: 'Red', hex: '#a8232b' },
  { id: 'navy', label: 'Navy', hex: '#1c2a52' },
  { id: 'pink', label: 'Pink', hex: '#e39ab8' },
  { id: 'grey', label: 'Grey', hex: '#6b6f76' },
];

export const DEFAULT_FLOCK_HEX = FLOCK_COLOURS[0]!.hex;

/** A stone with no colour of its own is shown as a clear crystal in the preview. */
export const CRYSTAL_HEX = '#dfe9ff';

interface PreviewStone {
  center: { x: number; y: number };
  holeDiameterMm: number;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** One closed disc as path data (two arcs). */
const disc = (cx: number, cy: number, radius: number) => `M${r3(cx - radius)} ${r3(cy)}a${r3(radius)} ${r3(radius)} 0 1 0 ${r3(radius * 2)} 0a${r3(radius)} ${r3(radius)} 0 1 0 ${r3(-radius * 2)} 0`;

/** The stones themselves, one disc each, as one path (for a page that draws only the preview, such as a view link). */
export function bodyPath(stones: readonly PreviewStone[]): string {
  return stones.map((s) => disc(s.center.x, s.center.y, s.holeDiameterMm / 2)).join('');
}

/** A soft shadow under every stone: the stone's own size, moved a little down and to the right (the light comes from the upper left). */
export function shadowPath(stones: readonly PreviewStone[]): string {
  return stones.map((s) => {
    const r = s.holeDiameterMm / 2;
    return disc(s.center.x + r * 0.14, s.center.y + r * 0.24, r);
  }).join('');
}

/** A small bright spot on the upper left of every stone, where the light catches the facets. */
export function sparkPath(stones: readonly PreviewStone[]): string {
  return stones.map((s) => {
    const r = s.holeDiameterMm / 2;
    return disc(s.center.x - r * 0.3, s.center.y - r * 0.34, r * 0.2);
  }).join('');
}

/** Whether a colour is light, so the text and the shadow on it can be chosen: the relative luminance of a `#rrggbb`. */
export function isLightColour(hex: string): boolean {
  const channel = (offset: number) => {
    const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) > 0.35;
}
