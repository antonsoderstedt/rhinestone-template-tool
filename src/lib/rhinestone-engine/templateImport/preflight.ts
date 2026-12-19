import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { getTemplatePhysicalSize } from '../sizing/templateSizing';
import type { RhinestoneTemplate, Stone } from '../types/index';
import { estimateStoneSizeId } from './templateImport';

export interface ImportConflict {
  first: Stone;
  second: Stone;
  gapMm: number;
}

/**
 * Compare actual drilled extents, including mixed radii. A pair that passes
 * cannot become a conflict when the centres move apart. This allows finding
 * the required uniform enlargement in the same pass as the preview.
 * Full production validation still runs independently after import.
 */
export function inspectImport(template: RhinestoneTemplate, minGapMm = getDefaultMaterialProfile().minimumEdgeSpacingMm) {
  const size = getTemplatePhysicalSize(template);
  let worst: ImportConflict | undefined;
  let overlaps = 0, tight = 0, scale = 1;
  const cells = new Map<string, Stone[]>();
  const step = template.stones.reduce((max, stone) => Math.max(max, stone.holeDiameterMm), 0) + minGapMm;
  for (const second of template.stones) {
    const { x, y } = second.center;
    const col = Math.floor(x / step), row = Math.floor(y / step);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const first of cells.get([col + dx, row + dy].join()) ?? []) {
        const distance = Math.hypot(first.center.x - x, first.center.y - y);
        const radii = (first.holeDiameterMm + second.holeDiameterMm) / 2;
        const gapMm = distance - radii;
        if (gapMm >= minGapMm) continue;
        if (gapMm < 0) overlaps++;
        else tight++;
        if (!worst || gapMm < worst.gapMm) worst = { first, second, gapMm };
        // Include allowance for the cutter SVG's 3-decimal coordinate and radius rounding.
        scale = Math.max(scale, (radii + minGapMm + 0.003) / distance);
      }
    }
    const key = [col, row].join();
    const cell = cells.get(key) ?? [];
    cell.push(second);
    cells.set(key, cell);
  }
  const suggestedScale = scale > 1 && Number.isFinite(scale) ? scale : null;
  return { ...size, overlaps, tight, worst, minGapMm, suggestedScale };
}

/** A comparison copy preserves the physical holes; only distances change. */
export function makeImportCopy(source: RhinestoneTemplate, scale: number): RhinestoneTemplate {
  if (!Number.isFinite(scale) || scale < 1) throw new Error('Invalid spacing scale.');
  const stones = source.stones.map(s => ({ ...s, center: { x: s.center.x * scale, y: s.center.y * scale } }));
  const copy = { ...source, stones };
  return { ...copy, ...getTemplatePhysicalSize(copy) };
}

/** Only an unresolved source-unit conversion may change both centres and radii. */
export function confirmSourceWidth(source: RhinestoneTemplate, widthMm: number): RhinestoneTemplate {
  const scale = widthMm / getTemplatePhysicalSize(source).widthMm;
  if (!(scale > 0) || !Number.isFinite(scale)) throw new Error('Invalid template width.');
  const stones = source.stones.map(s => {
    const holeDiameterMm = s.holeDiameterMm * scale;
    const estimated = estimateStoneSizeId(holeDiameterMm);
    return {
      ...s, center: { x: s.center.x * scale, y: s.center.y * scale },
      holeDiameterMm, stoneSize: estimated ?? s.stoneSize,
      metadata: { ...s.metadata, importedDiameterMm: holeDiameterMm, unidentifiedDiameter: !estimated },
    };
  });
  const result = { ...source, stones };
  return { ...result, ...getTemplatePhysicalSize(result) };
}
