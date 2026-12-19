import type { ArtworkLayers } from './layers';
import type { Guide } from './uploadGuides';
import { traceRowGaps, type RowTrace } from './rowGap';
import { sampleField } from './regionField';
import type { Polyline, PolylinePoint } from '../path/polyline';
import type { Recipe } from '../project/autoProject';
import type { Stone } from '../types/index';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { createRhinestoneTemplate } from '../template/createTemplate';
import { minimumHoleGap } from '../quality/artworkQuality';
import { dist, sampler, unit } from './partMap';
import { snap } from './pathRows';
import { spec, type Spec } from './sizeQuality';

// Split at real corners and keep the apex as a shared end stone. Curved
// segments are sampled by arc length, including the seam of a closed ring.
function spans(line: Polyline) {
  const points = line.points.filter((p, i, a) => !i || dist(p, a[i - 1]!) > .0001);
  if (points.length < 2) return [];
  if (line.closed) points.push(points[0]!);
  const runs: PolylinePoint[][] = [];
  let start = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const a = unit(points[i - 1]!, points[i]!), b = unit(points[i]!, points[i + 1]!);
    if (a.x * b.x + a.y * b.y < .8) {
      runs.push(points.slice(start, i + 1));
      start = i;
    }
  }
  runs.push(points.slice(start));
  return runs;
}

function fitSpan(points: PolylinePoint[], size: Spec, factor: number) {
  const { at, length } = sampler(points);
  if (length < size.minCentreDistanceMm) return [snap(at(length / 2))];
  const closed = dist(points[0]!, points.at(-1)!) < .001;
  const ideal = length / (size.pitchMm * factor);
  let count = Math.max(1, Math.min(Math.round(ideal), Math.floor(length / (size.minCentreDistanceMm + .002))));
  // A long imported curve can fold tightly back on itself. Bound the total
  // sampling work rather than retrying tens of thousands of nearly equal rows.
  let attempts = 0;
  for (; count >= (closed ? 3 : 1); count -= attempts > 24 ? Math.ceil(count * .04) : 1) {
    attempts++;
    const row = Array.from({ length: count + 1 }, (_, i) => snap(at(length * i / count)));
    if (row.every((p, i) => !i || dist(p, row[i - 1]!) >= size.minCentreDistanceMm + .001))
      return closed ? row.slice(0, -1) : row;
  }
  return [snap(at(length / 2))];
}

