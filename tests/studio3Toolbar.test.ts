import './studio3FamilyPack';
import { describe, it, expect } from 'vitest';
import {
  alter,
  layerBase,
  add,
  parseProject,
  createProject,
  type Project,
  shape,
} from '../app/studio3/project';
import {
  familyDesign,
  familyId,
  withSportExtra,
  sportExtra,
  familyFaces,
} from '../app/studio3/alphabets/families';
import { initialDesign } from '../app/studio3/alphabets/data';
import { stencilPlan } from '../app/studio3/alphabets/stencils';
import { editLetters, placeLetters, planLetters } from '../app/studio3/alphabets/build';
import { seamProposal } from '../app/studio3/alphabets/wordModel';
import { groupFaces, searchFamilies } from '../app/studio3/lettering/group';
import { applyEdit } from '../app/studio3/toolbar/edits';
import { toolbarItems } from '../app/studio3/toolbar/items';
import { editDrawing, makeDrawing, type Pen } from '../app/studio3/drawing/model';
import { assemble } from '../app/studio3/scene';

const blank = (): Project => ({
  ...createProject(),
  layers: [],
  garment: { model: 'boxy', tone: '#333344', size: 'XL', side: 'back' },
});
const reopen = (p: Project) => parseProject(JSON.stringify(p));
const duo = () => familyDesign({ ...initialDesign, word: 'LOVE' }, 'sport-duo');
const pen: Pen = {
  style: 'smooth',
  tool: 'line',
  ss: 'SS6',
  color: '#eeeeff',
  extra: 0,
  pair: false,
  erase: false,
  radius: 6,
};

