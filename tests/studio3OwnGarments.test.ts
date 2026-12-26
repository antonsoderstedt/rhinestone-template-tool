import { describe, expect, it } from 'vitest';
import { applyGarment, garmentWithLabel, readOwnGarment } from '../app/studio3/profile/garments';
import { garmentName, ground, type Garment, type GarmentPhoto } from '../app/studio3/preview/ground';
import { add, commit, createProject, historyOf, layerBase, parseProject, past } from '../app/studio3/project';
import { parseProfile, profileFormat } from '../app/studio3/profile/file';
import { createBackup } from '../app/studio3/profile/transfer';
import { productionPlan } from '../app/studio3/export';

const label = { brand: 'H&M', name: 'Raka jeans', size: 'W28/L32' };
const size = { w: 456.5, h: 955 };
const reverse = { w: 461, h: 975 };
const shot: GarmentPhoto = {
  src: 'data:image/png;base64,aA==',
  aspect: 1,
  w: 500,
  h: 1000,
  points: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
};
const base: Garment = { model: 'jeans', tone: '#443344', size: 'M', side: 'back' };
const own = garmentWithLabel(base, label, size);

describe('personal garments are independent, measured project snapshots', () => {
  it('retains freely entered labels separately from a standard size', () => {
    expect(garmentName(own)).toBe('H&M · Raka jeans · W28/L32');
    const generic = garmentWithLabel(base, { ...label, brand: '', name: '   Denim   ' }, size);
    expect(garmentName(generic)).toBe('Denim · W28/L32');
    expect(generic.size).toBe('M');
    expect(ground(own).face).toMatchObject(size);
    expect(readOwnGarment({ ...own, layers: [1], unknown: true })).toEqual(own);
    expect(parseProject(JSON.stringify(createProject()))).toEqual(createProject());
  });

  it.each([{ back: shot }, { front: shot }, { front: shot, back: shot }])(
    'preserves each side of a measured garment with photos',
    (photos) => {
      const saved = garmentWithLabel({ ...base, photos }, label, size, reverse);
      expect(ground(saved).face).toMatchObject(size);
      expect(ground({ ...saved, side: 'front' }).face).toMatchObject(reverse);
      expect((saved.photos?.front ?? saved.photos?.back)?.points).toEqual(shot.points);
      expect(shot.w).toBe(500);
    }
  );

  it('keeps both motif widths, the current side, history and the original garment', () => {
    const project = createProject();
    project.garment.side = 'front';
    project.layers[1].side = 'front';
    const before = JSON.stringify(project);
    const next = applyGarment(project, own);
    expect(JSON.stringify(project)).toBe(before);
    expect(next.garment.side).toBe('front');
    expect(next.garment.label).toEqual(label);
    expect(next.garment.label).not.toBe(own.label);
    expect(next.layers.map((l) => [l.id, l.width])).toEqual(project.layers.map((l) => [l.id, l.width]));
    expect(parseProject(JSON.stringify(next)).garment).toEqual(next.garment);
    expect(past(commit(historyOf(project), next)).present).toBe(project);
  });

  it('rejects unknown models, malformed labels, invalid or missing physical sizes and remote photos', () => {
    for (const patch of [
      { label: null },
      { label: { ...label, name: '' } },
      { label: { ...label, size: '  ' } },
      { label: { ...label, brand: 'B'.repeat(51) } },
      { measurement: null },
      { measurement: { w: 39, h: 750 } },
      { measurement: { w: 500, h: 1201 } },
      { size: 'W28/L32' },
      { model: '__proto__' },
      { photos: { back: { ...shot, src: 'https://example.com/img.jpg' } } },
    ])
      expect(() => readOwnGarment({ ...own, ...patch })).toThrow();
    expect(() =>
      parseProject(JSON.stringify({ ...createProject(), garment: { ...own, label: 'bad' } }))
    ).toThrow();
  });
  it('reports the physical label in guides while keeping every SVG identical', () => {
    const tagged = applyGarment(createProject(), own);
    const plain = productionPlan({ ...tagged, garment: { ...tagged.garment, label: undefined } });
    const plan = productionPlan(tagged);
    expect(plan.errors).toEqual([]);
    const svg = (file: { name: string }) => file.name.endsWith('.svg');
    expect(plan.files.filter(svg).length).toBeGreaterThan(0);
    expect(plan.files.filter(svg)).toEqual(plain.files.filter(svg));
    expect(plan.files.find(file => file.name === 'LAS-MIG.txt')?.data).toContain(garmentName(own));
    const guide = plan.files.find(file => file.name.endsWith('/placering-mm.json'));
    expect(JSON.parse(String(guide?.data)).label).toEqual(label);
  });

  it('blocks a switch that would move stones on a locked all-over layer', () => {
    const fabric = layerBase('fabric', 'Låst', {
      locked: true,
      style: 'grid',
      width: 444,
      y: 514.5,
      limit: 1500,
    });
    const p = add({ ...createProject(), layers: [] }, [fabric]);
    expect(() => applyGarment(p, own)).toThrow(/låst heltäckande/);
  });
  it('backs up only selected measurements, rejects unsafe entries and keeps older files readable', async () => {
    const chosen = {
      style: false,
      projects: false,
      workshop: false,
      references: false,
      favorites: false,
      garments: true,
    };
    const tagged = garmentWithLabel({ ...base, photos: { back: shot } }, label, size, reverse);
    const raw = await createBackup(chosen, [createProject()], [], () => true, [tagged]);
    expect(parseProfile(raw!)).toEqual({ format: profileFormat, garments: [tagged] });
    const previous = await createBackup(
      { ...chosen, projects: true, garments: false },
      [createProject()],
      [],
      () => true,
      [tagged]
    );
    expect(parseProfile(previous!)).toEqual({ format: profileFormat, projects: [createProject()] });
    for (const garments of [
      [],
      [own, { ...own, label: null }],
      [{ ...own, measurement: undefined }],
      Array(301).fill(own),
    ]) {
      expect(() => parseProfile(JSON.stringify({ format: profileFormat, garments }))).toThrow();
    }
  });
});
