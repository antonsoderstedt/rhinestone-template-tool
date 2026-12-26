import { assess, recommend, widthChoices } from '../app/studio3/ideas/recommend';
import { expect, it, vi } from 'vitest';
import {
  plan,
  exact,
  imageSettings,
  variants,
  drawRecipe,
  library,
  search,
  loadBundle,
  localCall,
  rasterItem,
} from '../app/studio3/ideas/ideas';

it('preserves lettering and creates distinct editable layers', () => {
  for (const prompt of ['Habibi i fet stil', 'en text där det står Habibi i ett bold typsnitt']) {
    expect(plan(prompt)).toMatchObject([{ text: 'Habibi' }]);
    expect(plan(prompt)[0].recipe).toBeUndefined();
  }
  expect(plan('En fjäril med texten ”O’Connor” under, 14 cm SS6')).toMatchObject([
    { recipe: { kind: 'butterfly', width: 140, ss: 'SS6' } },
    { text: 'O’Connor' },
  ]);
  expect(plan('Skriv ”FJÄRIL” i rosa')).toHaveLength(1);
  expect(plan('En stjärna och en rosett').map((a) => a.recipe?.kind)).toEqual(['star', 'bow']);
});
it('places pairs once, enforces explicit settings and interprets edits', () => {
  expect(plan('två fjärilar på bakfickorna')[0]).toMatchObject({
    placement: 'pair',
    recipe: { pair: false, kind: 'butterfly' },
  });
  expect(plan('byt stjärnor mot hjärtan', 'Stjärna 1')[0].recipe?.kind).toBe('heart');
  expect(plan('byt stjärnor mot hjärtan', 'Fjäril')[0].recipe).toMatchObject({
    kind: 'butterfly',
    decoration: 'hearts',
  });
  expect(plan('röd rosett på vänster ficka, 10 cm', '', { kind: 'dragon', hue: 'pink' })[0]).toMatchObject({
    placement: 'left',
    recipe: { kind: 'bow', hue: 'red', width: 100 },
  });
  expect(plan('gör den blå', 'Fjäril')[0].recipe?.hue).toBe('blue');
  expect(plan('två fjärilar med hjärtan')[0].recipe?.decoration).toBe('hearts');
  expect(() => plan('ett hjärta 41 cm')).toThrow(/220/);
  expect(() => plan('en kamel med vingar')).toThrow(/bild/i);
  expect(() => plan('en kamel med texten ”LUNA”')).toThrow(/bild/i);
  expect(() => plan('text ' + 'a'.repeat(65))).toThrow(/64/);
});
it('uses the selected recipe without losing existing geometry settings', () => {
  const r = plan('Fjäril i tribal, 12 cm, SS10')[0].recipe!;
  expect(plan('Byt stjärnor mot hjärtan', 'Fjäril', {}, r)[0].recipe).toMatchObject({
    ...r,
    decoration: 'hearts',
  });
  expect(() => plan('en kamel', 'Fjäril', { kind: 'star' })).toThrow(/bild/i);
  expect(exact('Luna i fjärilslandet', 180, 'SS10')).toMatchObject({
    text: 'Luna i fjärilslandet',
    width: 180,
    ss: 'SS10',
  });
  expect(() => exact('   ')).toThrow();
  expect(() => exact('Luna', -2)).toThrow();
});
it('uses real engine designs and all variants remain deterministic', () => {
  const input = plan('två fjärilar på bakfickorna');
  const options = variants(input);
  expect(options.length).toBeGreaterThan(1);
  expect(options).toEqual(variants(input));
  expect(new Set(options.map((v) => JSON.stringify(drawRecipe(v[0].recipe!).dots))).size).toBe(options.length);
  expect(search(library, 'fjaril').length).toBeGreaterThan(1);
  expect(search(library, 'bakficka').length).toBeGreaterThan(1);
  expect(search(library, 'ballonghund').length).toBeGreaterThan(0);
  for (const entry of library) {
    const item = entry.create();
    const drawn = item.recipe ? drawRecipe(item.recipe) : item;
    expect(drawn.dots?.length, entry.name).toBeGreaterThan(0);
    expect(
      drawn.dots!.every((p) => p.d > 0 && p.x >= 0 && p.y >= 0),
      entry.name,
    ).toBe(true);
  }
});
it('preserves private hole diameters, expands tight centres and rejects invalid styles', () => {
  function load(last = 0) {
    const data = btoa(String.fromCharCode(100, 0, 0, 110, 0, 0, 0, 0, 144, 1, 0, 110, 0, 0, last, 0));
    return loadBundle({
      version: 1,
      designs: [
        {
          id: 'abc',
          title: 'Puppy',
          source: 'file',
          category: 'Animal',
          count: 2,
          styles: [[null, 'SS10', 3.3]],
          data,
        },
      ],
    })[0].create();
  }
  const i = load();
  expect(i.dots![0].x).toBeCloseTo(1.65);
  expect(i.dots![1].d).toBe(3.3);
  expect(i.dots![1].x - i.dots![0].x).toBeGreaterThan(3.8);
  expect(() => load(1)).toThrow();
});
it('converts local image data to stone centres', () => {
  const rgba = new Uint8Array(32 * 32 * 4).fill(255);
  for (let i = 0; i < 512; i++) rgba.fill(0, i * 4, i * 4 + 3);
  const item = rasterItem({ widthPx: 32, heightPx: 32, rgba }, 'Test', 95, 'SS6');
  expect(item.dots!.length).toBeGreaterThan(10);
  expect(item.width).toBeLessThanOrEqual(95.1);
  const second = rasterItem({ widthPx: 32, heightPx: 32, rgba }, 'Test', 95, 'SS6', 90, true);
  expect(second.dots!.length).toBeGreaterThan(10);
  expect(() => rasterItem({ widthPx: 32, heightPx: 32, rgba: rgba.fill(255) }, 'Test', 95, 'SS6')).toThrow(
    /stenar/,
  );
});
it('keeps portrait proportions and hole margins in both modes', () => {
  const rgba = new Uint8Array(64 * 84 * 4).fill(255);
  for (let y = 5; y < 79; y++)
    for (let x = 4; x < 60; x++) {
      if (x !== 32) rgba.fill(0, (y * 64 + x) * 4, (y * 64 + x) * 4 + 3);
    }
  const modes = ([false, true, 'detail'] as const).map((contour) =>
    rasterItem({ widthPx: 64, heightPx: 84, rgba }, 'Portrait', 270, 'SS6', 165, false, contour),
  );
  expect(modes[1].dots!.length).toBeLessThan(modes[0].dots!.length);
  for (const m of modes) {
    expect(m.height! / m.width!).toBeCloseTo(74 / 56, 1);
    expect(m.dots!.every((d) => d.x >= d.d / 2 - 1e-7 && d.y >= d.d / 2 - 1e-7)).toBe(true);
    expect(m.width).toBeLessThanOrEqual(270.01);
  }
});
it('never calls an external host and disables redirects for the local bridge', async () => {
  const mock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: true }) });
  vi.stubGlobal('fetch', mock);
  vi.stubGlobal('location', { hostname: 'example.com' });
  try {
    const signal = new AbortController().signal;
    await expect(localCall('status', signal)).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
    vi.stubGlobal('location', { hostname: 'localhost' });
    await expect(localCall('status', signal)).resolves.toMatchObject({ text: true });
    expect(mock).toHaveBeenCalledWith(
      '/_atelier/status',
      expect.objectContaining({ redirect: 'error', mode: 'same-origin', credentials: 'omit', signal }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

it('compares one sheet and more detailed sizing with the available garment placement', () => {
  const rgba = new Uint8Array(640 * 834 * 4).fill(255);
  for (let x = 20; x < 620; x += 12)
    for (let y = 20; y < 810; y++) {
      const i = (640 * y + x) * 4;
      rgba.fill(0, i, i + 3);
    }
  const info = assess({ widthPx: 640, heightPx: 834, rgba }, 145, false);
  const narrow = recommend(info, 'SS6', { width: 100, height: 89, label: 'Ficka' });
  expect(narrow.sheet).toBe(210);
  expect(narrow.large).toBeGreaterThan(narrow.sheet);
  expect(narrow.fit).toBe(68);
  expect(narrow.suggested).toBe(narrow.fit);
  expect(widthChoices(narrow)).toHaveLength(3);
  expect(widthChoices(narrow).every(v=>v<=68 && v/info.aspect<=89)).toBe(true);
  expect(widthChoices({...narrow,fit:40})).toEqual([40]);
  expect(widthChoices({...narrow,fit:39})).toEqual([]);
  expect(narrow.fine).toBe(true);
  const wide = recommend(info, 'SS6', { width: 360, height: 470, label: 'Rygg' });
  expect(wide.suggested).toBeGreaterThan(narrow.sheet);
  expect(wide.suggested).toBeLessThanOrEqual(360);
  expect(widthChoices(wide)).toContain(360);
  expect(widthChoices(wide)).toContain(wide.sheet);
});
it('never carries pair count into a new single motif or substitutes an edit for an unknown object', () => {
  const pair = { ...plan('Fjäril')[0].recipe!, pair: true };
  expect(plan('En stjärna', 'Fjäril', {}, pair)[0].placement).not.toBe('pair');
  expect(() => plan('Lägg till en kanin', 'Fjäril', {}, pair)).toThrow();
  expect(plan('gör den blå', 'Fjäril', {}, pair)[0].placement).toBe('pair');
});

it('retains requested image settings and avoids a default 300-stone limit', () => {
  expect(imageSettings('En katt med vingar, 36 cm, SS10, max 5 000 stenar')).toEqual({
    width: 360,
    ss: 'SS10',
    budget: 5000,
  });
  expect(imageSettings('En örn')).toEqual({ ss: 'SS6' });
  expect(() => imageSettings('En katt på 1500 mm')).toThrow();
  const image = { widthPx: 24, heightPx: 24, rgba: new Uint8ClampedArray(24 * 24 * 4) };
  for (let i = 3; i < image.rgba.length; i += 4) image.rgba[i] = 255;
  expect(rasterItem(image, 'Test', 135, 'SS6').dots!.length).toBeGreaterThan(300);
  expect(rasterItem(image, 'Test', 135, 'SS6', 165, false, 'detail', 180).dots).toHaveLength(180);
});

it('labels an adapted copy when overlapping holes would require unreasonable expansion', () => {
  const data = btoa(
    String.fromCharCode(...[0, 1, 410, 820].flatMap((x) => [x & 255, x >> 8, 0, 110, 0, 0, 0, 0])),
  );
  const row = { id: 'abc', title: 'Pocket', category: 'Pocket', count: 4, styles: [[null, 'SS10', 3.3]], data };
  const entries = loadBundle({ version: 1, designs: [row] });
  const copy = entries[0].create();
  expect(copy.review).toMatchObject({ omitted: 1, total: 4 });
  expect(copy.dots!.length).toBe(3);
  expect(copy.dots!.every((p) => p.d === 3.3)).toBe(true);
  expect(row.count).toBe(4);
  expect(() =>
    loadBundle({ version: 1, designs: [{ ...row, styles: [[null, 'SS20', 36]] }] })[0].create(),
  ).toThrow(/diameter/i);
  expect(search(entries, 'bakficka')).toHaveLength(1);
});
