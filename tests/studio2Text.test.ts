import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function editor() {
  const sources = ['mount', 'fonts'].map((name) => readFileSync('studio2/' + name + '.js', 'utf8'));
  return runInNewContext(sources[0] + '\nconst stoneFonts=studioAlphabet();\n' + sources[1] +
    '\n;({stoneFonts,stoneGlyph,rawWord4,captureTextLayouts20,textResourceError20,hasSavedText20})', {
    window: { parent: {} }, document: { documentElement: { dataset: {} }, addEventListener() {} },
    sizes: { SS6: 2.54 }, palette: ['#ffcc11'], atob, btoa, structuredClone, rad: (degrees: number) => degrees * Math.PI / 180,
  });
}
const sample = { type: 'text', font: 'otf-test', text: 'TÅ', ss: 'SS6', tracking: 1, gap: 0.84, arc: 0 };

describe('Studio portable text', () => {
  it('decodes the built-in T at the declared pitch and supports the Nordic alphabet', () => {
    const e = editor();
    expect(e.stoneGlyph('studio-block', 'T').ps.slice(0, 5).map(([x]: number[]) => x)).toEqual([0,1,2,3,4]);
    const raw = e.rawWord4({ ...sample, text: 'NOVA ÅÄÖ 2026', font: 'studio-block' });
    expect(raw.missing).toEqual([]);
    expect(raw.w).toBeLessThan(400);
    expect(raw.h).toBeLessThan(50);
  });

  it('keeps exact original stone locations without the alphabet and after a font replacement', () => {
    const e = editor();
    e.stoneFonts[sample.font] = structuredClone(e.stoneFonts['studio-block']);
    const portable = { ...sample };
    const original = e.rawWord4(sample);
    e.captureTextLayouts20([portable]);
    const saved = JSON.parse(JSON.stringify(portable));
    expect(saved.stoneLayout).toBeDefined();
    e.stoneFonts[sample.font].g.T = e.stoneFonts[sample.font].g.O;
    expect(editor().rawWord4(saved)).toEqual(original);
    expect(editor().textResourceError20([saved])).toBeFalsy();
    expect(editor().textResourceError20([sample])).toBeTruthy();
    expect(editor().textResourceError20([{ ...saved, text: 'Changes' }])).toBeTruthy();
    expect(editor().textResourceError20([{ ...sample, font: 'Strass' }])).toBeFalsy();
    const altered = editor();
    altered.stoneFonts[sample.font] = structuredClone(e.stoneFonts[sample.font]);
    expect(altered.rawWord4(saved)).toEqual(original);
    expect(altered.rawWord4(sample)).not.toEqual(original);
    saved.stoneLayout.raw.ps[0][0] = 'invalid';
    expect(editor().hasSavedText20(saved)).toBe(false);
  });
});
