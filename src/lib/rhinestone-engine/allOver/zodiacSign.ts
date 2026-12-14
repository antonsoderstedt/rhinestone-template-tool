/**
 * A star sign with its name: the sign's symbol (two rows of stones, as on the sold templates) centred above a text template.
 *
 * Pure and deterministic. Lengths in millimetres, y runs down.
 */

import type { RhinestoneTemplate, Stone } from '../types/index';
import { resolveAllOverSpacing } from './allOverTemplate';
import { MOTIF_IDS, motifStones, type MotifId } from './motifs';

export const ZODIAC_SIGN_IDS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'] as const satisfies readonly MotifId[];

/** The sign a text names ("Aries", " ARIES "), or null. Several lines or other words are not a sign. */
export function zodiacSignOfText(text: string): MotifId | null {
  const word = text.trim().toLowerCase();
  return (ZODIAC_SIGN_IDS as readonly string[]).includes(word) && MOTIF_IDS.includes(word as MotifId) ? (word as MotifId) : null;
}

/**
 * The template with the symbol of `sign` above it, centred on it. The text moves down to make room, so nothing ends up above the
 * original top. Stones are the text's own size; the symbol's rows are a spacing apart, never closer than a stone allows.
 */
export function addZodiacSymbolAbove(template: RhinestoneTemplate, sign: MotifId): RhinestoneTemplate {
  const text = template.stones;
  if (text.length === 0) return template;
  const first = text[0]!;
  const { hole, minCentre } = resolveAllOverSpacing(first.stoneSize, 'dense', undefined);
  const pitch = Math.ceil(Math.max(minCentre, 1.4 * hole) * 100) / 100;
  const xs = text.map((s) => s.center.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...text.map((s) => s.center.y));
  const textWidth = maxX - minX;
  const size = Math.min(40 * pitch, Math.max(14 * pitch, textWidth * 0.45));
  const symbol = motifStones(sign, size, pitch, minCentre, 'filled');
  if (symbol.length === 0) return template;
  const sMinX = Math.min(...symbol.map((p) => p.x));
  const sMaxX = Math.max(...symbol.map((p) => p.x));
  const sMinY = Math.min(...symbol.map((p) => p.y));
  const sMaxY = Math.max(...symbol.map((p) => p.y));
  const gap = 3 * pitch;
  const shift = sMaxY - sMinY + gap;
  const dx = (minX + maxX) / 2 - (sMinX + sMaxX) / 2;
  const symbolStones: Stone[] = symbol.map((p, i) => ({
    id: `${template.id}-sign-${i + 1}`,
    center: { x: Math.round((p.x + dx) * 1e4) / 1e4, y: Math.round((p.y - sMinY + minY) * 1e4) / 1e4 },
    stoneSize: first.stoneSize,
    holeDiameterMm: first.holeDiameterMm,
    metadata: { placement: 'zodiac-sign' },
  }));
  const moved = text.map((s) => ({ ...s, center: { x: s.center.x, y: Math.round((s.center.y + shift) * 1e4) / 1e4 } }));
  const symbolWidth = sMaxX - sMinX;
  return {
    ...template,
    stones: [...symbolStones, ...moved],
    ...(template.heightMm !== undefined ? { heightMm: template.heightMm + shift } : {}),
    ...(template.widthMm !== undefined ? { widthMm: Math.max(template.widthMm, symbolWidth) } : {}),
  };
}
