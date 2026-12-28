import type { Layer, Stone } from '../project';
import { studioColor } from './studioFonts';

// Older projects keep colours but no channel numbers on their placed dots.
// When rim and centre share a colour, recover the original channels from the
// saved alphabet in word order, only if the count still matches the layer.
function originalChannels({ letterDesign: d, dots }: Layer) {
  if (
    !d ||
    !dots ||
    d.mode !== 'own' ||
    d.layout !== 'word' ||
    d.kerning?.joins ||
    !d.glyphs.some((g) => g.points.some((p) => p.channel))
  )
    return;
  const byChar = new Map(d.glyphs.map((g) => [g.character, g.points]));
  const channels: number[] = [];
  for (const ch of d.word.normalize('NFC')) {
    if (ch === ' ' || ch === '\n') continue;
    const points = byChar.get(ch);
    if (!points || points.length + channels.length > dots.length) return;
    for (const point of points) channels.push(point.channel ?? 0);
  }
  if (channels.length === dots.length) return channels;
}
export function paint(layer: Layer, color: string): Pick<Layer, 'color' | 'dots'> {
  if (!layer.dots) return { color };
  const primary = layer.letterDesign?.color;
  const channels = primary ? originalChannels(layer) : undefined;
  const dots = layer.dots.map((dot, i): Stone => {
    if (primary) {
      if (dot.fixedColor) return dot;
      const channel = channels?.[i];
      if (channel) return { ...dot, color: studioColor({ channel }, primary), fixedColor: true };
      if (channel === undefined && dot.color !== primary) return { ...dot, fixedColor: true };
    }
    return { ...dot, color };
  });
  return { color, dots };
}
