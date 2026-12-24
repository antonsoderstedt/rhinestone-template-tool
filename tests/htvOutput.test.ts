import { expect, it } from 'vitest';
import { createHtvVectorLayer } from '../app/htv/HtvState';
import { createShapePolylines } from '../app/htv/htvShapeLibrary';
import { createHtvColourFiles, createHtvSvgExport } from '../app/htv/htvExport';
import { htvCheckDrawing, htvPdf, htvProduction } from '../app/htv/htvProduction';
import { summarizeHtvSize } from '../app/htv/htvSizeCheck';

const shape = createHtvVectorLayer({
  id: 'shape', sourceKind: 'svg-upload', naturalWidthMm: 24, naturalHeightMm: 15,
  polylines: [{closed:true, points:[{x:0,y:0}, {x:24,y:0}, {x:6,y:15}]}],
});

it.each([true, false])('preserves SVG mirror %s, margin, marks and physical PDF scale', async (mirror) => {
  const {svg, heightMm} = await createHtvSvgExport([shape], 'Åsa', {mirror, marginMm: 6, registrationMarks: true, weedBorder: true});
  const drawing = htvCheckDrawing(svg, true)!;
  expect(drawing.cut).toHaveLength(1 + 1 + 8 + 1);
  expect(drawing.cut[0]!.points[0]![0]).toBeCloseTo(10 + 6 + 8 + (mirror ? 24 : 0));
  expect(drawing.cut[0]!.points[0]![1]).toBeCloseTo(heightMm + 70 - 6 - 8);
  expect(drawing.cut[0]!.points[2]![0]).toBeCloseTo(10 + 6 + 8 + (mirror ? 18 : 6));
  const pdf = new TextDecoder().decode(htvPdf(svg,true)!);
  expect(pdf).toMatch(/^%PDF-1.4/);
  expect(pdf).toContain('28.346 28.346 m\n170.079 28.346 l');
  expect(pdf).not.toContain('/Image');
});
it('explains missing geometry, oversize, mirror and available placement size', () => {
  const summary = summarizeHtvSize([shape], 'full-front', 'tee', 6, new Map(), 'M');
  expect(htvProduction(summary, 1, 0, true, true)).toMatchObject({ state: 'ready', detail: expect.stringContaining('24 × 15 mm') });
  const tiny = { ...summary, designSizeMm: { widthMm: 0.301, heightMm: 0.301 } };
  expect(htvProduction(tiny, 1, 0, true, true).detail).toContain('0,301 × 0,301 mm');
  expect(htvProduction(tiny, 1, 0, true, false).detail).toContain('0.301 × 0.301 mm');
  expect(htvProduction(summary, 1, 0, false, false).state).toBe('trial');
  expect(htvProduction(summary, 0, 2, true, false).state).toBe('blocked');
  expect(htvProduction({ ...summary, issues: [{ id: 'exceeds-mat', severity: 'warning', message: '' }] }, 1, 0, true, true).state).toBe('trial');
});

const circle = createHtvVectorLayer({
  id: 'disc', sourceKind: 'library-asset', naturalWidthMm: 40, naturalHeightMm: 40,
  polylines: createShapePolylines('circle').polylines,
});

it('checks the transformed contours against the actual cut dimensions, including omitted paths', async () => {
  const rotated = {...circle, rotationDeg: 45, scale: 5};
  const exported = await createHtvSvgExport([rotated], 'Circle');
  const size = summarizeHtvSize([rotated], 'full-front', 'tee', 6);
  expect(size.designSizeMm?.widthMm).toBeCloseTo(200);
  expect(size.designSizeMm?.heightMm).toBeCloseTo(exported.heightMm - 12);
  expect(size.issues).toEqual([]);
  const hidden = {...rotated, excludedContours: [0]};
  expect(summarizeHtvSize([hidden], 'full-front', 'tee').designSizeMm).toBeNull();
  await expect(createHtvSvgExport([hidden], 'Empty')).rejects.toThrow(/no visible/);
  const partial = {...circle, polylines: [...circle.polylines, ...shape.polylines], excludedContours: [0]};
  expect(summarizeHtvSize([partial], 'full-front', 'tee').designSizeMm).toEqual({widthMm:24,heightMm:15});
});

it('keeps the red, black, red press order across overlapping circles and a common mirrored frame', async () => {
  const layers = ['red','black','red'].map((colorId, i) => ({...circle, id: String(i), colorId, x: i*10}));
  const files = await createHtvColourFiles(layers, 'Circle', {mirror:true});
  expect(files.map(f=>f.colorId)).toEqual(['red','black','red']);
  expect(files.map(f=>f.svg.match(/translate\((\d+)/)?.[1])).toEqual(['46','36','26']);
  expect(files.every(f=>f.svg.includes('width="72mm"'))).toBe(true);
});
