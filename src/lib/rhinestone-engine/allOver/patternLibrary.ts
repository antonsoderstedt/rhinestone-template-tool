/**
 * A library of ready-made all-over patterns: each a pattern, its choices and a spacing set as a number of hole widths, so the same entry looks
 * the same in SS6, SS8 and SS10 and in the three densities. `resolvePatternPreset` turns an entry into what the Grid tool needs.
 *
 * Pure and deterministic. Lengths in millimetres.
 */

import type { StoneSizeId } from '../types/index';
import { resolveAllOverSpacing, type AllOverPattern, type AllOverStyle } from './allOverTemplate';

export type PatternCategory = 'scatter' | 'lattice' | 'lines' | 'border' | 'fade' | 'sparkle' | 'motifs';
export type PatternDensity = 'open' | 'standard' | 'tight';

export const PATTERN_CATEGORIES: ReadonlyArray<{ id: PatternCategory; label: string }> = [
  { id: 'scatter', label: 'Scatter' },
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'motifs', label: 'Motifs' },
  { id: 'lattice', label: 'Dots in rows' },
  { id: 'lines', label: 'Lines and waves' },
  { id: 'border', label: 'Borders' },
  { id: 'fade', label: 'Fades and rings' },
];

/** The centre-to-centre distance as a number of hole widths. The engine never goes below what a stone needs. */
export const PATTERN_DENSITY_FACTORS: Readonly<Record<PatternDensity, number>> = { tight: 1.5, standard: 2.4, open: 3.6 };
export const PATTERN_DENSITIES: ReadonlyArray<{ id: PatternDensity; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'standard', label: 'Standard' },
  { id: 'tight', label: 'Tight' },
];

export interface PatternPreset {
  id: string;
  label: string;
  category: PatternCategory;
  pattern: AllOverPattern;
  /** The pattern's own choices. The line gap is set by `gapFactor`, the accent size by `accent`. */
  style?: AllOverStyle;
  /** `lines` and `waves`: the distance between lines as a number of stone spacings. */
  gapFactor?: number;
  /** `motifs`: how big a motif is and how far apart they are, as a number of standard stone spacings (so the size follows the stone size). */
  motifSizeFactor?: number;
  motifGapFactor?: number;
  /** Sprinkle accent stones of a larger size among the others, this share of them. */
  accentShare?: number;
}

