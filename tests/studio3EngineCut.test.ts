import { describe, expect, it } from 'vitest';
import { brush } from '../src/lib/rhinestone-engine/studio3';
import { createStudioPlanner } from '../studio2/planner';
import { exportSheets } from '../studio2/studio3Cut';

const planner = createStudioPlanner();
function point(x: number, color = '#Ff22CC', ss = 'SS6') {
  return { id: 'stone-' + x, color, x, y: -5.5, ss, d: planner.preset[ss].holeDiameterMm };
}

describe('Studio 3 trial cut sheets', () => {
  it('separates stock and sheets without changing source mm or promoting unmeasured holes', () => {
    const dots = [
      point(-20),
      point(24, '#ff22cc'),
      point(30, '#123456'),
      point(45, '#123456', 'SS10'),
      point(420),
    ];
    const snapshot = structuredClone(dots);
    const result = exportSheets(dots);
    expect(result.errors).toEqual([]);
    expect(result.approved).toBe(false);
    expect(result.files).toHaveLength(4);
    expect(new Set(result.files.map((f) => f.name)).size).toBe(4);
    const x: number[] = [];
    for (const { name, svg } of result.files) {
      expect(name).toMatch(/^PROV-.*\.svg$/);
      expect(svg).toContain('uncalibrated-override');
      expect(svg).toMatch(/width="[\d.]+mm"/);
      expect(svg).toMatch(/height="[\d.]+mm"/);
      expect(svg).not.toMatch(/<(path|image|rect|use)\b/);
      expect(new Set(svg.match(/data-stone-size="[^"]+"/g)).size).toEqual(1);
      expect(new Set(svg.match(/data-stone-colour="[^"]+"/g)).size).toEqual(1);
      for (const match of svg.matchAll(/ cx="([^"]+)"/g)) x.push(+match[1]);
    }
    expect(x.sort((a, b) => a - b)).toEqual(dots.map((p) => p.x));
    expect(exportSheets(dots)).toEqual(result);
    expect(dots).toEqual(snapshot);
  });
  it('round-trips mixed brush radii and a custom trial hole', () => {
    const dots = brush(
      [
        { x: 0, y: 0 },
        { x: 25, y: 23 },
        { x: 100, y: 0 },
      ],
      { ...point(0), d: 2.6, gap: planner.gap, style: 'mixed' },
    ).map((dot, i) => ({ ...dot, color: '#ffffff', id: String(i) }));
    const result = exportSheets(dots);
    expect(result.errors).toEqual([]);
    expect(result.files).toHaveLength(2);
    expect(result.files.map((f) => f.svg).join('')).toContain(' r="1.3"');
    expect(result.approved).toBe(false);
  });
  it('returns no partial files for collisions across colours, bad IDs, profile errors or invalid geometry', () => {
    for (const dots of [
      [],
      [point(0), point(2, '#123456', 'SS10')],
      [point(0), { ...point(8), id: point(0).id }],
      [point(0), { ...point(10), ss: 'constructor' }],
      [point(0), point(12, 'red')],
      [point(0), { ...point(12), d: 1 }],
      [point(0), point(NaN)],
    ]) {
      const result = exportSheets(dots);
      expect(result.approved).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.files).toEqual([]);
    }
  });
});
