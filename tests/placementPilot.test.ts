import { comparePlacement, placementCases, runCase, importFixture } from './quality/harness';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { createArtworkTemplate } from '@/src/lib/rhinestone-engine/artwork/artworkTemplate';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { measureRow, openingClear } from '@/src/lib/rhinestone-engine/quality/rowQuality';
import { importRhinestoneTemplate } from '@/src/lib/rhinestone-engine/templateImport/templateImport';
import { generateAndResolveTemplate } from '@/app/editor/generateAndResolveTemplate';

const fixture = (id: string) => readFileSync('tests/fixtures/placement/' + id + '.svg', 'utf8');
function generate(svg: string, widthMm: number, pilot = true) {
  return createArtworkTemplate({
    id: 'test', name: 'test', shapes: importSvgArtwork(svg).shapes, widthMm,
    stoneSize: 'SS10', look: 'solid', densityPreset: 'standard', pilot,
  }).template;
}

describe('closed row pilot', () => {
  it.each([
    ['T01', 107.6, [33, 33], 49],
    ['T02', 111.5, [36, 30, 36, 30], 120],
    ['T03', 116, [39, 33, 27, 39, 33, 27], 180],
    ['T04', 84, [47], 47],
  ] as const)('checks %s through editor spacing', async (id, width, counts, legacy) => {
    const svg = fixture(id);
    expect(generate(svg, width, false).stones).toHaveLength(legacy);
    const raw = generate(svg, width);
    const result = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => raw });
    expect(result.spacingAdjustment?.adjustedStoneCount).toBe(0);
    const stones = result.template!.stones;
    expect(minimumHoleGap(stones)).toBeGreaterThanOrEqual(0.508);
    const rows = [...new Set(stones.map(s => String(s.metadata?.rowId)))].sort().map(key =>
      stones.filter(s => s.metadata?.rowId === key).sort((a, b) => Number(a.metadata?.ordinal) - Number(b.metadata?.ordinal)));
    expect(rows.map(r => r.length)).toEqual(counts);
    for (const [i, row] of rows.entries()) {
      const centres = row.map(s => s.center);
      const q = measureRow(centres, centres, 4.188);
      expect(q.cv).toBeLessThan(0.01);
      expect(q.maxRatio).toBeLessThan(1.25);
      if (i < rows.length / 2 && rows.length > 1) {
        const copy = rows[i + rows.length / 2]!;
        centres.forEach(({ x, y }, j) => {
          expect(copy[j]!.center.x - x).toBeCloseTo(60, 2);
          expect(copy[j]!.center.y).toBe(y);
        });
      }
    }
    if (id === 'T04') {
      for (const { center: { x, y } } of stones) expect(((x - 52) / 40) ** 2 + ((y - 33) / 21) ** 2).toBeCloseTo(1, 3);
    }
  });
  it('keeps stable row IDs on a translated and rotated circle when another part is added', () => {
    const part = '<g transform="translate(30 30) rotate(25)"><circle id="first" r="22" stroke-width="4" stroke="red" fill="none"/></g>';
    const other = '<circle cx="90" cy="30" r="22" stroke-width="4" stroke="red" fill="none"/>';
    const single = generate('<svg>' + part + '</svg>', 48);
    const pair = generate('<svg>' + other + part + '</svg>', 108);
    expect(single.stones[0]?.metadata?.partId).toBe('first');
    expect(pair.stones.filter(s => s.metadata?.partId === 'first').map(s => s.id)).toEqual(single.stones.map(s => s.id));
  });
  it('preserves both sizes on a wide solid block and measures its fill', async () => {
    const svg = '<svg><rect width="100" height="60" fill="black"/></svg>';
    const input = { name: 'block.svg', svg, local: false };
    const row = runCase(input, importFixture(input), 100, 'SS10', 'art-mixed');
    expect(row.status).toBe('ok');
    expect(row.areaCoverage).toBeGreaterThan(0.94);
    const raw = createArtworkTemplate({
      id: 'block', name: 'block', shapes: importSvgArtwork(svg).shapes,
      widthMm: 100, stoneSize: 'SS10', edgeStoneSize: 'SS6', look: 'solid'
    }).template;
    const final = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => raw, requireBothSizes: true });
    expect(final.sizes?.complete).toBe(true);
    expect(minimumHoleGap(final.template!.stones)).toBeGreaterThanOrEqual(0.508 - 1e-8);
  });
  it('refuses to move a locked row or silently accept a mandatory mix', async () => {
    const raw = generate(fixture('T01'), 107.6);
    await expect(generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => raw, minGapMm: 1.5 })).rejects.toThrow(/locked/);
    const mixed = { ...raw, metadata: { stoneSize: 'SS10', edgeStoneSize: 'SS6' } };
    await expect(generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => mixed, requireBothSizes: true })).rejects.toThrow(/Both/);
  });
  it('keeps an open path open and rejects obscured or interacting rings', () => {
    const open = '<svg><path id="arc" fill="none" stroke="red" d="M1 1L4 2L5 5"/></svg>';
    const path = importSvgArtwork(open).shapes[0]!;
    expect(path.sourceId).toBe('arc');
    expect(path.polylines[0]!.closed).toBeFalsy();
    const svg = fixture('T01').replace('cx="90"', 'cx="55"');
    expect(generate(svg, 72.6).stones).toEqual(generate(svg, 72.6, false).stones);
  });
  it('detects a missing seam, blocked opening and a larger, more distant neighbour', () => {
    const line = Array.from({ length: 24 }, (_, i) => ({ x: 16 * Math.cos(i * Math.PI / 12), y: 16 * Math.sin(i * Math.PI / 12) }));
    const q = measureRow(line.slice(1), line, 4.188);
    expect(q.maxRatio).toBeGreaterThan(1.9);
    expect(q.coverage).toBeLessThan(0.98);
    const stones = [[0, 2], [4, 2], [-5, 6]].map(([x, d]) => ({ center: { x: x!, y: 0 }, holeDiameterMm: d! }));
    expect(minimumHoleGap(stones)).toBe(1);
    expect(openingClear({ x: 1.5, y: 0 }, 1, stones)).toBe(false);
  });
});

