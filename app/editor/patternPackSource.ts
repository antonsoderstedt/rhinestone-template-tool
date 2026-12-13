import { PATTERN_PRESETS, resolvePatternPreset, type PatternDensity } from '@/src/lib/rhinestone-engine/index';
import type { GridToolState } from './editorState/types';

export interface PatternPackSource {
  presetId: string;
  label: string;
  density: PatternDensity;
  widthMm: number;
  heightMm: number;
  seed: number;
}

/**
 * The library pattern the Grid tool is showing, if it still is exactly that: the same entry, spacing and pattern as the library gave for the
 * current stone size, on a plain rectangle. Anything else (a changed spacing, another pattern, a garment shape) is no longer "that entry",
 * so no pack is offered for it.
 */
export function patternPackSourceOf(grid: GridToolState): PatternPackSource | null {
  const chosen = grid.areaPreset;
  if (!chosen || grid.mode !== 'area' || (grid.areaShape ?? 'rectangle') !== 'rectangle') return null;
  if (typeof grid.areaWidthMm !== 'number' || typeof grid.areaHeightMm !== 'number') return null;
  const preset = PATTERN_PRESETS.find((p) => p.id === chosen.id);
  if (!preset) return null;
  const resolved = resolvePatternPreset(preset, grid.stoneSize, chosen.density);
  if (resolved.pattern !== grid.areaPattern || grid.customSpacingMm !== resolved.customSpacingMm) return null;
  return { presetId: preset.id, label: preset.label, density: chosen.density, widthMm: grid.areaWidthMm, heightMm: grid.areaHeightMm, seed: grid.areaSeed };
}