export const PATTERN_PRESETS: readonly PatternPreset[] = [
  { id: 'scatter', label: 'Scatter', category: 'scatter', pattern: 'scatter' },
  { id: 'scatter-sparkle', label: 'Scatter with sparkle', category: 'sparkle', pattern: 'scatter', accentShare: 0.08 },
  { id: 'offset-sparkle', label: 'Offset rows with sparkle', category: 'sparkle', pattern: 'hex', accentShare: 0.06 },
  { id: 'fade-sparkle', label: 'Fade with sparkle', category: 'sparkle', pattern: 'fade', style: { fadeFrom: 'top', fadeRatio: 2.4 }, accentShare: 0.06 },
  { id: 'hearts', label: 'Hearts', category: 'motifs', pattern: 'motifs', style: { motifs: ['heart'], motifLayout: 'offset', motifTiltDeg: 12 }, motifSizeFactor: 3.6, motifGapFactor: 1.2 },
  { id: 'hearts-filled', label: 'Filled hearts', category: 'motifs', pattern: 'motifs', style: { motifs: ['heart'], motifLayout: 'offset', motifFill: 'filled', motifTiltDeg: 12 }, motifSizeFactor: 4, motifGapFactor: 1.2 },
  { id: 'stars', label: 'Stars', category: 'motifs', pattern: 'motifs', style: { motifs: ['star'], motifLayout: 'scatter', motifTiltDeg: 25, motifSizeJitter: 0.15 }, motifSizeFactor: 3.2, motifGapFactor: 1.4 },
  { id: 'sparkles', label: 'Sparkles', category: 'motifs', pattern: 'motifs', style: { motifs: ['sparkle'], motifLayout: 'scatter', motifSizeJitter: 0.35 }, motifSizeFactor: 2.6, motifGapFactor: 2 },
  { id: 'butterflies', label: 'Butterflies', category: 'motifs', pattern: 'motifs', style: { motifs: ['butterfly'], motifLayout: 'scatter', motifTiltDeg: 25, motifSizeJitter: 0.1 }, motifSizeFactor: 4.2, motifGapFactor: 1.6 },
  { id: 'flowers', label: 'Flowers', category: 'motifs', pattern: 'motifs', style: { motifs: ['flower'], motifLayout: 'offset', motifTiltDeg: 20 }, motifSizeFactor: 4, motifGapFactor: 1.2 },
  { id: 'celestial', label: 'Moons and stars', category: 'motifs', pattern: 'motifs', style: { motifs: ['moon', 'star', 'sparkle'], motifLayout: 'scatter', motifTiltDeg: 25, motifSizeJitter: 0.2 }, motifSizeFactor: 3.2, motifGapFactor: 1.6 },
  { id: 'coquette', label: 'Bows and hearts', category: 'motifs', pattern: 'motifs', style: { motifs: ['bow', 'heart'], motifLayout: 'offset', motifTiltDeg: 10 }, motifSizeFactor: 3.4, motifGapFactor: 1.3 },
  { id: 'y2k', label: 'Y2K mix', category: 'motifs', pattern: 'motifs', style: { motifs: ['butterfly', 'star', 'heart', 'sparkle', 'bolt'], motifLayout: 'scatter', motifTiltDeg: 20, motifSizeJitter: 0.2 }, motifSizeFactor: 3.4, motifGapFactor: 1.5 },
  { id: 'cute-mix', label: 'Cute mix', category: 'motifs', pattern: 'motifs', style: { motifs: ['heart', 'star', 'flower', 'bow'], motifLayout: 'offset', motifTiltDeg: 12 }, motifSizeFactor: 3.4, motifGapFactor: 1.3 },
  { id: 'gems', label: 'Gems', category: 'motifs', pattern: 'motifs', style: { motifs: ['gem'], motifLayout: 'offset' }, motifSizeFactor: 3.2, motifGapFactor: 1.3 },
  { id: 'bubbles', label: 'Bubbles', category: 'motifs', pattern: 'motifs', style: { motifs: ['circle'], motifLayout: 'scatter', motifSizeJitter: 0.4 }, motifSizeFactor: 2.8, motifGapFactor: 1.2 },
  { id: 'grid', label: 'Grid', category: 'lattice', pattern: 'grid' },
  { id: 'offset', label: 'Offset rows', category: 'lattice', pattern: 'hex' },
  { id: 'diagonal', label: 'Diagonal', category: 'lattice', pattern: 'diagonal' },
  { id: 'diamond', label: 'Diamond dots', category: 'lattice', pattern: 'diamond' },
  { id: 'stripes-across', label: 'Stripes across', category: 'lines', pattern: 'lines', style: { lineAngleDeg: 0 }, gapFactor: 2 },
  { id: 'stripes-down', label: 'Stripes down', category: 'lines', pattern: 'lines', style: { lineAngleDeg: 90 }, gapFactor: 2 },
  { id: 'stripes-diagonal', label: 'Diagonal stripes', category: 'lines', pattern: 'lines', style: { lineAngleDeg: 45 }, gapFactor: 2.5 },
  { id: 'stripes-diagonal-back', label: 'Diagonal stripes, the other way', category: 'lines', pattern: 'lines', style: { lineAngleDeg: 135 }, gapFactor: 2.5 },
  { id: 'waves', label: 'Waves', category: 'lines', pattern: 'waves', style: { lineAngleDeg: 0, waveAmplitudeMm: 5, waveLengthMm: 36 }, gapFactor: 2.5 },
  { id: 'big-waves', label: 'Big waves', category: 'lines', pattern: 'waves', style: { lineAngleDeg: 0, waveAmplitudeMm: 12, waveLengthMm: 70 }, gapFactor: 3 },
  { id: 'border-1', label: 'Border, one row', category: 'border', pattern: 'border', style: { borderRows: 1 } },
  { id: 'border-2', label: 'Border, two rows', category: 'border', pattern: 'border', style: { borderRows: 2 } },
  { id: 'border-3', label: 'Border, three rows', category: 'border', pattern: 'border', style: { borderRows: 3 } },
  { id: 'fade-down', label: 'Fade down', category: 'fade', pattern: 'fade', style: { fadeFrom: 'top', fadeRatio: 2.4 } },
  { id: 'fade-up', label: 'Fade up', category: 'fade', pattern: 'fade', style: { fadeFrom: 'bottom', fadeRatio: 2.4 } },
  { id: 'fade-right', label: 'Fade to the right', category: 'fade', pattern: 'fade', style: { fadeFrom: 'left', fadeRatio: 2.4 } },
  { id: 'rings-out', label: 'Rings from the middle', category: 'fade', pattern: 'radial', style: { radialFrom: 'center', fadeRatio: 2.4 } },
  { id: 'vignette', label: 'Vignette', category: 'fade', pattern: 'radial', style: { radialFrom: 'edge', fadeRatio: 2.4 } },
];

