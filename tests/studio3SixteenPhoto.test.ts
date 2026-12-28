import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { bounds } from '../app/studio3/project';
import { makeText } from '../app/studio3/lettering';
import { fonts } from '../app/studio3/lettering/fonts';
import { compareFonts, outlineSample, photoSample } from '../app/studio3/lettering/match';

const word = 'Habibi';
const ids = Object.keys(fonts);
const signal = new AbortController().signal;

// Draw the local editable outlines as a synthetic photo, then introduce a
// displacement, an overexposed stripe, clipping, or a muted dark/light pair.
async function reference(kind: 'clean' | 'fold' | 'glare' | 'crop' | 'faint') {
  const { rings } = await makeText(word, 160, 'pacifico');
  const { w, h, x, y } = bounds(rings!.flat());
  const d = rings!
    .map(
      (r) =>
        'M' +
        r.map((p) => [p.x, p.y + (kind === 'fold' ? Math.sin(p.x / 12) * 4 : 0)].join(',')).join(' ') +
        'Z'
    )
    .join('');
  const width = kind === 'crop' ? w * 0.78 : w + 22;
  const viewBox = [x - width / 2, y - h / 2 - 7, width, h + 14].join(' ');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="670" height="300" viewBox="' +
    viewBox +
    '">' +
    '<rect x="-200" y="-150" width="400" height="300" fill="white"/>' +
    '<path fill-rule="evenodd" fill="' +
    (kind === 'faint' ? '#ededed' : '#111') +
    '" d="' +
    d +
    '"/>' +
    (kind === 'glare'
      ? '<rect fill="white" x="-19" y="-150" width="38" height="300" transform="rotate(15)"/>'
      : '') +
    '</svg>';
  const { info, data } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return photoSample({ widthPx: info.width, heightPx: info.height, rgba: new Uint8ClampedArray(data) });
}

describe('Photo font suggestions are never an automatic replacement', () => {
  it('can distinguish a clear reference from an unknown family with three alternatives', async () => {
    const photo = await reference('clean');
    const known = await compareFonts(photo, word, ids, signal);
    expect(known.best[0].id).toBe('pacifico');
    expect(known.advice.uncertain).toBe(false);
    const unknown = await compareFonts(
      photo,
      word,
      ids.filter((id) => id !== 'pacifico'),
      signal
    );
    expect(unknown.advice.uncertain).toBe(true);
    expect(unknown.advice.message).toMatch(/saknas|liknande|säkert/);
    expect(new Set(unknown.best.map((f) => f.id)).size).toBe(3);
  });
  it.each(['fold', 'glare', 'crop', 'faint'] as const)('explains uncertainty for %s', async (kind) => {
    const data = await reference(kind);
    const before = data.ink.slice();
    const result = await compareFonts(data, word, ids, signal);
    expect(result.best).toHaveLength(3);
    expect(result.advice.uncertain).toBe(true);
    expect(result.advice.message.length).toBeGreaterThan(30);
    if (kind === 'crop') expect(result.advice.message).toMatch(/kant/);
    if (kind === 'faint') expect(result.advice.message).toMatch(/kontrast/);
    expect(result.best.every((f, i) => f.rings.length && (!i || result.best[i - 1].score >= f.score))).toBe(
      true
    );
    expect(data.ink).toEqual(before);
  });
  it('does not elevate a lone comparison, repeated candidate or isolated glyph into identification', async () => {
    const data = outlineSample((await makeText('O', 120, 'archivo-black')).rings!);
    const one = await compareFonts(data, 'O', ['archivo-black', 'archivo-black'], signal);
    expect(one.checked).toBe(1);
    expect(one.advice.uncertain).toBe(true);
    const short = await compareFonts(data, 'O', ids, signal);
    expect(short.advice.uncertain).toBe(true);
    expect(short.advice.message).toContain('bokstäver');
  });
});
