import { describe, it, expect, vi, afterEach } from 'vitest';
import { checkLetterSource } from '../app/lib/letterAvailability';
import { defaultSvgAlphabetGlyphLoader, clearSvgAlphabetGlyphCacheForTests } from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetLoader';

afterEach(() => {
  vi.unstubAllGlobals();
  clearSvgAlphabetGlyphCacheForTests();
});

describe('letter file availability', () => {
  it('distinguishes a partial word from an absent package', async () => {
    const loader = { loadGlyphSvg: async (_id: string, c: string) => c === 'A' ? '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="2"/></svg>' : null };
    expect(await checkLetterSource('svg-alphabet', 'scoreboard-block', 'SS10', 'AB', loader)).toMatchObject({ stones: 1, missing: ['B'] });
    expect(await checkLetterSource('svg-alphabet', 'scoreboard-block', 'SS10', 'B', loader)).toMatchObject({ stones: 0 });
  });
  it('uses the size-specific private JSON on static hosting and never accepts HTML as a glyph', async () => {
    vi.stubGlobal('window', {});
    const fetch = vi.fn(async (url: string) => url.endsWith('/old-english-gothic-SS6.json')
      ? Response.json({ A: '<svg></svg>' }) : new Response('<html></html>'));
    vi.stubGlobal('fetch', fetch);
    expect(await defaultSvgAlphabetGlyphLoader.loadGlyphSvg('old-english-gothic', 'A', 'SS6')).toBe('<svg></svg>');
    expect(await defaultSvgAlphabetGlyphLoader.loadGlyphSvg('old-english-gothic', 'A', 'SS10')).toBeNull();
    expect(await defaultSvgAlphabetGlyphLoader.loadGlyphSvg('old-english-gothic', 'Z', 'SS6')).toBeNull();
  });
});
