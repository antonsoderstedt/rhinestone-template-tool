import { describe, expect, it } from 'vitest';
import { generateArtwork } from '../app/editor/auto/defaultArtwork';
import { DEFAULT_EDITOR_STATE } from '../app/editor/EditorState';
import { autoInventory } from '../app/editor/auto/inventory';
import { autoPairs, autoSingles } from '../src/lib/rhinestone-engine/project/projectFormat';
import { assertStock, usesStock } from '../src/lib/rhinestone-engine/artwork/stockPolicy';
import type { StoneSizeId } from '../src/lib/rhinestone-engine/types';

const stock = (...ids: StoneSizeId[]) => ids.map(stoneSize => ({stoneSize}));

describe('stock after composing the protected rows', () => {
  it.each(autoSingles)('keeps only %s despite a stale pair in the editor', (size) => {
    for (const autoPair of autoPairs) {
      const inventory = autoInventory({autoPolicy:size, autoPair});
      expect(usesStock(inventory, stock(size, size))).toBe(true);
      for (const wrong of autoSingles.filter(id => id !== size)) {
        expect(() => assertStock(inventory, stock(size,wrong))).toThrow('SIZE_UNAVAILABLE');
      }
    }
  });

  it.each(autoPairs)('checks both sizes in %s after the final swap', (autoPair) => {
    const required = autoInventory({autoPolicy:'both', autoPair});
    const free = {...required,mode:'auto' as const};
    const [a,b]=required.pair;
    expect(() => assertStock(required,stock(a,b,a))).not.toThrow();
    for (const id of required.pair) {
      expect(() => assertStock(required,stock(id,id))).toThrow('BOTH_SIZES_UNAVAILABLE');
      expect(usesStock(free,stock(id,id))).toBe(true);
    }
    const third = autoSingles.find(id => id !== a && id !== b)!;
    expect(usesStock(required,stock(a,b,third))).toBe(false);
    expect(usesStock(free,stock(third))).toBe(false);
    expect(() => assertStock(required,[])).toThrow('BOTH_SIZES_UNAVAILABLE');
    expect(() => assertStock(free,[])).toThrow('SIZE_UNAVAILABLE');
  });
});

it('switches the same source between single size and mandatory pair, rejecting a missing pair', async()=>{
  const tool={...DEFAULT_EDITOR_STATE.svgTool, autoRows:'protected' as const, artworkPlacement:'balanced' as const,
    autoPair:'SS16+SS20' as const, targetWidthMm:42,
    uploadedSvgText:'<svg viewBox="0 0 80 50"><path fill="#123456" d="M0 25L35 0L80 25L35 50Z"/></svg>'};
  const single={...tool,autoPolicy:'SS6' as const};
  const pair={...tool,autoPolicy:'both' as const};
  const original=await generateArtwork(single);
  expect(new Set(original.template.stones.map(s=>s.stoneSize))).toEqual(new Set(['SS6']));
  const mixed=await generateArtwork(pair);
  expect(new Set(mixed.template.stones.map(s=>s.stoneSize))).toEqual(new Set(['SS16','SS20']));
  await expect(generateArtwork({...pair,targetWidthMm:4})).rejects.toThrow('BOTH_SIZES_UNAVAILABLE');
  expect((await generateArtwork(single)).template.stones).toEqual(original.template.stones);
},15000);
