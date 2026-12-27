import * as opentype from 'opentype.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withBasePath } from '../src/lib/rhinestone-engine/deploy/basePath';
import {
  clearRhinestoneFontCacheForTests, listCachedRhinestoneFontIds, loadRhinestoneFont,
} from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontLoader';
import {
  clearSvgAlphabetGlyphCacheForTests, defaultSvgAlphabetGlyphLoader,
} from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetLoader';

// Exercise the real parser without reading or distributing a private font.
const fontBytes = new opentype.Font({
  familyName: 'Fixture', styleName: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200,
  glyphs: [
    new opentype.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 500, path: new opentype.Path() }),
    new opentype.Glyph({ name: 'A', unicode: 65, advanceWidth: 600, path: new opentype.Path() }),
  ],
}).toArrayBuffer();
const svg = '<svg><circle cx="5" cy="5" r="2"/></svg>';
const loadGlyph = (character = 'A') => defaultSvgAlphabetGlyphLoader.loadGlyphSvg('cheer-block', character, 'SS6');
const offline = new TypeError('Offline');

beforeEach(() => {
  vi.stubGlobal('window', {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  clearRhinestoneFontCacheForTests();
  clearSvgAlphabetGlyphCacheForTests();
});

describe('offline rhinestone fonts', () => {
  it('shares the size-specific OTF when the API rejects, keeping different sizes separate', async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('/api/')) throw offline;
      return new Response(fontBytes);
    });
    vi.stubGlobal('fetch', fetch);
    const [first, second] = await Promise.all([loadRhinestoneFont('cheer-block', 'SS6'), loadRhinestoneFont('cheer-block', 'SS6')]);
    expect(first.font.charToGlyphIndex('A')).toBe(1);
    expect(second).toBe(first);
    expect(await loadRhinestoneFont('cheer-block', 'SS6')).toBe(first);
    expect(await loadRhinestoneFont('cheer-block', 'SS10')).not.toBe(first);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/rhinestone-fonts/cheer-block?size=SS6', '/font-library/rhinestone/cheer-block-SS6.otf',
      '/api/rhinestone-fonts/cheer-block?size=SS10', '/font-library/rhinestone/cheer-block-SS10.otf',
    ].map(withBasePath));
    expect(listCachedRhinestoneFontIds()).toEqual(['cheer-block']);
  });

  it('continues past an HTML page and an unavailable size file to the generic OTF', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('<html>Static site</html>'))
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce(new Response(fontBytes));
    vi.stubGlobal('fetch', fetch);
    const loaded = await loadRhinestoneFont('trw-clean-stone');
    expect(loaded.font.charToGlyphIndex('A')).toBe(1);
    expect(fetch).toHaveBeenLastCalledWith(withBasePath('/font-library/rhinestone/trw-clean-stone-any.otf'));
  });

  it('retries a failed font on the next request and keeps a successful API response', async () => {
    const fetch = vi.fn().mockRejectedValue(offline);
    vi.stubGlobal('fetch', fetch);
    await expect(loadRhinestoneFont('cheer-block', 'SS6')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(listCachedRhinestoneFontIds()).toEqual([]);
    fetch.mockResolvedValueOnce(new Response(fontBytes));
    const loaded = await loadRhinestoneFont('cheer-block', 'SS6');
    expect(await loadRhinestoneFont('cheer-block', 'SS6')).toBe(loaded);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('retries after an interrupted body, an invalid OTF and an absent generic file', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, arrayBuffer: async () => { throw offline; } })
      .mockResolvedValueOnce(new Response('broken'))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(fontBytes));
    vi.stubGlobal('fetch', fetch);
    await expect(loadRhinestoneFont('cheer-block', 'SS10')).rejects.toThrow(/Offline/);
    const loaded = await loadRhinestoneFont('cheer-block', 'SS10');
    expect(loaded.font.charToGlyphIndex('A')).toBe(1);
    expect(fetch).toHaveBeenLastCalledWith(withBasePath('/font-library/rhinestone/cheer-block-SS10.otf'));
  });
});

describe('offline SVG alphabets', () => {
  it('uses the authored size for the static pack when no size was supplied', async () => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce(Response.json({ A: svg }));
    vi.stubGlobal('fetch', fetch);
    expect(await defaultSvgAlphabetGlyphLoader.loadGlyphSvg('cheer-block', 'A')).toBe(svg);
    expect(fetch).toHaveBeenLastCalledWith(withBasePath('/font-library/alphabets/cheer-block-SS10.json'));
  });

  it('shares a valid pack across letters even if the API response body cannot be read', async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('/api/')) return { ok: true, text: async () => { throw offline; } };
      return Response.json({ A: svg, B: svg });
    });
    vi.stubGlobal('fetch', fetch);
    expect(await Promise.all([loadGlyph(), loadGlyph(), loadGlyph('B')])).toEqual([svg, svg, svg]);
    expect(await loadGlyph()).toBe(svg);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenCalledWith(withBasePath('/font-library/alphabets/cheer-block-SS6.json'));
  });

  it.each([
    ['a network failure', async () => { throw offline; }],
    ['a missing pack', async () => new Response(null, { status: 404 })],
    ['malformed JSON', async () => new Response('{')],
    ['a missing letter', async () => Response.json({ B: svg })],
    ['HTML inside a pack', async () => Response.json({ A: '<html>' + svg + '</html>' })],
  ] as const)('reloads the same letter and pack after %s', async (_, firstPack) => {
    const fetch = vi.fn()
      .mockRejectedValueOnce(offline)
      .mockImplementationOnce(firstPack)
      .mockRejectedValueOnce(offline)
      .mockResolvedValueOnce(Response.json({ A: svg }));
    vi.stubGlobal('fetch', fetch);
    expect(await loadGlyph()).toBeNull();
    expect(await loadGlyph()).toBe(svg);
    expect(await loadGlyph()).toBe(svg);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
