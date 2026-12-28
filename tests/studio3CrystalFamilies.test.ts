import './studio3FamilyPack';
import { describe, expect, it } from 'vitest';
import { parseCommand } from '../app/studio3/crystal/commands';
import { findGuide } from '../app/studio3/crystal/help';
import { composeSteps, explicitSteps } from '../app/studio3/crystal/design';
import { propose } from '../app/studio3/crystal/propose';
import { assemble } from '../app/studio3/scene';
import { createProject, parseProject, type Project } from '../app/studio3/project';
import { initialDesign } from '../app/studio3/alphabets/data';
import { planLetters, placeLetters } from '../app/studio3/alphabets/build';
import { seamProposal } from '../app/studio3/alphabets/wordModel';
import { applyEdit } from '../app/studio3/toolbar/edits';
import {
  useFamilyDesign as familyDesign,
  familyId,
  sportExtra,
  withSportExtra,
} from '../app/studio3/alphabets/families';
import { moveLetter } from '../app/studio3/letterAdjust';
import { prepareNames } from '../app/studio3/production/nameList';

const blank = (): Project => ({
  ...createProject(),
  garment: { ...createProject().garment, model: 'hoodie', side: 'back', size: 'XL' },
  layers: [],
});
const ctx = (p: Project) => ({ p, scene: assemble(p), id: p.layers[0]?.id ?? '' });
async function run(cmd: string, p = blank()) {
  const parsed = parseCommand(cmd);
  if (parsed.kind !== 'edit') throw Error(JSON.stringify(parsed));
  return propose(ctx(p), parsed.edit);
}
const saved = (project: Project) => parseProject(JSON.stringify(project));

