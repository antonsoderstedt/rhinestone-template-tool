import { describe, expect, it } from 'vitest';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { analyseShape } from '@/src/lib/rhinestone-engine/artwork/shapeAnalysis';

function mask(angle: number, test: (x: number, y: number) => boolean) {
  const cols = 360, cell = .25;
  const c = Math.cos(angle), s = Math.sin(angle);
  const data = Uint8Array.from({ length: cols * cols }, (_, k) => {
    const x = (k % cols + .5) * cell - 45, y = (Math.floor(k / cols) + .5) * cell - 45;
    return Number(test(x * c + y * s, -x * s + y * c));
  });
  return buildRegionField({ data, cols, rows: cols, cell, originX: 10, originY: 3 });
}

describe('Q geometry from an anonymous painted mask', () => {
  it.each([0, .47, 1.24])('finds the axes, corners and long edges of a rectangle at %s radians', angle => {
    const shape = analyseShape(mask(angle, (x, y) => Math.abs(x) < 32 && Math.abs(y) < 12), 3.2)!;
    expect(shape.axes).toHaveLength(2);
    expect(shape.axes.some(a => Math.abs(Math.sin(a.angle - angle)) < .02)).toBe(true);
    expect(shape.tips).toHaveLength(4);
    expect(shape.arcs).toHaveLength(0);
    expect(Math.abs(Math.sin(shape.direction - angle))).toBeLessThan(.045);
  });
  it('distinguishes sustained curvature from sharp vertices and rejects spurious symmetry', () => {
    const disk = analyseShape(mask(0, (x, y) => Math.hypot(x, y) <= 29), 3.2)!;
    expect(disk.round).toBe(true);
    expect(disk.arcs).toHaveLength(1);
    expect(disk.tips).toHaveLength(0);
    const notched = analyseShape(mask(.63, (x, y) => Math.abs(x) < 31 && Math.abs(y) < 17 && (x < 7 || y < 5)), 3.2)!;
    expect(notched.axes).toHaveLength(0);
    expect(notched.tips).toHaveLength(5);
    expect(notched.notches).toHaveLength(1);
  });
});

describe('Q row planning', () => {
  it('uses the detected geometry to place rings, mirrored rows and slanted rows', async () => {
    const { shapeRows } = await import('@/src/lib/rhinestone-engine/artwork/shapeRows');
    const { spec, assess, probes } = await import('@/src/lib/rhinestone-engine/artwork/sizeQuality');
    const { analyseParts } = await import('@/src/lib/rhinestone-engine/artwork/partMap');
    const small = spec('SS6'), pair = { small, large: spec('SS10'), gap: .508 };
    for (const [field, expected] of [
      [mask(0, (x, y) => Math.hypot(x, y) < 31), 'rings'],
      [mask(.47, (x, y) => Math.abs(x) < 32 && Math.abs(y) < 12), 'direction'],
      [mask(0, (x, y) => Math.abs(x) < 28 && y > -25 && y < 31 - Math.abs(x) * 1.7), 'contour']
    ] as const) {
      const part = analyseParts({ field, pitch: small.pitchMm, minimum: small.minCentreDistanceMm, hole: small.holeDiameterMm, shapes: [] })[0]!;
      const analysis = analyseShape(part.field, small.pitchMm)!;
      const rows = shapeRows(part, small, analysis, 'balanced');
      const plan = rows.find(r => r.kind === expected)!;
      expect(plan.dots.length).toBeGreaterThan(50);
      expect(assess(part, pair, probes(part, small.pitchMm), plan.dots).reason).toBeUndefined();
      if (expected !== 'direction') expect(plan.dots.every(p =>
        plan.dots.some(q => Math.abs(q.x + p.x - 110) < .02 && Math.abs(q.y - p.y) < .02))).toBe(true);
    }
  });
});

it('applies Q after area planning, including two sizes, and preserves holes', async () => {
  const { planSizes } = await import('@/src/lib/rhinestone-engine/artwork/sizePilot');
  const { sizeLayers } = await import('@/app/editor/sizeComparison');
  for (const opening of [false, true]) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M0 0H100V100H0Z' +
      (opening ? 'M30 30H70V70H30Z' : '') + '"/></svg>';
    const artwork = await sizeLayers({ type: 'svg', svg, widthMm: 76 }, true);
    const job = { artwork, small: 'SS6', large: 'SS10', design: 'balanced', guided: true, compose: true,
      balanceRows: true, structure: true, character: true, scene: true, portfolio: true, rowPlan: true } as const;
    const plan = planSizes({ ...job, shapeAware: true });
    const large = plan.alternatives.large!.template;
    expect(new Set(plan.required!.template.stones.map(s => s.stoneSize)).size).toBe(2);
    if (opening) expect(large.stones).toEqual(planSizes({ ...job, adaptive: true }).alternatives.large!.template.stones);
    else expect(large.stones[0]?.metadata?.layout).toBe('shape-direction');
  }
}, 30000);

