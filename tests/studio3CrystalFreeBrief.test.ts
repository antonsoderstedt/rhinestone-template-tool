import { expect, it } from 'vitest';
import { interpret, manualDrawing, wantsDrawing, hues } from '../app/studio3/crystal/free/brief';
import { refine, respect, vary } from '../app/studio3/crystal/free/revise';
import { validateDrawing } from '../app/studio3/crystal/free/composeClient';
const request = 'Skapa ett eget mönster med slingor, stora fjärilar och små stjärnor på båda byxbenen';
const first = { drawing: manualDrawing(request, ['#fedcab']), seed: 62, settings: interpret(request) };
it('keeps creative requests separate from precise edit, help, lettering and image intents', () => {
  for (const p of [
    request,
    'Rita fritt',
    'Jag vill ha en mandala på ryggen',
    'Skapa en egen design med fjärilar längs fållen',
  ])
    expect(wantsDrawing(p, true)).toBe(true);
  for (const p of [
    'Hur följer jag sömmen?',
    'Skriv ”Skapa ett eget mönster”',
    'Skapa en ny AI-bild av en fjäril',
    'Gör den guld',
    'Gör ögonen blå',
  ])
    expect(wantsDrawing(p, true)).toBe(false);
});
it('preserves physical settings unless changed, respects absolute budgets and rejects impossible input', () => {
  const s = interpret('Jag har bara 2 000 SS6-stenar hemma. Båda byxbenen, glesare upp mot höfterna');
  expect(s).toMatchObject({
    sizes: ['SS6'],
    budget: 2000,
    total: true,
    target: 'legs',
    hand: 'both',
    fade: 'up',
  });
  expect(interpret('Max 800 nya stenar. 12,5 cm bred. SS6 och SS10', s)).toMatchObject({
    sizes: ['SS6', 'SS10'],
    budget: 800,
    total: false,
    width: 125,
    target: 'legs',
  });
  expect(() => interpret('Max 0 stenar')).toThrow();
  expect(() => interpret('Blanda SS99 och SS10')).toThrow();
  expect(interpret('Blanda svart HTV med silverkristaller')).toMatchObject({
    material: 'hybrid',
    foil: '#22212c',
  });
  expect(hues('virvlande vit våg med silver och lila')).toEqual(['#ecf3ff', '#9c74fd']);
});
it('can replace just one motif, keep the seed and apply follow-up constraints without a second AI', () => {
  const changed = refine(first, 'Ta bort fjärilarna och ersätt dem med små kors. Behåll resten.')!;
  expect(changed.seed).toBe(first.seed);
  expect(changed.drawing.parts.map((x) => x.kind)).toEqual(['flow', 'cross', 'star']);
  expect(changed.drawing.parts[0]).toEqual(first.drawing.parts[0]);
  expect(changed.drawing.parts[2]).toEqual(first.drawing.parts[2]);
  const right = refine(changed, 'Gör högra benet mer asymmetriskt')!;
  expect(right.settings).toMatchObject({ asym: true, hand: 'both' });
  const bounded = refine(right, 'Jag har bara 2 000 SS6-stenar hemma.')!;
  expect(bounded.settings).toMatchObject({ total: true, budget: 2000 });
  expect(bounded.drawing).toEqual(right.drawing);
  expect(refine(first, '20 % färre stenar', 750)?.settings.budget).toBe(600);
  expect(first.drawing.parts[1].kind).toBe('butterfly');
});
it('keeps requested marks and generates distinct, repeatable new arrangements instead of fixed looks', () => {
  const d = respect(manualDrawing('en slinga', []), request, []);
  expect(d.parts.map((p) => p.kind)).toEqual(['flow', 'butterfly', 'star']);
  const variants = Array.from({ length: 5 }, (_, i) =>
    validateDrawing(vary({ ...first, drawing: d }, i).drawing)
  );
  expect(new Set(variants.map((p) => JSON.stringify(p.parts))).size).toBe(5);
  expect(variants[3]).toEqual(vary({ ...first, drawing: d }, 3).drawing);
  expect(respect(d, 'utan fjärilar men med kors', []).parts.some((x) => x.kind === 'butterfly')).toBe(false);
});

it('distinguishes inventory from a numeric size, motif count and new-stone allowance', () => {
  const cap = interpret('Jag har bara 2 000 SS6 stenar hemma');
  expect(cap).toMatchObject({ total: true, budget: 2000, sizes: ['SS6'] });
  expect(interpret('Max 1800', cap)).toMatchObject({ total: true, budget: 1800 });
  expect(interpret('Max 300 nya stenar', cap)).toMatchObject({ total: false, budget: 300 });
  for (const prompt of ['Max 3 fjärilar', 'SS6 stenar', 'SS 10 stenar'])
    expect(interpret(prompt, cap).budget).toBe(2000);
  expect(interpret('På den vänstra bakfickan')).toMatchObject({
    target: 'pocket',
    side: 'back',
    hand: 'left',
  });
  expect(interpret('Ingen HTV').material).toBe('stone');
  expect(() => interpret('Inga stenar på vänster ben')).toThrow();
  expect(wantsDrawing('Jag vill ha 20 % färre stenar på detta lager', true)).toBe(false);
  expect(wantsDrawing('Skapa texten EGET MÖNSTER', true)).toBe(false);
  expect(refine(first, 'Lägg till en drake i guld')).toBeUndefined();
  const updated = refine(first, 'Lägg till kors utan fjärilar')!.drawing.parts;
  expect(updated.some((p) => p.kind === 'butterfly')).toBe(false);
  expect(updated.some((p) => p.kind === 'cross')).toBe(true);
});
it('keeps inventory totals separate from density and direction', () => {
  const s = interpret('Jag har bara 2 000 SS6-stenar hemma.');
  expect(interpret('Max 1800. Gör den extra tät.', s)).toMatchObject({ total: true, budget: 1800 });
  expect(interpret('Glesare längst ner', s).fade).toBe('down');
  expect(refine(first, '20 % färre stenar', 520)?.settings).toMatchObject({
    budget: 416,
    density: first.settings.density,
  });
});
it('edits two colors on their own motifs and honors two separate exclusions', () => {
  const { parts, palette } = refine(first, 'Gör stjärnorna blå och fjärilarna röda')!.drawing;
  const mapped = Object.fromEntries(parts.map((p) => [p.kind, palette[p.ink]]));
  expect(mapped).toMatchObject({ flow: '#fedcab', star: '#609bf9', butterfly: '#e52c50' });
  expect(refine(first, 'Inga fjärilar, inga stjärnor')?.drawing.parts.map((p) => p.kind)).toEqual(['flow']);
});

it('skiljer slinga från inga när jag anger sida', () => {
  expect(interpret('En svart slinga på båda byxbenen')).toMatchObject({ hand: 'both', target: 'legs' });
  expect(interpret('Slinga på höger ben').hand).toBe('right');
  expect(() => interpret('En slinga, inga stenar på högra benet')).toThrow(/Ange den sida/);
});