describe('Crystal · Queen and Simple Sport Narrow', () => {
  it.each([
    ['Böj texten −10°', -10],
    ['Böj med 15 grader', 15],
    ['Böj texten nedåt med 12,5 grader', -12.5],
    ['Böj min text 12 grader', 12],
    ['Sätt böjningen till −10 grader', -10],
    ['Gör texten böjd 15 grader', 15],
    ['Böj texten 10', 10],
    ['Böj ordet nedåt', -15],
  ] as const)('keeps curvature independent of layer rotation for %s', (cmd, bend) => {
    expect(parseCommand(cmd)).toEqual({ kind: 'edit', edit: { bend } });
  });
  it('separates a direction and an explicit rotation and rejects ambiguous bends', () => {
    expect(parseCommand('Böj texten med −10° och rotera −5 grader')).toEqual({
      kind: 'edit',
      edit: { bend: -10, rotation: -5 },
    });
    expect(() => parseCommand('Böj texten med −10 mm')).toThrow(/grader/);
    expect(() => parseCommand('Böj texten uppåt −10 grader')).toThrow(/riktning/);
    expect(() => parseCommand('Böj texten en aning 10 grader')).toThrow(/grader/);
  });
  it.each([
    ['SS10, variant Enkelrad', 'sport-line'],
    ['SS10 tvåfärgad', 'sport-duo'],
    ['SS10 kontur', 'sport-outline'],
    ['kontur SS10', 'sport-outline'],
    ['(tvåfärgad) SS10', 'sport-duo'],
    ['SS10 med tvåfärgad variant', 'sport-duo'],
    ['SS10, variant Fylld', 'sport-filled'],
  ])('identifies the style independently of stone size in %s', (suffix, alphabet) => {
    expect(parseCommand('Skriv HELLO med Simple Sport Narrow ' + suffix)).toEqual({
      kind: 'edit',
      edit: { lettering: 'HELLO', ss: 'SS10', alphabet },
    });
  });
  it('extracts explicit extra letter gaps independently of stone spacing, colour and width', () => {
    expect(parseCommand('Lägg till 5 mm mellan bokstäverna')).toEqual({
      kind: 'edit',
      edit: { letterShift: 5 },
    });
    expect(parseCommand('Lägg till 0,1 cm extra mellan tecknen')).toEqual({
      kind: 'edit',
      edit: { letterShift: 1 },
    });
    for (const extra of ['+5 mm extra', '5 mm extra', '5 mm extra avstånd', '5 mm extra mellanrum']) {
      expect(parseCommand('Skriv ”MAX” i Simple Sport Narrow med ' + extra)).toEqual({
        kind: 'edit',
        edit: { lettering: 'MAX', alphabet: 'sport-filled', letterSpacing: 5 },
      });
    }
    expect(
      parseCommand(
        'Skriv LOVE med Simple Sport Narrow med 8 mm extra mellan bokstäverna och gör texten 21 cm bred'
      )
    ).toEqual({
      kind: 'edit',
      edit: { lettering: 'LOVE', alphabet: 'sport-filled', letterSpacing: 8, width: 210 },
    });
    expect(
      parseCommand('Skriv ”LOVE” med Simple Sport Narrow SS10, +5 mm extra mellan bokstäverna, tvåfärgad')
    ).toEqual({
      kind: 'edit',
      edit: { lettering: 'LOVE', alphabet: 'sport-duo', letterSpacing: 5, ss: 'SS10' },
    });
    expect(() => parseCommand('Skriv HELLO med Simple Sport Narrow SS10, variant Okänd')).toThrow(/variant/);
    expect(() => parseCommand('Skriv HELLO med Simple Sport Narrow kontur och enkelrad')).toThrow(/variant/);
    expect(() => parseCommand('Skriv HELLO med Simple Sport Narrow och röd kant')).toThrow(/kontur/i);
    expect(() => parseCommand('Skriv HELLO med Queen och två färger')).toThrow(/en färg/i);
  });
  it('can switch variants on Sport without reinterpreting other text or shapes', async () => {
    const line = await run('Skriv HELLO med Simple Sport Narrow SS10, variant Enkelrad');
    expect(familyId(line.p.layers[0].letterDesign!)).toBe('sport-line');
    const outline = await run('Byt till kontur', saved(line.p));
    const filled = await run('Byt till fylld', saved(outline.p));
    const duo = await run('Byt variant till tvåfärgad', saved(filled.p));
    expect(familyId(outline.p.layers[0].letterDesign!)).toBe('sport-outline');
    expect(familyId(filled.p.layers[0].letterDesign!)).toBe('sport-filled');
    expect(familyId(duo.p.layers[0].letterDesign!)).toBe('sport-duo');
    const wider = await run('Lägg till 5 mm mellan bokstäverna', saved(duo.p));
    expect(sportExtra(wider.p.layers[0].letterDesign!)).toBe(10);
    const regular = await run('Skriv ”Habibi” med Svala i guld 160 mm SS6');
    const circle = await run('Lägg till en cirkel');
    const ordinary = await run('Skriv ”Max”');
    for (const [word, style] of [
      ['kontur', 'contour'],
      ['fylld', 'hex'],
    ]) {
      await expect(run('Byt till ' + word, regular.p)).rejects.toThrow(/Fyllning/);
      for (const source of [circle, ordinary]) {
        const from = { ...source.p, layers: [{ ...source.p.layers[0], style: 'grid' as const }] };
        const actual = await run('Byt till ' + word, from);
        expect(actual.p).toEqual((await propose(ctx(from), { style })).p);
        expect(actual.p.layers[0].style).toBe(style);
      }
    }
  });
  it('keeps the guide on a saved seam when editing letters and their spacing', async () => {
    const p = blank(),
      design = familyDesign({ ...initialDesign, word: 'Max' }, 'sport-duo');
    const plan = await planLetters(design);
    if (plan.kind !== 'cards') throw Error('Expected editable lettering');
    const guide = {
      guide: [
        { x: -125, y: 0 },
        { x: 0, y: 15 },
        { x: 125, y: 0 },
      ],
      offset: 0,
      start: 0,
      reverse: false,
      tilt: 40,
      anchor: 'middle' as const,
    };
    const { x, y } = (await placeLetters(p, undefined, design, plan)).project.layers[0];
    const q = seamProposal({ p, id: '', design, parts: plan.parts, dots: plan.dots }, guide, { x, y });
    const before = saved(q.p);
    const manual = await applyEdit(before, [q.id], {
      kind: 'letters',
      design: withSportExtra(before.layers[0].letterDesign!, 7),
    });
    const proposed = await run('Sätt teckenavstånd till 7 mm', before);
    expect(proposed.p).toEqual(manual.project);
    expect(proposed.note).toContain('söm');
    const changed = await run('Byt texten till ”Mia”', saved(proposed.p));
    expect(changed.p.layers[0].letterDesign).toMatchObject({ word: 'MIA', seam: { tilt: 40 } });
    expect(changed.p.layers[0].letterDesign!.seam!.guide).toHaveLength(3);
    await expect(run('Böj med 10 grader', changed.p)).rejects.toThrow(/söm/);
    await expect(run('Gör texten 20 cm bred', changed.p)).rejects.toThrow(/söm/);
    await expect(run('20 % färre stenar', changed.p)).rejects.toThrow(/söm/);
    expect(before.layers[0].letterDesign?.word).toBe('MAX');
  });
  it.each([
    ['Queen', 'queen', 'Sulay'],
    ['Simple Sport Narrow', 'sport-filled', 'Ace'],
    ['Simple Sport Narrow Fylld', 'sport-filled', 'Ace'],
    ['Sport Narrow Tvåfärgad', 'sport-duo', 'Ace'],
    ['Simple Sport Kontur', 'sport-outline', 'Ace'],
    ['Simple Sport Narrow Enkelrad', 'sport-line', 'Ace'],
  ] as const)('keeps the manual geometry of %s after a save', async (name, id, word) => {
    const original = blank();
    const d = familyDesign({ ...initialDesign, word }, id);
    const manual = await placeLetters(original, undefined, d, await planLetters(d));
    const q = await run('Skriv ' + word + ' med ' + name, original);
    const p = saved(q.p);
    expect(q.blocked).toBeUndefined();
    expect(assemble(p).dots).toEqual(assemble(manual.project).dots);
    expect(familyId(p.layers[0].letterDesign!)).toBe(id);
    expect(p.layers[0].letterDesign?.word).toBe(id === 'queen' ? word : 'ACE');
    if (id !== 'queen') expect(sportExtra(p.layers[0].letterDesign!)).toBe(5);
    expect(original.layers).toEqual([]);
  });
  it('keeps size, letter spacing and angle independent from whole-layer moves and rotation', async () => {
    const first = await run(
      'Skriv ”Max” med Simple Sport Narrow enkelrad i rosa med 6,5 mm extra mellan bokstäverna'
    );
    const before = saved(first.p);
    const manual = withSportExtra(familyDesign({ ...initialDesign, word: 'Max' }, 'sport-line'), 6.5);
    expect(before.layers[0].letterDesign).toMatchObject({ color: '#ff9ed4', tracking: manual.tracking });
    const next = await run('Minska bokstavsavståndet med 1,5 mm', before);
    expect(sportExtra(next.p.layers[0].letterDesign!)).toBe(5);
    expect(next.p.layers[0].width).toBeLessThan(before.layers[0].width);
    const arc = await run('Böj texten 10 grader nedåt', next.p);
    expect(arc.p.layers[0].rotation).toBe(0);
    expect(arc.p.layers[0].letterDesign?.bend).toBe(-10);
    const flat = await run('Räta ut texten', arc.p);
    expect(flat.scene.dots).toEqual(next.scene.dots);
    const width = Math.ceil(flat.p.layers[0].width) + 12;
    const wider = await run('Gör texten ' + width + ' mm bred', flat.p);
    expect(wider.p.layers[0].letterDesign?.widthOverride).toBe(width);
    expect(sportExtra(wider.p.layers[0].letterDesign!)).toBe(5);
  });
  it('supports replacement, changing family and editing one letter with the same coordinates as Tecken', async () => {
    const original = await run('Skriv ”Queen” med Queen');
    const changed = await run('Ändra texten till ”Max”', saved(original.p));
    expect(changed.p.layers).toHaveLength(1);
    expect(changed.p.layers[0].id).toBe(original.id);
    expect(changed.p.layers[0].letterDesign?.word).toBe('Max');
    const switched = await run('Byt typsnitt till Simple Sport Narrow kontur', changed.p);
    expect(familyId(switched.p.layers[0].letterDesign!)).toBe('sport-outline');
    expect(switched.p.layers[0].letterDesign?.word).toBe('MAX');
    const moved = await run('Flytta bokstav 2 1 mm åt höger', saved(switched.p));
    const manual = await moveLetter(switched.p, switched.id, 1, 1);
    expect(moved.scene.dots).toEqual(assemble(manual).dots);
    expect(moved.p.layers).toHaveLength(1);
    expect(familyId(moved.p.layers[0].letterDesign!)).toBe('sport-outline');
    expect(original.p.layers[0].letterDesign?.word).toBe('Queen');
  });
  it('lets Queen bend safely and explains a change in width before acceptance', async () => {
    const source = await run('Skriv ”Habibi” med Queen');
    const arc = await run('Böj texten 20 grader', source.p);
    const d = arc.p.layers[0].letterDesign!;
    expect(d.bend).toBe(20);
    expect(arc.scene.dots).toHaveLength(source.scene.dots.length);
    expect(arc.scene.dots.every((p) => p.d === 3.43)).toBe(true);
    expect(arc.blocked).toBeUndefined();
    if (d.factor > 1) expect(arc.note).toMatch(/mm bred.*Hålstorleken/);
    expect(assemble(saved(arc.p)).dots).toEqual(arc.scene.dots);
  });
  it('keeps extra spacing and Sport capitals in production names', async () => {
    const source = await run('Skriv ”LOVE” med Simple Sport Narrow +5 mm');
    const [row] = await prepareNames(source.p, source.id, ['Max'], new AbortController().signal);
    expect(row.error).toBeUndefined();
    const d = row.project!.layers[0].letterDesign!;
    expect(d.word).toBe('MAX');
    expect(sportExtra(d)).toBe(5);
  });
  it('handles a local two-step proposal without touching the project or stripping the alphabet', async () => {
    const p = blank();
    const steps = explicitSteps('Skriv ”Max” i Simple Sport Narrow, sedan sätt bokstavsavståndet till 8 mm')!;
    const q = await composeSteps(ctx(p), steps);
    expect(sportExtra(q.p.layers[0].letterDesign!)).toBe(8);
    expect(p.layers).toHaveLength(0);
  });
  it('does not confuse quoted lettering, spacing, stone pitch and unrelated measurements', () => {
    expect(parseCommand('Skriv ”Queen” i guld')).toEqual({
      kind: 'edit',
      edit: { lettering: 'Queen', color: '#f8ce77' },
    });
    expect(parseCommand('Flytta 5 mm upp')).toEqual({ kind: 'edit', edit: { moveY: -5 } });
    expect(parseCommand('2 mm extra stenavstånd')).toEqual({ kind: 'edit', edit: { extra: 2 } });
    expect(parseCommand('Gör texten luftigare')).toEqual({ kind: 'edit', edit: { letterShift: 1 } });
    expect(
      parseCommand('Skriv ”MAX” med Simple Sport Narrow kontur 180 mm bred och bokstavsavstånd 3 mm')
    ).toMatchObject({
      edit: { width: 180, letterSpacing: 3 },
    });
    expect(parseCommand('Böj texten uppåt 10° och rotera 5 grader')).toEqual({
      kind: 'edit',
      edit: { bend: 10, rotation: 5 },
    });
    expect(parseCommand('Flytta tredje bokstaven 2 mm vänster')).toEqual({
      kind: 'edit',
      edit: { letterMove: { index: 2, delta: -2 } },
    });
    expect(() => parseCommand('Böj texten 15 mm')).toThrow(/grader/);
  });
  it('rejects unsafe and unsupported edits instead of silently changing the entire layer', async () => {
    await expect(run('Skriv ”MAX” med Simple Sport Narrow SS8')).rejects.toThrow(/SS10/);
    await expect(run('Skriv ”ALFA” med Simple Sport Narrow Extra Bold')).rejects.toThrow(/alfabet/);
    await expect(run('Skriv ”MAX” med Queen eller Simple Sport Narrow')).rejects.toThrow(/alfabet/);
    await expect(run('Skriv ”MAX!” med Queen')).rejects.toThrow(/!|tecken|alfabet/i);
    await expect(run('Skriv ”MAX” med Simple Sport Narrow bokstavsavstånd 16 mm')).rejects.toThrow(/15/);
    await expect(run('Sätt bokstavsavståndet till 3 mm')).rejects.toThrow(/Markera/);
    await expect(run('Flytta bokstav 2 3 mm upp')).rejects.toThrow(/höger/);
    const q = await run('Skriv ”Max” med Queen');
    await expect(run('Böj texten 80°', q.p)).rejects.toThrow(/55/);
    q.p.layers[0].locked = true;
    await expect(run('Byt till Simple Sport Narrow', q.p)).rejects.toThrow(/Lås upp/);
    expect(familyId(q.p.layers[0].letterDesign!)).toBe('queen');
  });
  it.each([
    ['Hur gör jag schabloner för Queen?', 'Schablon'],
    ['Var justerar jag bokstavsavståndet?', 'Avstånd'],
    ['Hur flyttar jag en bokstav?', 'Tecken'],
    ['Hur böjer jag strasstexten?', 'Böj'],
  ])('guides to manual tools for %s', (request, label) => {
    const guide = findGuide(request);
    expect(guide?.tool).toBe('alphabets');
    expect(guide?.steps).toContain(label);
  });
});
