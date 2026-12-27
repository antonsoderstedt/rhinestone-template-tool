import { describe, expect, it } from 'vitest';
import {
  createProject,
  add,
  layerBase,
  holes,
  fonts,
  shape,
  parseProject,
  type Project,
} from '../app/studio3/project';
import { assemble, outlineVinyl, dotBounds } from '../app/studio3/scene';
import { calibrationSample, productionPlan } from '../app/studio3/export';
import { registrationKit, positionVinyl, rebuildOutline } from '../app/studio3/registration/kit';
import { vinylCopy, sourceWarnings, currentProject } from '../app/studio3/registration/handoff';
import { DEFAULT_HTV_STATE, createHtvVectorLayer } from '../app/htv/HtvState';
import { buildHtvDesignEntry } from '../app/lib/workspaceVault';

const logo = [
  { x: -27, y: -24 },
  { x: 27, y: -24 },
  { x: 27, y: -10 },
  { x: -2, y: -10 },
  { x: -2, y: 24 },
  { x: -27, y: 24 },
];
const hole = [
  { x: -21, y: -5 },
  { x: -21, y: 4 },
  { x: -11, y: 4 },
  { x: -11, y: -5 },
];
const blank = (): Project => ({
  ...createProject(),
  garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' },
  layers: [],
});
const label = layerBase('shape', 'Bas', {
  material: 'vinyl',
  x: -55,
  y: 245,
  width: 54,
  rings: [logo, hole],
  color: '#55228f',
});
const dots = [
  { x: -10, y: 0, d: holes.SS6, ss: 'SS6', color: '#e2f2ee' },
  { x: 10, y: 0, d: holes.SS10, ss: 'SS10', color: '#ab3dae' },
];
const stones = layerBase('dots', 'Stenar', { x: 50, y: 245, width: dotBounds(dots).w, dots });
const design = () =>
  add(blank(), [
    label,
    { ...label, name: 'Detalj', x: 88, color: '#ff8888', width: 20, rings: [shape('square')] },
    stones,
    { ...stones, side: 'front', x: 0 },
  ]);