/** The stone size an accent is made in: the next one up (or one down, for the largest). */
const ACCENT_SIZE: Readonly<Record<StoneSizeId, StoneSizeId>> = { SS6: 'SS10', SS8: 'SS12', SS10: 'SS16', SS12: 'SS20', SS16: 'SS20', SS20: 'SS12' };
export const accentSizeFor = (stoneSize: StoneSizeId): StoneSizeId => ACCENT_SIZE[stoneSize];

export interface ResolvedPatternPreset {
  pattern: AllOverPattern;
  style: AllOverStyle;
  /** The spacing to use as a custom spacing (mm): never less than two such stones can be apart. */
  customSpacingMm: number;
}

/** What the Grid tool needs for an entry, a stone size and a density. */
export function resolvePatternPreset(preset: PatternPreset, stoneSize: StoneSizeId, density: PatternDensity): ResolvedPatternPreset {
  const { hole, minCentre } = resolveAllOverSpacing(stoneSize, 'dense', undefined);
  // Rounded up to a hundredth of a millimetre, so the rounding itself can never take it under the minimum.
  const customSpacingMm = Math.ceil(Math.max(minCentre, PATTERN_DENSITY_FACTORS[density] * hole) * 100) / 100;
  const style: AllOverStyle = { ...preset.style };
  if (preset.gapFactor !== undefined) style.lineGapMm = Math.round(customSpacingMm * preset.gapFactor * 100) / 100;
  if (preset.motifSizeFactor !== undefined) {
    // Sized by the standard spacing of this stone, whatever the density, so a heart is the same size however many stones are on it.
    const unit = hole * PATTERN_DENSITY_FACTORS.standard;
    style.motifSizeMm = Math.round(unit * preset.motifSizeFactor * 100) / 100;
    style.motifGapMm = Math.round(unit * (preset.motifGapFactor ?? 1) * 100) / 100;
  }
  if (preset.accentShare !== undefined) {
    style.accentSize = accentSizeFor(stoneSize);
    style.accentShare = preset.accentShare;
  }
  return { pattern: preset.pattern, style, customSpacingMm };
}

/** Sheet sizes of the magnetic templates and mats people use. Millimetres. */
export const PATTERN_SHEETS: ReadonlyArray<{ id: string; label: string; widthMm: number; heightMm: number }> = [
  { id: 'letter', label: 'Letter 8.5 × 11 in', widthMm: 215.9, heightMm: 279.4 },
  { id: 'a4', label: 'A4', widthMm: 210, heightMm: 297 },
  { id: 'mat-12', label: '12 × 12 in mat', widthMm: 304.8, heightMm: 304.8 },
];
