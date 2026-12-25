import { it, expect } from 'vitest';
import { createProject, commit, historyOf, past, parseProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import {
  canvasOptions,
  composeSteps,
  explicitSteps,
  describeCanvas,
  selectedSteps,
  studioTask,
} from '../app/studio3/crystal/design';
const make = () => {
  const p = createProject();
  return { p, id: p.layers[0].id, scene: assemble(p) };
};

it('routes the six design requests before the generic commands, preserving literal artwork', () => {
  const cases = [
    ['Titta på min design och förbättra det som ser konstigt ut.', 'canvas'],
    ['Gör Catwomans ögon mer uttrycksfulla utan att ändra resten.', 'eyes'],
    ['Skapa ett lyxigt Y2K-mönster som slingrar sig längs båda byxbenen.', 'legs'],
    ['Analysera min Pinterest-referens och skapa något i samma stil.', 'style'],
    ['Designa om hela hoodien åt mig och ge mig fem helt olika kreativa förslag.', 'hoodie'],
    ['Kom ihåg min personliga designstil och använd den framöver.', 'memory'],
  ];
  for (const [input, kind] of cases) expect(studioTask(input)).toBe(kind);
  for (const input of [
    'Hur behåller jag ögonen i bilden?',
    'Skriv ”Byxben”',
    'Generera en bild av ett par ögon',
    'Visa fem varianter',
    'Gör den rosa',
  ])
    expect(studioTask(input)).toBeUndefined();
});
it('routes eye-specific colours to the two editable areas, and keeps quoted words literal', () => {
  for (const text of [
    'Ge henne blå ögon utan att ändra resten',
    'Måla ögonen gröna',
    'Byt ögonen till blå',
    'Bara ögonen i rosa',
    'Byt ögonfärg till grön',
    'Ändra ögonfärgen till rosa',
    'Ge kattögonen en blå färg',
    'Hur gör jag ögat blått?',
    'Hur gör jag pupillerna blå?',
    'Gör bara ”ögonen” blå',
    'Hur gör jag ”ögonen” blå?',
    'Byt ”ögonfärg” till grön',
  ])
    expect(studioTask(text)).toBe('eyes');
  for (const word of ['Ögon', 'Pinterest', 'Min stil']) {
    const command = 'Gör den rosa, sedan skriv ”' + word + '” i guld';
    expect(studioTask(command)).toBeUndefined();
    expect(explicitSteps(command)?.[1].edit.lettering).toBe(word);
  }
});
it('does not send private layer labels embedded in placement errors to vision', () => {
  const ctx = make();
  ctx.scene.errors = ['Testkund.png ryms inte'];
  expect(describeCanvas(ctx)).not.toContain('Testkund');
  expect(describeCanvas(ctx)).toContain('1 placeringsfel');
});
it('preserves chained commands across punctuation and rejects ambiguous repeated quantities', async () => {
  const context = make();
  for (const sep of [
    '; sedan ',
    '; sedan: ',
    ', sedan: ',
    ' och därefter, ',
    '\nsedan ',
    ';\n och därefter ',
    ' sen ',
  ]) {
    const prefix = 'Gör den rosa' + sep;
    const steps = explicitSteps(prefix + 'skriv ”Mamma” i guld')!;
    expect(steps[1].edit.lettering).toBe('Mamma');
    const q = await composeSteps(context, explicitSteps(prefix + 'lägg till en cirkel i guld')!);
    expect(q.p.layers.length).toBe(context.p.layers.length + 1);
    expect(q.p.layers.find((l) => l.id === context.id)?.color).toBe('#ff9ed4');
  }
  expect(() => explicitSteps('Gör den rosa; sedan skriv ”Mamma i guld')).toThrow(/citattecknen/);
  for (const extra of ['cirkel', 'stjärna']) {
    expect(() =>
      explicitSteps('Gör den rosa, sedan lägg till en stjärna i guld och en ' + extra + ' i lila')
    ).toThrow(/form per steg/);
  }
  expect(
    explicitSteps('Gör den rosa, sedan lägg till en stjärna i guld och lägg till en cirkel i lila')
  ).toHaveLength(3);
  const rotated = await composeSteps(
    context,
    explicitSteps('Gör den rosa, sedan rotera 15 grader och rotera 10 grader')!
  );
  expect(rotated.p.layers[0].rotation).toBe(25);
  for (const repeated of [
    'gör den 10 % mindre och 15 % färre stenar',
    'rotera 15 grader 10 grader',
    'max 100 och högst 60 stenar',
  ])
    expect(() => explicitSteps('Gör den rosa, sedan ' + repeated)).toThrow();
});
it('keeps separators inside literal text and image prompts', () => {
  expect(explicitSteps('Skriv ”Nu och sedan för alltid”')).toBeUndefined();
  expect(explicitSteps('Skriv ”Nu och sedan för alltid”, sedan flytta 5 mm upp')?.[0].edit.lettering).toBe(
    'Nu och sedan för alltid'
  );
  expect(explicitSteps('Generera en bild av en svan och sedan en sol')).toBeUndefined();
  expect(studioTask('Rita en ny AI-bild av två ögon i samma stil')).toBeUndefined();
  expect(studioTask('Granska min design')).toBe('canvas');
});
it('combines changes in one undo step and never saves a partially failed series', async () => {
  const ctx = make(),
    before = JSON.stringify(ctx.p);
  const first = explicitSteps('Gör den rosa, sedan flytta 5 mm upp och därefter rotera 10 grader')!;
  const q = await composeSteps(ctx, first);
  const layer = q.p.layers[0];
  expect(layer).toMatchObject({ color: '#ff9ed4', rotation: 10, y: ctx.p.layers[0].y - 5 });
  expect(past(commit(historyOf(ctx.p), q.p)).present).toEqual(ctx.p);
  expect(() => explicitSteps('Gör den rosa, sedan blablabla')).toThrow();
  await expect(composeSteps(ctx, explicitSteps('Gör den rosa, sedan flytta 500 mm upp')!)).rejects.toThrow();
  expect(JSON.stringify(ctx.p)).toBe(before);
});
it('binds vision choices to the original unlocked side and ignores invented ordinals or conflicts', async () => {
  const ctx = make();
  ctx.p.layers[1].locked = true;
  ctx.scene = assemble(ctx.p);
  const { choices } = canvasOptions(ctx, { words: 'pink', palette: ['#fa56d9'] });
  expect(choices.every((c) => c.step.id !== ctx.p.layers[1].id)).toBe(true);
  const alt = selectedSteps(choices, [0, -1, 100, 1, 1, 1.5, NaN]);
  expect(alt).toHaveLength(1);
  const q = await composeSteps(ctx, alt);
  expect(q.p.layers[0].color).toBe('#fa56d9');
  expect(q.p.layers[1]).toEqual(ctx.p.layers[1]);
  expect(assemble(parseProject(JSON.stringify(q.p))).errors).toEqual([]);
  expect(ctx.p.layers[0].color).not.toBe('#fa56d9');
});