describe('Passning i Studio 3', () => {
  it('återmonterar två speglade vinyler, en öppning och två storlekar med 8 mm glipa samt en separat framsida', () => {
    const p = positionVinyl(design(), 'left', 8);
    const kit = registrationKit(parseProject(JSON.stringify(p)));
    expect(kit.errors).toEqual([]);
    expect(kit.faces.map((f) => f.side)).toEqual(['front', 'back']);
    const face = kit.faces[1];
    expect(face.sheets.map((s) => s.material)).toEqual(['vinyl', 'vinyl', 'flock', 'flock']);
    expect(face.marks).toHaveLength(3);
    expect(face.vinyl[0].rings).toHaveLength(2);
    const data = (name: string) => kit.files.find((f) => f.name === name)!.data;
    const art = data('Bak/passning/tryckoriginal.svg');
    expect(art).not.toContain('data-passmark');
    expect(art).toContain(face.vinyl[0].path);
    expect(data('Bak/passning/passmall-ej-skarfil.svg').match(/data-passmark/g)).toHaveLength(3);
    expect(kit.files.some((f) => f.name === 'Fram/passning/tryckoriginal.svg')).toBe(false);
    const right = Math.max(...face.vinyl.flatMap((v) => v.rings.flat().map((q) => q.x)));
    expect(right - Math.min(...face.vinyl.flatMap((v) => v.rings.flat().map((q) => q.x)))).toBeCloseTo(
      180,
      5,
    );
    expect(Math.min(...face.dots.map((d) => d.x - d.d / 2)) - right).toBeCloseTo(8, 5);
    for (const sheet of face.sheets) {
      const svg = data(sheet.name);
      expect(svg).not.toContain('data-passmark');
      expect(svg).toContain('width="' + sheet.w + 'mm"');
      if (sheet.material === 'vinyl') {
        const expected = face.vinyl.find((v) => v.color === sheet.color)!.rings.flat();
        const points = [...svg.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)];
        expect(points).toHaveLength(expected.length);
        points.forEach((m, i) => {
          expect(sheet.x + sheet.w / 2 - Number(m[1])).toBeCloseTo(expected[i].x, 3);
          expect(sheet.y - sheet.h / 2 + Number(m[2])).toBeCloseTo(expected[i].y, 3);
        });
      } else {
        const box = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number);
        const [, x, y, r] = /cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/.exec(svg)!;
        const d = face.dots.find((d) => d.ss === sheet.ss)!;
        expect(sheet.x - sheet.w / 2 + Number(x) - box[0]).toBeCloseTo(d.x, 3);
        expect(sheet.y - sheet.h / 2 + Number(y) - box[1]).toBeCloseTo(d.y, 3);
        expect(2 * Number(r)).toBeCloseTo(d.d, 3);
      }
    }
  });
  it('stoppar båda sidor, visar de berörda delarna och låter ett giltigt byte uppdatera underlaget', () => {
    const p = design();
    p.layers[0].rings = [shape('square')];
    p.layers[0].x = 0;
    p.layers[0].width = 288;
    p.layers[2].x = 190;
    const kit = registrationKit(p);
    expect(kit.errors.join(' ')).toMatch(/Bak.*287 × 577.*Bas/);
    expect(kit.files).toEqual([]);
    const source = design(),
      before = registrationKit(source);
    source.layers[3].x = 31;
    expect(registrationKit(source).faces[0].dots[0].x - before.faces[0].dots[0].x).toBe(31);
  });
  it('skiljer en ny konturbredd från ett kontrollerat provmått på samma kontur', () => {
    const {project} = outlineVinyl(add(blank(), [label]), 'l1', 'SS6', 1);
    const d = Math.min(...calibrationSample('SS6').values);
    expect(productionPlan(project,{SS6:d}).errors).toEqual([]);
    project.layers[1].width += 30;
    expect(productionPlan(project,{SS6:d}).errors.join()).toContain('Inaktuell strasskontur');
    expect(productionPlan(project).files).toEqual([]);
  });
  it('spärrar inaktuell kontur efter textändring och räknar om på begäran', () => {
    const p = add(blank(), [
      { ...label, kind: 'text', rings: [shape('square')], text: 'E', font: Object.keys(fonts)[0] },
    ]);
    const { project, id } = outlineVinyl(p, 'l1', 'SS6', 1);
    expect(assemble(project).errors).toEqual([]);
    project.layers[0] = { ...project.layers[0], text: 'EF', width: 72 };
    expect(registrationKit(project).errors.join(' ')).toContain('Inaktuell strasskontur');
    const next = rebuildOutline(project, id);
    expect(next.layers[1].width).toBeGreaterThan(project.layers[1].width);
    expect(registrationKit(next).errors).toEqual([]);
  });
  it('kopierar HTV i mm, bevarar hål, färger och varnar vid källändring även om tid är identisk', async () => {
    const vector = createHtvVectorLayer({
      id: 'a',
      polylines: [
        { points: logo, closed: true },
        { points: hole, closed: true },
      ],
      naturalWidthMm: 54,
      naturalHeightMm: 48,
      sourceKind: 'svg-upload',
      rotationDeg: 90,
      flipX: true,
      scale: 1.25,
    });
    const entry = buildHtvDesignEntry({
      ...DEFAULT_HTV_STATE,
      layers: [
        vector,
        { ...vector, id: 'b', colorId: 'white', x: 80 },
        { ...vector, id: 'c', placementId: 'full-back' },
      ],
    });
    const p = await vinylCopy(blank(), entry, 'full-front', 'front', 'free');
    expect(p.layers).toHaveLength(2);
    expect(p.layers[0].width).toBeCloseTo(60);
    expect(p.layers[0].rings).toHaveLength(2);
    expect(p.layers[1].color).not.toBe(p.layers[0].color);
    expect(p.layers[1].x - p.layers[0].x).toBeCloseTo(80);
    expect(p.layers[0].side).toBe('front');
    expect(registrationKit(p).errors).toEqual([]);
    expect(sourceWarnings(p, [entry])).toEqual([]);
    entry.snapshot.layers[0].x = 8;
    expect(sourceWarnings(p, [entry])).toHaveLength(1);
    expect(sourceWarnings(p, [])).toHaveLength(1);
    const draft = { project: p, key: 'test', revision: '1', changed: 0 };
    expect(currentProject([draft], draft)).toBe(true);
    expect(currentProject([{ ...draft, revision: '2' }], draft)).toBe(false);
    expect(currentProject([{ ...draft, project: design() }], draft)).toBe(false);
    expect(currentProject([], draft)).toBe(false);
  });
  it('validerar sparad glipa och koppling', () => {
    expect(() =>
      parseProject(JSON.stringify({ ...design(), registration: { gap: 0, sources: [] } })),
    ).toThrow();
    const p = design();
    p.layers[0].outlineLink = { source: 'l2', geometry: 'x', gap: 1 };
    expect(() => parseProject(JSON.stringify(p))).toThrow();
  });
});
