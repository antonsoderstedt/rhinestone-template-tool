import { expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { createPapercraft, PAGE_PRESETS, shapes } from '../src/lib/papercraft-engine';
import { buildPaperKit } from '../app/papercraft/paperKit';

it('separates full scale paper cutting, scoring, assembly and SS6 registration without changing the model', () => {
  const run = createPapercraft({
    mesh: shapes.icosahedron(60),
    page: { ...PAGE_PRESETS.a4, marginMm: 10, gapMm: 3 },
  });
  const before = structuredClone(run);
  const result = buildPaperKit(run, 'Test');
  expect(run).toEqual(before);
  const raw = unzipSync(result.data as Uint8Array);
  const read = (name: string) => strFromU8(raw[name]);
  expect(read('kontroll-100mm.svg')).toContain('width="100" height="100"');
  expect(read('montering.pdf')).toMatch(/^%PDF/);
  let count = 0;
  for (const [index] of run.layout.pages.entries()) {
    const base = 'sida-' + (index + 1) + '/';
    const cut = read(base + 'skar.svg'),
      score = read(base + 'vik.svg');
    expect(cut).toContain('<path');
    expect(cut.split('id="score"')[1]).not.toContain('<path');
    expect(score.split('id="score"')[0]).not.toContain('<path');
    expect(cut + score).not.toContain('<circle');
    const overlay = read(base + 'passmall-ej-skarfil.svg');
    const circles = (text: string) =>
      [...text.matchAll(/cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)]
        .map((m) =>
          m
            .slice(1)
            .map((n) => Number(n).toFixed(3))
            .join(','),
        )
        .sort();
    const points = Object.keys(raw)
      .filter((name) => name.startsWith(base + 'flock/'))
      .flatMap((name) => {
        const sheet = read(name);
        expect(sheet).not.toContain('<path');
        return circles(sheet);
      });
    expect(points.sort()).toEqual(circles(overlay));
    count += points.length;
  }
  expect(count).toBe(20);
});
