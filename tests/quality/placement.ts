import { getStoneSizeProfile } from '@/src/lib/rhinestone-engine/profiles/stoneSizes';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { generateSvgArtwork, setupUpdates } from '@/app/editor/artworkCore';
import { DEFAULT_SVG_TOOL_STATE } from '@/app/editor/editorState/defaults';
import { generateAndResolveTemplate } from '@/app/editor/generateAndResolveTemplate';
import { importSvgArtwork, checkExportReadiness, getRecommendedCenterDistance, type StoneSizeId, type Stone } from '@/src/lib/rhinestone-engine/index';
import { buildArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { ovalCurve } from '@/src/lib/rhinestone-engine/artwork/closedRows';
import { measureRow, openingClear, contourCoverage } from '@/src/lib/rhinestone-engine/quality/rowQuality';
import { minimumHoleGap, measureMaskQuality } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import cases from './placement.json';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const placementCases = cases;

/** The baseline hashes are from 428b9eb, before either adapter or pilot was added. */
export async function comparePlacement(job: typeof cases[number], mode: true | 'complex' = true) {
  const svg = readFileSync(job.file, 'utf8');
  if (sha(svg) !== job.sha256) throw new Error('Changed input ' + job.id);
  const main = job.main as StoneSizeId;
  const edge = (job.edge ?? null) as StoneSizeId | null;
  const state = {
    ...DEFAULT_SVG_TOOL_STATE, uploadedSvgText: svg, targetWidthMm: job.widthMm, targetHeightMm: '' as const,
    densityPreset: 'standard' as const, stoneSize: main, ...setupUpdates(edge ? 'two-sizes' : 'solid', main, edge)
  };
  const built = buildArtworkLayers(importSvgArtwork(svg).shapes, { widthMm: job.widthMm, robustScan: mode === 'complex' && !edge });
  const fields = built.layers.map(l => buildRegionField(l.mask));
  const pitch = getRecommendedCenterDistance(main);

  function rowMetrics(stones: readonly Stone[]) {
    const groups = new Map<string, Stone[]>();
    for (const s of stones) {
      if (s.metadata?.partId && mode === 'complex' && !job.band && job.id !== 'T04') continue;
      const row = s.metadata?.rowId;
      if (typeof row !== 'string') continue;
      if (!groups.has(row)) groups.set(row, []);
      groups.get(row)!.push(s);
    }
    return [...groups].map(([rowId, row]) => {
      row.sort((a, b) => Number(a.metadata!.ordinal) - Number(b.metadata!.ordinal));
      const meta = row[0]!.metadata!;
      const shape = built.placedShapes!.find(s => s.sourceId === meta.partId)!;
      const oval = shape.oval!;
      const curve = ovalCurve(oval, Number(meta.offsetMm));
      const n = Math.ceil(10 * curve.length / pitch);
      const samples = Array.from({ length: n }, (_, i) => curve.point(i / n));
      const metrics = measureRow(row.map(s => s.center), samples, pitch);
      const core = Math.min(Math.hypot(oval.u.x, oval.u.y), Math.hypot(oval.v.x, oval.v.y)) - shape.strokeWidthMm / 2;
      const clear = openingClear(oval.center, core, stones);
      if (!clear || metrics.cv > (curve.circle ? 0.01 : 0.08) || metrics.coverage < 0.98 || metrics.maxRatio > 1.25) throw new Error('Row check ' + rowId);
      return { rowId, partId: meta.partId, offsetMm: meta.offsetMm, phase: meta.phase, count: row.length, clear, ...metrics, ids: row.map(s => s.id) };
    }).sort((a, b) => a.rowId.localeCompare(b.rowId));
  }

  async function run(pilot: boolean) {
    const gen = generateSvgArtwork(state, undefined, { pilot: pilot ? mode : false });
    const result = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => gen.template });
    const template = result.template!;
    const { stones, metadata } = template;
    const points = stones.map(s => [s.center.x, s.center.y, s.holeDiameterMm, s.stoneSize, s.metadata?.rowId ?? null]);
    const baselineMatch = sha(JSON.stringify(points.map(p => p.slice(0, 4)))) === job.baseline;
    if (!baselineMatch && !(pilot && (metadata?.pilotStatus === 'closed-rows' || metadata?.pilotStatus === 'complex'))) throw new Error('Solid changed ' + job.id);
    const layers = fields.map((field, i) => {
      const local = stones.filter(s => s.metadata?.layerIndex === i);
      const pitchMm = edge && local.every(s => s.stoneSize === edge) ? getRecommendedCenterDistance(edge) : pitch;
      return { colour: built.layers[i]!.colour, count: local.length, contours: contourCoverage(field, local, pitchMm), ...measureMaskQuality({ field, stones: local, pitchMm }) };
    });
    // T01 and T04 have one unambiguous row per part, even in the old layout.
    // Avoid inventing row membership for the legacy multi-row fills.
    const singleRows = ['T01', 'T04'].includes(job.id) ? built.placedShapes!.map(shape => {
      const oval = shape.oval!;
      const curve = ovalCurve(oval, 0);
      const n = Math.ceil(10 * curve.length / pitch);
      const { x, y } = oval.center;
      const points = stones.map(s => s.center).filter(p => job.id === 'T04' || Math.abs(p.x - x) < 30)
        .sort((a, b) => Math.atan2(a.y - y, a.x - x) - Math.atan2(b.y - y, b.x - x));
      return measureRow(points, Array.from({ length: n }, (_, i) => curve.point(i / n)), pitch);
    }) : [];
    const beforeRows = rowMetrics(gen.template.stones), rows = rowMetrics(stones);
    if (JSON.stringify(beforeRows) !== JSON.stringify(rows)) throw new Error('Row changed ' + job.id);
    return {
      ...(mode === 'complex' && pilot ? { parts: gen.analysis?.parts ?? [], source: gen.info.source, diameters: Object.fromEntries(stones.map(s => [s.stoneSize, getStoneSizeProfile(s.stoneSize).stoneDiameterMm])), partIds: stones.map(s => s.metadata?.partId ?? null) } : {}),
      method: metadata?.pilotStatus ?? 'solid', profile: metadata?.materialProfileId, pitch: gen.template.metadata?.resolvedSpacingMm,
      singleRows, baselineMatch, count: stones.length, points, rows, beforeRows, layers, minGapMm: minimumHoleGap(stones),
      beforeGapMm: minimumHoleGap(gen.template.stones), adjustment: result.spacingAdjustment, sizes: result.sizes,
      warnings: gen.info.warnings, issues: [...new Set(checkExportReadiness(template).issues.map(i => i.code))]
    };
  }
  return { job, solid: await run(false), pilot: await run(true) };
}