// The gallery supplies the two authored roles. Uploads infer them from geometry.
export function motifPlan(artwork: ArtworkLayers, recipe: Recipe, inferred?: Guide[]) {
  const small = spec(recipe.pair[0], recipe.profile), large = spec(recipe.pair[1], recipe.profile);
  const gap = getMinimumEdgeSpacingMm(recipe.profile);
  const factor = recipe.design === 'elegant' ? 1.21 : recipe.design === 'coverage' ? .95 : 1;
  const colour = artwork.layers.find(l => l.role === 'stones')?.colour ?? '';
  const guides: Guide[] = inferred ?? (artwork.placedShapes ?? []).map((shape, i) => ({
    colour, lines: shape.polylines, detail: i > 0
  }));
  const sourceParts = new Map<string, NonNullable<Guide['sourcePart']>>();
  for (const g of guides) if (g.sourcePart) sourceParts.set(g.sourcePart.id,g.sourcePart);
  const parts=[...sourceParts.values()];
  const paths = guides.map(g => ({ ...g, runs: g.lines.flatMap(spans) }));
  if (inferred) {
    let length = 0;
    for (const { runs } of paths) for (const run of runs) {
      length += sampler(run).length;
      if (length > small.pitchMm * 60000) throw Error('Too many curves. Simplify the artwork.');
    }
  }
  function draw(main: Spec, detail: Spec) {
    if (!paths.length || !colour || recipe.width < main.pitchMm * 6) return;
    const stones: Stone[] = [];
    const intended: RowTrace[] = [];
    const grid = new Map<string, Stone[]>(), cell = large.holeDiameterMm + gap + .002;
    const near = (x: number, y: number) => grid.get(x + ',' + y);
    function place(p: PolylinePoint, size: Spec, layer: number, run: number) {
      const guide = paths[layer]!;
      if (guide.field && sampleField(guide.field, p.x, p.y) < 0) return;
      if (guide.branch && guide.field && sampleField(guide.field,p.x,p.y)<size.holeDiameterMm/2) return;
      if (guide.sourcePart?.holes.some(h=>dist(h,p)<h.radius+size.visible/2)) return;
      const colour = guide.colour;
      const col = Math.floor(p.x / cell), row = Math.floor(p.y / cell);
      for (let x = col - 1; x <= col + 1; x++)for (let y = row - 1; y <= row + 1; y++) {
        for (const s of near(x, y) ?? []) {
          if (dist(p, s.center) < (s.holeDiameterMm + size.holeDiameterMm) / 2 + gap + .001) return;
        }
      }
      const stone: Stone = {
        id: 'row-' + stones.length, center: p, stoneSize: size.id, holeDiameterMm: size.holeDiameterMm,
        metadata: { partId: guide.sourcePart?.holes.length ? guide.sourcePart.id : 'curve-' + layer + '-' + run, layerColour: colour, stoneColour: colour, placement: 'curve', compositionRole: guide.detail ? 'secondary' : 'main' }
      };
      const bucket = near(col, row) ?? [];
      bucket.push(stone);
      grid.set(col + ',' + row, bucket);
      stones.push(stone);
    }
    paths.forEach(({ runs, field, branch, detail: secondary }, layer) => {
      const size = secondary ? detail : main;
      runs.forEach((ps, run) => {
        const trace = {points:ps,pitch:size.pitchMm*factor,field,branch};
        intended.push(trace);
        if (!branch || branch.widthMm >= size.holeDiameterMm) {
          fitSpan(ps, size, factor).forEach(p => place(p, size, layer, run));
        }
      });
    });
    const centres=stones.map(s=>s.center);
    const {focus,branchLoss}=traceRowGaps(intended,centres);
    if (inferred) {
      const covered = new Set(stones.map(s => s.metadata?.layerColour));
      if (artwork.layers.some(l => l.role === 'stones' && l.areaMm2 > 0 && !covered.has(l.colour))) return;
    }
    if (stones.length < 6 || minimumHoleGap(stones) < gap) return;
    const n = stones.filter(s => s.stoneSize === small.id).length;
    if (main.id !== detail.id && (!n || n === stones.length)) return;
    const template = createRhinestoneTemplate({
      id: 'motif', name: recipe.name, stones, metadata: {
        generatedBy: 'motifPlan', pilotStatus: 'sizes', stoneSize: large.id, edgeStoneSize: small.id, materialProfileId: recipe.profile
      }
    });
    return { template, counts: { small: n, large: stones.length - n }, focus, branchLoss };
  }
  const required = draw(large, small);
  const alternatives = { small: draw(small, small), large: draw(large, large) };
  let auto = (recipe.design === 'elegant' ? alternatives.small : required) ??
    (inferred ? alternatives.large : undefined) ?? alternatives.small ?? alternatives.large;
  if (auto?.branchLoss && alternatives.small && !alternatives.small.branchLoss) auto=alternatives.small;
  const chosen=recipe.mode==='auto' ? auto : recipe.mode==='both' ? required : alternatives[recipe.mode];
  const warnings=[...artwork.warnings];
  const loss=chosen?.branchLoss;
  if (loss) warnings.push('Branch missing near '+loss.x.toFixed(1)+', '+loss.y.toFixed(1)+' mm ('+
    loss.widthMm.toFixed(1)+' mm wide). Increase the artwork width or use smaller stones.');
  return { auto, required, alternatives, parts, spaces: [], landmarks: [], ranking: [], proposals: {}, warnings };
}
