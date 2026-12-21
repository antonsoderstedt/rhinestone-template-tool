import { expect, it } from 'vitest';
import { cleanRecipe } from '../studio2/atelierRecipes';
import { exportPieces, parsePieces, planRestore, withStyle } from '../studio2/atelierTransfer';
import type { Piece } from '../studio2/atelierCollection';

const p: Piece = {
  id: 'abc',
  type: 'design',
  recipe: cleanRecipe({ width: 90 }),
  album: 'Fickor',
  name: 'Min drake',
  saved: 123,
};
const items: Piece[] = [
  p,
  { ...p, type: 'profile', id: 'style', text: 'privat stil' },
  { ...p, type: 'reference', id: 'ref', image: 'data:image/png;base64,abc=' },
  { ...p, type: 'image', id: 'generated', text: 'privat text', image: 'data:image/png;base64,xyz=' },
];
const none = { image: false, profile: false, reference: false };
const all = { image: true, profile: true, reference: true };

it('excludes all private data by default and discards unrecognised keys', () => {
  const text = exportPieces([{ ...p, text: 'privat', image: items[2].image }, ...items.slice(1)], none);
  expect(text).not.toMatch(/privat|base64/);
  expect(parsePieces(text)).toEqual([{ ...p, text: '' }]);
});
it('restores into an empty collection, skips existing ids, replaces style only on explicit selection', () => {
  const source = parsePieces(exportPieces(items, all));
  expect(planRestore([], source, all).added).toHaveLength(4);
  expect(planRestore([p], source, none)).toEqual({ added: [], skipped: 1, replaceStyle: false });
  expect(planRestore(items, source, all)).toEqual({ added: [items[1]], skipped: 3, replaceStyle: true });
  expect(planRestore(items, source, { ...all, profile: false }).added).toHaveLength(0);
});
it('rejects broken, duplicate and external items as an entire batch', () => {
  const src = JSON.parse(exportPieces(items, all));
  for (const bad of [
    null,
    p,
    { ...p, id: 'wrong!', type: 'image' },
    { ...items[3], image: 'https://test.invalid/' },
    { ...p, id: 'b', recipe: { ...p.recipe, width: 9999 } },
    { ...p, id: 'style' },
  ]) {
    expect(() => parsePieces(JSON.stringify({ ...src, pieces: [p, bad] }))).toThrow();
  }
  expect(() => parsePieces('{}')).toThrow();
  expect(() => parsePieces('?!')).toThrow();
});
it('keeps the existing model, physical limits, pair and seed when applying a style', () => {
  const base = cleanRecipe({ kind: 'heart', ss: 'SS16', pair: true, budget: 104, seed: 87 });
  const next = withStyle(
    base,
    cleanRecipe({ style: 'tribal', hue: 'red', kind: 'dragon', width: 180, budget: 50 })
  );
  expect(next).toEqual({ ...base, style: 'tribal', hue: 'red' });
});
