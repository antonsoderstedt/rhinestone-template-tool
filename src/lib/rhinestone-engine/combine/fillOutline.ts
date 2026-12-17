/**
 * Fills a combined outline with stones: the same fill the Artwork tool uses, with the outline kept where it is (no rescaling).
 * Pure and deterministic.
 */

import type { Stone, StoneSizeId } from '../types/index';
import { createPolylineFilledRhinestoneTemplate } from '../fill/fillTemplate';
import type { Outline } from './outlineBoolean';

export interface FillOutlineOptions {
  stoneSize: StoneSizeId;
  /** Centre-to-centre distance; the stone size's own recommendation when left out. */
  spacingMm?: number;
  /** Fill pattern: hexagonal packing by default, as in the Artwork tool. */
  pattern?: 'grid' | 'offset-grid';
}

/** Stones inside the outline (holes respected), at the outline's own coordinates. Empty when the outline is empty or too small. */
export function fillOutline(outline: Outline, options: FillOutlineOptions): Stone[] {
  const rings = outline.filter((ring) => ring.length >= 3);
  if (rings.length === 0) return [];
  try {
    const template = createPolylineFilledRhinestoneTemplate({
      id: 'combined',
      name: 'combined',
      polylines: rings.map((points) => ({ points, closed: true })),
      stoneSize: options.stoneSize,
      coverageMode: 'fill',
      fillPattern: options.pattern ?? 'offset-grid',
      customSpacingMm: options.spacingMm,
      densityPreset: options.spacingMm === undefined ? 'standard' : 'custom',
      preserveAspectRatio: true,
    });
    return template.stones;
  } catch {
    return [];
  }
}