describe('vendor SVG', () => {
  const read = (body: string) => importRhinestoneTemplate({ svgText: '<svg viewBox="0 0 100 100">' + body + '</svg>' });
  it('resolves local classes, group inheritance, inline style and compound subpaths', () => {
    const result = read('<style><![CDATA[.a{fill:red}.b{fill:blue}]]></style><g class="a"><circle r="1"/><circle cx="4" r="1" class="b" fill="green"/><path style="fill:lime" class="b" d="M8 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0zm5 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0z"/></g>');
    expect(result.stones.map(s => s.fill)).toEqual(['red', 'blue', 'lime', 'lime']);
    expect(result.stones[3]!.center.x).toBeCloseTo(14);
  });
  it('accepts a round polygon, excludes squares and ovals', () => {
    const pts = Array.from({ length: 20 }, (_, i) => [Math.cos(i * Math.PI / 10), Math.sin(i * Math.PI / 10)].join(',')).join(' ');
    expect(read('<polygon points="' + pts + '"/><path d="M10 0h4v4h-4z"/><ellipse cx="22" rx="4" ry="3"/>').stones).toHaveLength(1);
  });
  it('honours transformed radii and flags near neighbours outside deduplication tolerance', () => {
    const r = read('<ellipse transform="scale(2 1)" rx="1" ry="2"/><circle transform="scale(2 1)" r="2"/><circle cx="0.15" r="2"/><g display="none"><circle cx="8" r="2"/></g>');
    expect(r.stones.map(s => s.diameterMm)).toEqual([4, 4]);
    expect(r.duplicates[0]?.kind).toBe('review');
    expect(() => read('<g><circle r="2"/>')).toThrow();
  });
  it('distinguishes duplicates, near misses and conflicts without losing colours', () => {
    const r = read('<g id="a"><circle r="1"/><circle r="1"/><circle r="1" cx="0.005"/></g><circle fill="red" r="1"/>');
    expect(r.duplicates.map(d => d.kind)).toEqual(['exact', 'near', 'conflict']);
    expect(r.stones).toHaveLength(2);
    expect(() => read('<style>@import "https://example.org"</style><circle r="2"/>')).toThrow();
  });
});


describe('editor and reference jobs', () => {
  for (const job of placementCases) {
    it('replays ' + job.id, async () => {
      const { pilot, solid } = await comparePlacement(job);
      expect(solid.baselineMatch).toBe(true);
      if (['T01', 'T02', 'T03', 'T04'].includes(job.id)) {
        expect(pilot.rows.length).toBeGreaterThan(0);
        expect(pilot.rows).toEqual(pilot.beforeRows);
        expect(pilot.minGapMm).toBeGreaterThanOrEqual(0.508);
        expect(pilot.layers[0]!.areaCoverage).toBeGreaterThanOrEqual(0.98);
        expect(pilot.issues).toEqual(solid.issues);
      } else expect(pilot.points).toEqual(solid.points);
      if (job.edge) {
        expect(pilot.sizes?.reason).toBe(job.id === 'T07-mix' ? 'absent-after-layout' : 'uneven-fill');
        expect(pilot.sizes?.final).toEqual({ main: 0, edge: job.id === 'T07-mix' ? 996 : 460 });
        expect(pilot.layers[0]!.areaCoverage).toBeGreaterThan(0.94);
        expect(pilot.warnings.length).toBeGreaterThan(0);
      }
    }, 30000);
  }
  it('matches exhaustive edge gaps for varied diameters, order and sparse placements', () => {
    for (let n = 2; n < 75; n += 3) {
      const stones = Array.from({ length: n }, (_, i) => ({ center: { x: Math.sin(i * 17) * n, y: Math.cos(i * 13) * n }, holeDiameterMm: 1 + i % 7 }));
      let gap = Infinity;
      for (const [i, a] of stones.entries()) for (const b of stones.slice(i + 1)) {
        gap = Math.min(gap, Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) - (a.holeDiameterMm + b.holeDiameterMm) / 2);
      }
      expect(minimumHoleGap(stones)).toBeCloseTo(gap, 10);
    }
  });
});
