import { describe, expect, it } from 'vitest';
import {
  checkExportReadiness,
  createRepeatableSheet,
  createSheetCuttingSvg,
  createSheetCuttingTemplate,
  getZoneShape,
  layoutSheetsOnZone,
  mirrorLayout,
  mirrorSheet,
  sheetFileName,
} from '../src/lib/rhinestone-engine/index';

const sheet = (over: Partial<Parameters<typeof createRepeatableSheet>[0]> = {}) => createRepeatableSheet({ stoneSize: 'SS10', pattern: 'scatter', densityPreset: 'airy', widthMm: 100, heightMm: 80, ...over });

describe('the cutting file of a sheet (ADR 0072, step 4)', () => {
  it('is an SVG in mm with one circle per hole, a cut line round the sheet, and nothing a Cricut would trip on', () => {
    const s = sheet();
    const svg = createSheetCuttingSvg(s);
    expect(svg).toMatch(/<svg[^>]*width="[\d.]+mm"[^>]*height="[\d.]+mm"/);
    expect((svg.match(/<circle/g) ?? []).length).toBe(s.stoneCount);
    expect(svg).toContain('id="cut-sheet-edge"');
    expect(svg).not.toMatch(/<image|<use|<svg[\s\S]*<svg|<canvas|opacity/);
  });

  it('cuts the sheet at its own size, in the page position the holes use, and keeps every hole inside the cut line', () => {
    const s = sheet();
    const t = createSheetCuttingTemplate(s);
    const edge = t.cutShapes![0]!;
    expect([edge.widthMm, edge.heightMm]).toEqual([100, 80]);
    for (const stone of t.stones) {
      expect(stone.center.x - stone.holeDiameterMm / 2).toBeGreaterThan(edge.x);
      expect(stone.center.x + stone.holeDiameterMm / 2).toBeLessThan(edge.x + edge.widthMm);
      expect(stone.center.y - stone.holeDiameterMm / 2).toBeGreaterThan(edge.y);
      expect(stone.center.y + stone.holeDiameterMm / 2).toBeLessThan(edge.y + edge.heightMm);
    }
    expect(s.template.cutShapes).toBeUndefined(); // the sheet itself is left as it was
  });

  it('can be cut: no stone collides, and it is deterministic', () => {
    const s = sheet({ widthMm: 120, heightMm: 120 });
    const issues = checkExportReadiness(createSheetCuttingTemplate(s), { requireCalibration: false }).issues.map((i) => i.code);
    expect(issues).not.toContain('STONE_COLLISION');
    expect(issues).not.toContain('STONE_TIGHT_GAP');
    expect(createSheetCuttingSvg(s)).toBe(createSheetCuttingSvg(sheet({ widthMm: 120, heightMm: 120 })));
  });

  it('marks a file made without an approved calibration, and names its file by what is in it', () => {
    const s = sheet();
    expect(createSheetCuttingSvg(s, { uncalibratedOverride: true })).toContain('uncalibrated-override');
    expect(createSheetCuttingSvg(s)).not.toContain('uncalibrated-override');
    expect(sheetFileName(s, false, false)).toBe('sheet-scatter-ss10-100x80.svg');
    expect(sheetFileName(s, true, true)).toBe('sheet-scatter-ss10-100x80-mirrored-uncalibrated.svg');
  });
});

describe('mirror images (ADR 0072, step 4)', () => {
  it('a mirrored sheet is the sheet turned over: the same stones flipped left to right, and flipping twice gives the original', () => {
    const s = sheet();
    const m = mirrorSheet(s);
    expect(m.stoneCount).toBe(s.stoneCount);
    expect(m.points[0]!.x).toBeCloseTo(100 - s.points[0]!.x, 3);
    expect(m.points[0]!.y).toBe(s.points[0]!.y);
    expect(m.template.stones[0]!.center.x).toBeCloseTo(10 + 100 - s.points[0]!.x, 3);
    expect(JSON.stringify(mirrorSheet(m).points)).toBe(JSON.stringify(s.points));
    expect(JSON.stringify(m.points)).not.toBe(JSON.stringify(s.points)); // a scatter is not its own mirror image
    // still cuttable
    expect(checkExportReadiness(createSheetCuttingTemplate(m), { requireCalibration: false }).issues.map((i) => i.code)).not.toContain('STONE_COLLISION');
  });

  it('a mirrored layout flips every stone and every press across the middle of the zone and keeps the count and the order', () => {
    const shape = getZoneShape('jeans', 'front-leg', 'M');
    const layout = layoutSheetsOnZone(shape, sheet({ widthMm: 120, heightMm: 120 }));
    const m = mirrorLayout(layout, shape.widthMm);
    expect(m.totalStones).toBe(layout.totalStones);
    expect(m.presses.map((p) => p.order)).toEqual(layout.presses.map((p) => p.order));
    expect(m.presses[0]!.points[0]!.x).toBeCloseTo(shape.widthMm - layout.presses[0]!.points[0]!.x, 3);
    const back = mirrorLayout(m, shape.widthMm);
    expect(back.presses.map((p) => p.column)).toEqual(layout.presses.map((p) => p.column));
    back.presses.forEach((p, i) => {
      expect(p.xMm).toBeCloseTo(layout.presses[i]!.xMm, 3);
      p.points.forEach((q, j) => expect(q.x).toBeCloseTo(layout.presses[i]!.points[j]!.x, 3));
    });
  });

  it('mirroring the layout with the mirrored sheet lines up: the mirrored sheet laid at the mirrored place has the mirrored stones', () => {
    const s = sheet({ widthMm: 120, heightMm: 120 });
    const shape = getZoneShape('joggers', 'front-leg', 'M');
    const layout = layoutSheetsOnZone(shape, s);
    const mirrored = mirrorLayout(layout, shape.widthMm);
    const ms = mirrorSheet(s);
    const press = mirrored.presses[0]!;
    const key = (x: number, y: number) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
    const own = new Set(ms.points.map((p) => key(p.x + press.xMm, p.y + press.yMm)));
    for (const p of press.points) expect(own.has(key(p.x, p.y))).toBe(true);
  });
});
