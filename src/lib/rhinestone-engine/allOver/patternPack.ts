/**
 * A pattern pack: the same library pattern made for several stone sizes at once (SS6, SS8 and SS10), so one download holds a sheet for each.
 * Each size gets its own spacing and shape sizes from `resolvePatternPreset`, so the pattern looks the same in all of them.
 *
 * Pure and deterministic. Lengths in millimetres.
 */

import type { StoneSizeId } from '../types/index';
import { createAllOverTemplate, type AllOverStyle } from './allOverTemplate';
import { PATTERN_PRESETS, resolvePatternPreset, type PatternDensity } from './patternLibrary';
import type { RhinestoneTemplate } from '../types/index';

export const PATTERN_PACK_SIZES: readonly StoneSizeId[] = ['SS6', 'SS8', 'SS10'];

export interface PatternPackRequest {
  presetId: string;
  density: PatternDensity;
  widthMm: number;
  heightMm: number;
  seed: number;
  /** The style now in the Grid tool: what the entry does not decide itself (keep-clear strips, seamless) is carried over to every size. */
  baseStyle?: AllOverStyle;
  sizes?: readonly StoneSizeId[];
}

export interface PatternPackEntry {
  stoneSize: StoneSizeId;
  template: RhinestoneTemplate;
}

/** Keys the entry sets again for each stone size; the old size's values must not survive into the next. */
const SIZE_DEPENDENT_KEYS = ['accentSize', 'accentShare', 'motifSizeMm', 'motifGapMm', 'lineGapMm'] as const;

export function buildPatternPack(request: PatternPackRequest): PatternPackEntry[] {
  const preset = PATTERN_PRESETS.find((p) => p.id === request.presetId);
  if (!preset) throw new Error(`buildPatternPack: unknown pattern "${request.presetId}".`);
  const extras: AllOverStyle = { ...(request.baseStyle ?? {}) };
  for (const key of SIZE_DEPENDENT_KEYS) delete extras[key];
  return (request.sizes ?? PATTERN_PACK_SIZES).map((stoneSize) => {
    const resolved = resolvePatternPreset(preset, stoneSize, request.density);
    const template = createAllOverTemplate({
      id: `pack-${stoneSize.toLowerCase()}`,
      name: `${preset.label} ${stoneSize}`,
      widthMm: request.widthMm,
      heightMm: request.heightMm,
      stoneSize,
      pattern: resolved.pattern,
      densityPreset: 'custom',
      customSpacingMm: resolved.customSpacingMm,
      seed: request.seed,
      style: { ...extras, ...resolved.style },
    });
    return { stoneSize, template };
  });
}
