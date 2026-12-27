import { describe, it, expect } from 'vitest';
import {
  add,
  createProject,
  alter,
  historyOf,
  commit,
  past,
  parseProject,
  type Project,
} from '../app/studio3/project';
import { makeText } from '../app/studio3/lettering';
import { assemble } from '../app/studio3/scene';
import { marked, propose, versions } from '../app/studio3/crystal/propose';
import { parseCommand } from '../app/studio3/crystal/commands';
import { instruction, suggestions } from '../app/studio3/crystal/intents.mjs';

function context(p: Project = createProject(), id = 'l1') {
  return { p, id, scene: assemble(p) };
}
const region = [
  { x: -200, y: 75 },
  { x: -90, y: 75 },
  { x: -90, y: 270 },
  { x: -200, y: 270 },
];
describe('Crystal · svenska ändringar på canvas', () => {
  it('respects a quoted word, explicit sizes, and the fill names shown by the inspector', () => {
    expect(parseCommand('Skriv ”3D” i guld')).toMatchObject({ edit: { lettering: '3D', color: '#f8ce77' } });
    expect(parseCommand('Jämför SS10 och SS16')).toEqual({ kind: 'compare', sizes: ['SS10', 'SS16'] });
    expect(parseCommand('Tona från mitten')).toMatchObject({ edit: { style: 'fadeRadial' } });
    expect(parseCommand('Luckfyllning')).toMatchObject({ edit: { style: 'infill' } });
    expect(parseCommand('Lägg till ett hjärta i spegelpar')).toMatchObject({
      edit: { shape: 'heart', pair: true },
    });
    expect(parseCommand('Lägg till strasskant')).toMatchObject({ edit: { border: true } });
  });
  it('applies a stated stone limit to a newly created shape', async () => {
    const raw = parseCommand('Lägg till en cirkel med ringar 60 mm högst 50 stenar');
    if (raw.kind !== 'edit') throw Error();
    const proposal = await propose(context(), raw.edit);
    const amount = proposal.scene.entries.find((a) => a.layer.id === proposal.id)!.dots.length;
    expect(amount).toBeGreaterThan(0);
    expect(amount).toBeLessThanOrEqual(50);
  });
  it('keeps a width separate from spacing and refuses ambiguous units', () => {
    for (const input of [
      'Gör 20 mm bred med 2 mm mellanrum',
      'Sätt stenavstånd till 0,2 cm och bredden till 20 mm',
      'Gör 2 cm bred med 2 mm extra avstånd',
    ]) {
      expect(parseCommand(input)).toEqual({ kind: 'edit', edit: { width: 20, extra: 2 } });
    }
    expect(() => parseCommand('Ändra till 110 mm och 220 mm')).toThrow(/bredd/);
    expect(() => parseCommand('Mellanrum 1 mm och mellanrum 3 mm')).toThrow(/avstånd/);
  });
  it('protects letter dots from isolated-stone cleanup and thinning on names', async () => {
    const layer = await makeText('حبيبي', 95);
    const p = add(
      {
        ...createProject(),
        garment: { model: 'boxy', tone: '#111111', side: 'back', size: 'XL' },
        layers: [],
      },
      [{ ...layer, y: 240, side: 'back' }]
    );
    expect(assemble(p).errors).toEqual([]);
    for (const input of ['Ta bort ensamma stenar', 'Max 20 stenar']) {
      const op = parseCommand(input);
      if (op.kind !== 'edit') throw Error(input);
      await expect(propose(context(p), op.edit)).rejects.toThrow(/prick|bokstav|arabisk/i);
    }
    expect(assemble(p).dots).toHaveLength(55);
  });
  it('honours explicit units, direction, percent, quoted words, Swedish decimal comma and accent', () => {
    expect(
      parseCommand('Flytta 1,2 cm åt höger och 3 mm upp, vrid 25 grader moturs och byt till rosa SS6')
    ).toEqual({
      kind: 'edit',
      edit: { moveX: 12, moveY: -3, rotation: -25, color: '#ff9ed4', ss: 'SS6' },
    });
    expect(parseCommand('Skriv ”Guld 10 mm” i rosa, 12 cm bred')).toMatchObject({
      edit: { lettering: 'Guld 10 mm', color: '#ff9ed4', width: 120 },
    });
    expect(parseCommand('20 % färre stenar')).toMatchObject({ edit: { keep: 0.8 } });
    expect(parseCommand('Stenarna sitter för tätt, jag vill ha mer luft')).toEqual({
      kind: 'edit',
      edit: { keep: 0.8 },
    });
    expect(parseCommand('Gör 30 % mindre tätt')).toEqual({ kind: 'edit', edit: { keep: 0.7 } });
    expect(parseCommand('Gör den 10 % större')).toMatchObject({ edit: { scale: 1.1 } });
    expect(parseCommand('Max 1 500 stenar')).toMatchObject({ edit: { budget: 1500 } });
    expect(parseCommand('Byt stjärnor mot hjärtan')).toMatchObject({ edit: { decor: 'hearts' } });
    expect(parseCommand('Gör dekoren guld')).toMatchObject({ edit: { accent: true, color: '#f8ce77' } });
    expect(parseCommand('Lägg till en cirkel med ringar 60 mm')).toMatchObject({
      edit: { shape: 'round', width: 60, style: 'rings' },
    });
    expect(parseCommand('Generera en bild av en röd katt')).toMatchObject({
      tool: 'image',
      prompt: 'en röd katt',
    });
  });
  it('does not execute arbitrary model content or removal, does not mistake unsupported units', () => {
    for (const key of ['constructor', '__proto__', {}, 'delete', null])
      expect(instruction(key)).toBeUndefined();
    expect(parseCommand('ta bort alla lager').kind).toBe('unknown');
    expect(parseCommand('gör inte lagret rosa').kind).toBe('unknown');
    expect(() => parseCommand('Flytta två steg')).toThrow();
    expect(() => parseCommand('SS38')).toThrow();
    for (const txt of Object.values(suggestions)) expect(parseCommand(txt).kind, txt).not.toBe('unknown');
    for (const l of createProject().layers)
      for (const v of versions(l)) expect(parseCommand(v).kind, v).toBe('edit');
  });
  it('leaves originals and other layers intact, commits as a single undo step', async () => {
    const ctx = context();
    const a = await propose(ctx, { moveY: 5, color: '#ffccee', width: 90 });
    expect(a.blocked).toBeFalsy();
    expect(a.p.layers[0]).toMatchObject({ y: 188, width: 90, color: '#ffccee' });
    expect(ctx.p.layers[0].width).toBe(96);
    expect(a.p.layers[1]).toBe(ctx.p.layers[1]);
    expect(past(commit(historyOf(ctx.p), a.p)).present).toBe(ctx.p);
    expect(parseProject(JSON.stringify(a.p))).toEqual(a.p);
    const invalid = await propose(ctx, { moveX: 600 });
    expect(invalid.blocked).toContain('utanför');
  });
  it('respects locks, hidden layers and invalid geometry', async () => {
    for (const edit of [{ locked: true }, { hidden: true }, { side: 'front' as const }]) {
      const ctx = context(alter(createProject(), 'l1', edit));
      await expect(propose(ctx, { color: '#888888' })).rejects.toThrow();
    }
    const ctx = context();
    for (const patch of [
      { remove: true },
      { ss: '__proto__' },
      { scale: 50 },
      { width: Infinity },
      { budget: 1 },
      { color: 'red' },
    ])
      await expect(propose(ctx, patch)).rejects.toThrow();
  });
  it('treats each pair as one source, never moves untargeted dots and counts both halves', async () => {
    const ctx = context(),
      entry = ctx.scene.entries[0];
    const mask = marked(entry, region);
    expect(mask.size).toBeGreaterThan(0);
    expect(mask.size).toBeLessThan(entry.local.length);
    const a = await propose({ ...ctx, region }, { color: '#ff0033' });
    expect(a.blocked).toBeFalsy();
    const dots = a.scene.entries[0].dots;
    expect(dots.filter((d) => d.color === '#ff0033')).toHaveLength(2 * mask.size);
    for (const [i, d] of dots.entries()) {
      expect(d.x).toBeCloseTo(entry.dots[i].x, 6);
      expect(d.y).toBeCloseTo(entry.dots[i].y, 6);
      if (!mask.has(d.source)) expect(d.color).toBe(entry.dots[i].color);
    }
    const command = parseCommand('Ta bort markerade stenar');
    if (command.kind !== 'edit') throw Error('Knappen för lasso måste fungera utan modell');
    const deleted = await propose({ ...ctx, region }, command.edit);
    expect(deleted.scene.entries[0].local).toHaveLength(entry.local.length - mask.size);
    const b = await propose({ ...ctx, region }, { keep: 0.7 });
    expect(b.scene.entries[0].local).toHaveLength(
      entry.local.length - mask.size + Math.round(0.7 * mask.size)
    );
    const c = await propose(ctx, { budget: 51 });
    expect(c.scene.entries[0].dots.length).toBe(50);
    await expect(propose({ ...ctx, region }, { moveY: 3 })).rejects.toThrow(/markering/);
    await expect(propose({ ...ctx, region: [] }, { remove: true })).rejects.toThrow(/Inga stenar/);
  });
  it('keeps mm and SS sizes explicit, and catches fixed-hole collisions', async () => {
    const ctx = context();
    const q = await propose(ctx, { keep: 0.95 });
    const a = await propose(context(q.p), { ss: 'SS16' });
    expect(a.blocked).toBeTruthy();
    expect(a.scene.bad.size).toBeGreaterThan(0);
  });
  it('adds an independent shape and preserves the existing project', async () => {
    const ctx = context();
    const q = await propose(ctx, { shape: 'round', width: 60, style: 'hex', ss: 'SS6' });
    expect(q.p.layers).toHaveLength(5);
    expect(q.blocked).toBeFalsy();
    expect(q.id).toBe('l5');
    expect(q.scene.entries.at(-1)?.width).toBeCloseTo(60);
  });
});

it('keeps all six editable techniques inside the garment and verifies the sizes and hole counts', async () => {
  const { techniqueProject } = await import('../app/studio3/crystal/technique');
  const { productionPlan } = await import('../app/studio3/export');
  const project = techniqueProject();
  const scene = assemble(project);
  expect(project.layers.every((l) => l.width === 60 && l.kind === 'shape')).toBe(true);
  expect(new Set(project.layers.map((l) => l.style)).size).toBe(6);
  expect(scene.errors).toEqual([]);
  expect(scene.entries[0].dots.length).toBe(292);
  const plan = productionPlan(project);
  expect(plan.errors).toEqual([]);
  expect(plan.stock.map((s) => s.ss).sort()).toEqual(['SS10', 'SS6']);
  const svg = plan.files.filter((f) => f.name.includes('/strass/') && f.name.endsWith('.svg'));
  expect(svg).toHaveLength(2);
  expect(svg.reduce((n, f) => n + (f.data.match(/<circle\b/g) || []).length, 0)).toBe(scene.dots.length);
});