describe('Studio 3 · contextual editing', () => {
  it('sorts styles within their original family and searches by family and variant', () => {
    const groups = groupFaces([
      { id: 'j', name: 'Saga-Bold-Italic', family: 'Saga' },
      { id: 'k', name: 'Saga Regular', family: 'Saga' },
      { id: 'l', name: 'Saga Regular', family: 'Saga', source: 'another' },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].variants.map((v) => v.label)).toEqual(['Regular', 'Bold Italic']);
    expect(searchFamilies(groups, 'italic saga')).toEqual([groups[0]]);
  });
  it('identifies offline projects with a custom Sport reference gap without adopting older Queen joins', () => {
    for (const face of familyFaces.filter((f) => f.id !== 'queen')) {
      for (const extra of [0, 2.5, 5, 15]) {
        const d = withSportExtra(familyDesign({ ...initialDesign, word: 'MA' }, face.id), extra);
        const reopened = JSON.parse(
          JSON.stringify({ ...d, kerning: { ...d.kerning, tracking: d.tracking } })
        );
        expect(familyId(reopened)).toBe(face.id);
        expect(sportExtra(reopened)).toBe(extra);
        expect(sportExtra(withSportExtra(reopened, 8))).toBe(8);
      }
    }
    const q = familyDesign({ ...initialDesign, word: 'Ha' }, 'queen');
    expect(familyId({ ...q, kerning: { ...q.kerning!, joins: undefined } })).toBeUndefined();
    expect(
      familyId({ ...q, kerning: { ...q.kerning!, pairs: { ...q.kerning!.pairs, Ha: 17 } } })
    ).toBeUndefined();
  });
  it.each(['Abba', 'MAMMA', 'Victoria'])('cuts only one card per repeated glyph in %s', async (word) => {
    const plan = await stencilPlan(familyDesign({ ...initialDesign, word }, 'queen'));
    expect(Array.from(plan.unique.keys()).filter((k) => !k.startsWith('Skarv-'))).toHaveLength(
      new Set(word).size
    );
  });
  it('keeps nudge, size and colours after changing the base to rim colour, reopening and switching styles', async () => {
    const d = { ...duo(), pairs: [2, -2], factor: 1.1 };
    const first = await placeLetters(blank(), undefined, d, await planLetters(d));
    const before = first.project.layers[0];
    const rim = before.dots!.map((dot) => dot.color === '#8253e4');
    expect(rim).toContain(true);
    expect(rim).toContain(false);
    const old = reopen(first.project);
    for (const dot of old.layers[0].dots!) delete dot.fixedColor;
    const mono = await applyEdit(old, [before.id], { kind: 'paint', color: '#8253e4' });
    const pink = await applyEdit(reopen(mono.project), [before.id], { kind: 'paint', color: '#ff99aa' });
    expect(pink.project.layers[0].dots!.map((p) => p.color)).toEqual(
      rim.map((c) => (c ? '#8253e4' : '#ff99aa'))
    );
    const next = editLetters(d, familyDesign(d, 'sport-filled'));
    expect(next.pairs).toEqual([2, -2]);
    expect(next.factor).toBe(d.factor);
    const result = await applyEdit(first.project, [before.id], { kind: 'letters', design: next });
    expect(result.project.layers[0].width).toBeCloseTo(before.width, 5);
    expect(before.letterDesign).toEqual(d);
  });
  it('preserves a saved seam when changing the gap', async () => {
    const p = blank();
    const design = { ...duo(), word: 'MAX' };
    const plan = await planLetters(design);
    if (plan.kind !== 'cards') throw Error('Expected alphabet');
    const position = (await placeLetters(p, undefined, design, plan)).project.layers[0];
    const { p: placed, blocked } = seamProposal(
      { p, id: '', design, parts: plan.parts, dots: plan.dots },
      {
        guide: [
          { x: -125, y: 0 },
          { x: 0, y: 21 },
          { x: 125, y: 0 },
        ],
        offset: 0,
        start: 0,
        reverse: false,
        tilt: 40,
        anchor: 'middle',
      },
      position
    );
    expect(blocked).toBeFalsy();
    const saved = reopen(placed),
      l = saved.layers[0];
    expect(toolbarItems([l]).map((i) => i.key)).not.toContain('bend');
    const after = await applyEdit(saved, [l.id], {
      kind: 'letters',
      design: withSportExtra(l.letterDesign!, 7),
    });
    expect(reopen(after.project).layers[0].letterDesign?.seam?.guide).toHaveLength(3);
  });
  it('keeps straight lines in double rows on reopening the drawing', () => {
    const p = blank();
    const { face } = assemble(p);
    const result = makeDrawing(assemble(p), pen, [
      { x: face.x - 40, y: face.y },
      { x: face.x + 40, y: face.y },
    ]);
    expect(result.layer?.kind).toBe('stroke');
    const project = add(p, [{ ...result.layer!, style: 'double' }]);
    const scene = assemble(project);
    const reopened = editDrawing(pen, project.layers[0]);
    expect(toolbarItems([], reopened).map((i) => i.key)).not.toContain('brush');
    const next = makeDrawing(scene, reopened, reopened.draft!.points);
    expect(next.layer?.style).toBe('double');
    expect(next.dots).toHaveLength(scene.entries[0].dots.length);
  });
  it('moves only the last checked member while preserving the group for the next selection', async () => {
    const p = add(
      blank(),
      [0, 60].map((x) => layerBase('shape', 'Form', { x, y: 240, width: 40, rings: [shape('heart')] }))
    );
    const ids = p.layers.map((l) => l.id);
    const grouped = (await applyEdit(p, ids, { kind: 'arrange', action: { type: 'group' } })).project;
    const updated = await applyEdit(grouped, [ids[0]], { kind: 'style', patch: { x: 10, y: 249 } });
    expect(updated.project.layers.map((l) => [l.x, l.y])).toEqual([
      [10, 249],
      [60, 240],
    ]);
    expect(alter(updated.project, ids[0], { x: 20 }).layers.map((l) => l.x)).toEqual([20, 70]);
  });
  it('offers appropriate controls and moves several layers in one change without mutating the source', async () => {
    const p = add(
      blank(),
      [0, 60].map((x) => layerBase('shape', 'Form', { x, y: 240, width: 40, rings: [shape('heart')] }))
    );
    const ids = p.layers.map((l) => l.id);
    expect(toolbarItems(p.layers).map((i) => i.key)).toContain('align');
    expect(toolbarItems([p.layers[0]]).map((i) => i.key)).toContain('material');
    expect(toolbarItems([])).toEqual([]);
    const next = await applyEdit(p, ids, { kind: 'arrange', action: { type: 'shift', x: 12, y: 5 } });
    expect(p.layers.map((l) => l.x)).toEqual([0, 60]);
    expect(next.project.layers.map((l) => l.x)).toEqual([12, 72]);
  });
});
