import type { ArtworkLayers } from './layers';
import type { Recipe } from '../project/autoProject';
import { createRhinestoneTemplate } from '../template/createTemplate';
import type { Stone, StoneSizeId } from '../types/index';
import type { PolylinePoint } from '../path/polyline';
import type { Design } from './design';
import { spec } from './sizeQuality';
import { snap } from './pathRows';
import { minimumHoleGap } from '../quality/artworkQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';

export type HeartPattern = 'heart1' | 'heart3' | 'heartV';
type Input = { width: number; size: StoneSizeId; mode: HeartPattern; design?: Design; profile: string };

// A square on its point supplies the two lower legs and both diameters.
// The arc endpoints already belong to this lattice. A shared node at the
// notch and at the tip makes each contour continuous across the mirror.
const d = Math.SQRT1_2;
function crown(n: number, step: number, minimum: number) {
  const arcs = [];
  let error = 0;
  for (let k = 0; k < Math.floor(n / 2); k++) {
    const radius = n / 2 - k;
    let count = Math.round(Math.PI * radius);
    const chord = () => 2 * radius * Math.sin(Math.PI / (2 * count));
    while (count > 2 && chord() * step < minimum) count--;
    error += count * (chord() - 1) ** 2;
    arcs.push({ radius, count });
  }
  return { arcs, error };
}

// Work in units of one step until we know the actual sampled extremities.
// Fit the hole envelope to the requested width, then round in mm only once.
function candidate(n: number, span: number, target: number, minimum: number) {
  const nominal = span / ((1 + d) * n);
  const { arcs, error } = crown(n, nominal, minimum);
  const { radius, count } = arcs[0]!;
  const miss = Math.PI * (Math.round(count / 4) / count - .25);
  const step = span / (2 * radius * (d + Math.cos(miss)));
  if (step < minimum) return;
  const score = ((step - target) / target) ** 2 + error / (n * n);
  return { n, step, arcs, score };
}

export function heartRows({ width, size, mode, design, profile }: Input) {
  if (!Number.isFinite(width) || width <= 0 || width > 1000) return;
  const stock = spec(size, profile);
  const hole = stock.holeDiameterMm, minimum = stock.minCentreDistanceMm + .003;
  const span = width - hole;
  const target = design === 'coverage' ? minimum : stock.pitchMm * (design === 'elegant' ? 1.35 : 1.25);
  const ideal = Math.round(span / ((1 + d) * target));
  // Keep the rim identical across the three versions wherever three
  // rows physically fit. Smaller designs can still use one row or full fill.
  const floor = span >= 6 * (1 + d) * minimum ? 6 : 2;
  const options = [];
  for (let n = Math.max(floor, ideal - 3); n <= ideal + 3; n++) {
    const option = candidate(n, span, target, minimum);
    if (option && option.step <= 1.5 * target) options.push(option);
  }
  options.sort((a, b) => a.score - b.score || b.n - a.n);
  for (const { n, step, arcs } of options) {
    if (mode === 'heart3' && n < 6) continue;
    const rows = mode === 'heart1' ? 1 : mode === 'heart3' ? 3 : n + 1;
    const half: PolylinePoint[] = [];
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= i; j++) {
        if (j < rows || n - j < rows) half.push({ x: (i - j) * d, y: -(i + j) * d });
      }
    }
    for (const { radius, count } of arcs.slice(0, rows)) {
      for (let i = 1; i < count; i++) {
        const angle = Math.PI * (i / count - .75);
        half.push({ x: n * d / 2 + radius * Math.cos(angle), y: -1.5 * n * d + radius * Math.sin(angle) });
      }
    }
    const top = half.reduce((v, p) => Math.min(v, p.y), 0);
    const points: PolylinePoint[] = [];
    const axis = Math.round((10 + width / 2) * 1000);
    for (const p of half) {
      const offset = Math.round(p.x * step * 1000);
      const y = 10 + hole / 2 + (p.y - top) * step;
      points.push(snap({ x: (axis + offset) / 1000, y }));
      if (offset) points.push(snap({ x: (axis - offset) / 1000, y }));
    }
    const gap = minimumHoleGap(points.map(center => ({ center, holeDiameterMm: hole })));
    if (gap >= getMinimumEdgeSpacingMm(profile)) return { points, step, gap, n };
  }
}

export function isHeartPattern(value: unknown): value is HeartPattern {
  return value === 'heart1' || value === 'heart3' || value === 'heartV';
}

export function heartPlan(artwork: ArtworkLayers, recipe: Recipe, mode: HeartPattern) {
  const colour = artwork.layers.find(layer => layer.role === 'stones')?.colour;
  function draw(size: StoneSizeId) {
    if (!colour) return;
    const layout = heartRows({ width: recipe.width, size, mode, design: recipe.design, profile: recipe.profile });
    if (!layout) return;
    const { holeDiameterMm } = spec(size, recipe.profile);
    const stones: Stone[] = layout.points.map((center, i) => ({
      id: 'heart-' + i, center, stoneSize: size, holeDiameterMm,
      metadata: { partId: 'heart', layerColour: colour, stoneColour: colour, placement: mode }
    }));
    const template = createRhinestoneTemplate({
      id: 'heart', name: recipe.name, stones,
      metadata: { generatedBy: 'heartRows', pilotStatus: 'sizes', stoneSize: size, materialProfileId: recipe.profile, autoRows: mode }
    });
    const small = size === recipe.pair[0] ? stones.length : 0;
    return { template, counts: { small, large: stones.length - small }, focus: stones[0]!.center };
  }
  const alternatives = { small: draw(recipe.pair[0]), large: draw(recipe.pair[1]) };
  return { auto: alternatives.large ?? alternatives.small, required: undefined, alternatives,
    parts: [], spaces: [], landmarks: [], ranking: [], proposals: {}, warnings: artwork.warnings };
}
