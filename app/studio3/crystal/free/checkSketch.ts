import { channels } from '../../ideas/styleProfile';
import type { Preview, Step } from './session';
import type { Plan } from './brief';

function brightness(hex: string) {
  const [r, g, b] = channels(hex).map((byte) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// A preview heuristic for the flat swatches only. Reflections and material
// are not predictable from the garment's base colour or a custom photo.
function stronger(hex: string, fabric: number) {
  const rgb = channels(hex);
  const end = fabric < 0.18 ? 255 : 0;
  for (let i = 1; i <= 10; i++) {
    const tint =
      '#' +
      rgb
        .map((v) =>
          Math.round(v + ((end - v) * i) / 10)
            .toString(16)
            .padStart(2, '0')
        )
        .join('');
    if (contrast(fabric, brightness(tint)) >= 3) return tint;
  }
  return hex;
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export function checkSketch({ q, step }: Preview) {
  const { garment } = q.p;
  const { base } = step;
  const { settings } = base;
  let faint = 0;
  let colour: Step | undefined;
  let spacing: Step | undefined;
  if (!q.count || q.blocked) return { faint, colour, spacing };
  const visible = q.added.filter((l) => !l.hidden && !l.locked && l.material === 'stone');
  if (!visible.some((l) => garment.photo || garment.photos?.[l.side])) {
    const fabric = brightness(garment.tone);
    const swaps = new Map<string, string>();
    // Each addition is a monochrome stone layer. Count additions only, never
    // earlier work or foil. Preserve unrelated accents and variant offsets.
    for (const layer of visible) {
      if (!layer.dots?.length || contrast(fabric, brightness(layer.color)) >= 2) continue;
      faint += layer.dots.length;
      swaps.set(layer.color, stronger(layer.color, fabric));
    }
    if (faint) {
      const swap = (color: string) => swaps.get(color) ?? color;
      const accents: Plan['accents'] = base.accents && { ...base.accents };
      for (const hand of ['left', 'right'] as const) {
        const inks = accents?.[hand];
        if (accents && inks)
          accents[hand] = Object.fromEntries(Object.entries(inks).map(([kind, ink]) => [kind, swap(ink)]));
      }
      const drawing = { ...base.drawing, palette: base.drawing.palette.map(swap) };
      colour = { ...step, base: { ...base, drawing, accents }, label: 'Tydligare kontrast' };
    }
  }
  // Aim to avoid dropping positions from a dense drawing. Keep the user's
  // original budget, stone sizes, area, protections and seed. Retained
  // positions can belong to an earlier edit and must never be moved here.
  if (
    !base.art &&
    !base.keep?.length &&
    base.extraGap === undefined &&
    settings.material === 'stone' &&
    q.stats.thinned > q.count * 0.15 &&
    settings.density > 0.35
  ) {
    const density = Math.max(
      0.35,
      Math.round((20 * settings.density * q.count) / (q.count + q.stats.thinned)) / 20
    );
    spacing = {
      ...step,
      label: 'Luftigare fördelning',
      base: { ...base, settings: { ...settings, density } },
    };
  }
  return { faint, colour, spacing };
}