it('uses the same Q plan for an uploaded SVG, comparison and project reload', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { compute } = await import('@/app/editor/auto/compute');
  const { buildProjectFileFromEditorState } = await import('@/app/editor/projectPersistence');
  const { parseRhinestoneProject } = await import('@/src/lib/rhinestone-engine/project/projectFormat');
  const source = '<svg xmlns="http://www.w3.org/2000/svg"><rect x="7" y="33" width="86" height="34" transform="rotate(27 50 50)"/></svg>';
  const svgTool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: source, autoRows: 'shape',
    autoPolicy: 'SS10', targetWidthMm: 100, artworkPlacement: 'balanced' } as const;
  const { template } = await generateArtwork(svgTool);
  const result = await compute({ source, name: 'upload', width: 100, profile: 'magic-flock-cricut-maker',
    pair: ['SS6', 'SS10'], mode: 'large', autoRows: 'shape', settings: svgTool });
  expect(template.stones[0]?.metadata?.layout).toBe('shape-direction');
  expect(template.stones).toEqual(result.choices.large!.stones);
  const file = buildProjectFileFromEditorState({ ...DEFAULT_EDITOR_STATE, activeTool: 'svg', svgTool });
  expect(parseRhinestoneProject(JSON.stringify(file)).generatorState).toMatchObject({ autoRows: 'shape' });
}, 30000);

it('recognises a circular raster without an SVG path and respects recolouring', async () => {
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const rgba = new Uint8ClampedArray(256 * 256 * 4);
  for (let i = 0; i < 256 * 256; i++) {
    if (Math.hypot(i % 256 - 127.5, Math.floor(i / 256) - 127.5) <= 116) rgba[4 * i + 3] = 255;
  }
  const { template } = await generateArtwork({ ...DEFAULT_EDITOR_STATE.svgTool,
    assetKind: 'image', uploadedImageDataUrl: 'data:image/png;base64,abc', autoRows: 'shape',
    layerStoneColours: { '#000000': '#336699' }, autoPolicy: 'SS10', targetWidthMm: 100,
    artworkPlacement: 'balanced' }, { widthPx: 256, heightPx: 256, rgba });
  expect(template.stones[0]?.metadata?.layout).toBe('shape-rings');
  expect(template.stones.every(s => s.stoneSize === 'SS10' && s.metadata?.stoneColour === '#336699')).toBe(true);
}, 30000);

it('protects all five star tips and keeps pairs across the detected axis', async () => {
  const { GALLERY_SHAPES } = await import('@/app/lib/shapeGallery');
  const { generateArtwork } = await import('@/app/editor/auto/defaultArtwork');
  const { DEFAULT_EDITOR_STATE } = await import('@/app/editor/EditorState');
  const { minimumHoleGap } = await import('@/src/lib/rhinestone-engine/quality/artworkQuality');
  const svg = GALLERY_SHAPES.find(s => s.id === 'star')!.svg.replace('#8b5cf6', '#123890');
  const tool = { ...DEFAULT_EDITOR_STATE.svgTool, assetKind: 'svg', uploadedSvgText: svg,
    autoPolicy: 'SS10', targetWidthMm: 100, artworkPlacement: 'balanced', autoRows: 'shape' } as const;
  const { template: { stones } } = await generateArtwork(tool);
  expect(stones[0]?.metadata?.layout).toBe('shape-mirror');
  expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(.508);
  const x = stones.reduce((sum, s) => sum + s.center.x, 0) / stones.length;
  for (const { center: p } of stones) expect(stones.some(({ center: q }) =>
    Math.hypot(p.x + q.x - 2 * x, p.y - q.y) < .003)).toBe(true);
}, 30000);

it('recovers a transparent silhouette touching the frame when the border classifier removes all ink', async () => {
  const { sizeLayers } = await import('@/app/editor/sizeComparison');
  const rgba = new Uint8ClampedArray(128 * 128 * 4);
  for (let i = 0; i < 128 * 128; i++) {
    if (Math.hypot(i % 128 - 63.5, Math.floor(i / 128) - 63.5) <= 64) rgba[4 * i + 3] = 255;
  }
  const input = { type: 'raster', image: { rgba, widthPx: 128, heightPx: 128 }, widthMm: 76 } as const;
  expect((await sizeLayers(input, true)).layers).toHaveLength(0);
  expect((await sizeLayers(input, true, true)).layers).toHaveLength(1);
  rgba.fill(255);
  expect((await sizeLayers(input, true, true)).layers).toHaveLength(0);
});

it('fills the centre of the uploaded heart while retaining its notch and tip', async () => {
  const { readFileSync } = await import('node:fs');
  const { sizeLayers } = await import('@/app/editor/sizeComparison');
  const { spec, assess, probes } = await import('@/src/lib/rhinestone-engine/artwork/sizeQuality');
  const { analyseParts } = await import('@/src/lib/rhinestone-engine/artwork/partMap');
  const { shapeRows } = await import('@/src/lib/rhinestone-engine/artwork/shapeRows');
  const svg = readFileSync('tests/fixtures/artwork/synthetic/heart.svg', 'utf8');
  const artwork = await sizeLayers({ type: 'svg', svg, widthMm: 100 }, true);
  const small = spec('SS6'), large = spec('SS10');
  const part = analyseParts({ field: buildRegionField(artwork.layers[0]!.mask), shapes: [],
    pitch: small.pitchMm, minimum: small.minCentreDistanceMm, hole: small.holeDiameterMm })[0]!;
  const shape = analyseShape(part.field, small.pitchMm)!;
  expect(shape.tips).toHaveLength(1);
  expect(shape.notches).toHaveLength(1);
  expect(shape.arcs).toHaveLength(2);
  const { dots } = shapeRows(part, large, shape, 'balanced').find(r => r.kind === 'contour')!;
  const grade = assess(part, { small, large, gap: .508 }, probes(part, small.pitchMm), dots);
  expect(grade.reason).toBeUndefined();
  expect(grade.worst).toBeLessThan(1.09);
  expect(grade.coverage).toBeGreaterThan(.999);
});
