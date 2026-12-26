/**
 * SVG Alphabet Glyph Loader
 *
 * Concrete glyph loader that reads per-letter SVGs from the LETTER UTVALDA
 * library on the server and via the /api/svg-alphabets/[alphabetId]/[character]
 * route in the browser. Mirrors the split-load pattern used by the rhinestone
 * font loader.
 */

import type { SvgAlphabetGlyphLoader } from './svgAlphabetTemplate';
import { withBasePath } from '../deploy/basePath';
import { getSvgAlphabetDefinition, type SvgAlphabetId } from './svgAlphabetRegistry';
import type { StoneSizeId } from '../types/index';

const glyphCache = new Map<string, Promise<string | null>>();

const staticPacks = new Map<string, Promise<Record<string, unknown> | null>>();

function isSvgText(value: unknown): value is string {
  return typeof value === 'string' && /<svg[\s>]/i.test(value) && !/<html[\s>]/i.test(value);
}

async function readStaticPack(url: string): Promise<Record<string, unknown> | null> {
  const response = await fetch(url);
  return response.ok ? response.json() : null;
}

async function staticGlyph(id: SvgAlphabetId, character: string, size = getSvgAlphabetDefinition(id).authoredStoneSizeId) {
  const url = withBasePath(`/font-library/alphabets/${encodeURIComponent(id)}-${size}.json`);
  let pending = staticPacks.get(url);
  if (!pending) {
    pending = readStaticPack(url).catch(() => null);
    staticPacks.set(url, pending);
  }
  const pack = await pending;
  const value = pack?.[character];
  if (isSvgText(value)) return value;
  // The pack may have been absent or incomplete while the library was installed.
  if (staticPacks.get(url) === pending) staticPacks.delete(url);
  return null;
}

async function loadGlyphSvgOnce(alphabetId: SvgAlphabetId, character: string, targetStoneSizeId?: StoneSizeId): Promise<string | null> {
  if (typeof window === 'undefined') {
    const { loadSvgAlphabetGlyphText } = await import('./svgAlphabetPath');
    const definition = getSvgAlphabetDefinition(alphabetId);
    return await loadSvgAlphabetGlyphText(definition, character, targetStoneSizeId);
  }

  const query = targetStoneSizeId ? `?size=${encodeURIComponent(targetStoneSizeId)}` : '';
  const url = withBasePath(`/api/svg-alphabets/${encodeURIComponent(alphabetId)}/${encodeURIComponent(character)}${query}`);
  try {
    const response = await fetch(url);
    const text = response.ok ? await response.text() : null;
    if (isSvgText(text)) return text;
  } catch {
    // A network error can also occur while reading the response body.
  }
  return staticGlyph(alphabetId, character, targetStoneSizeId);
}

export const defaultSvgAlphabetGlyphLoader: SvgAlphabetGlyphLoader = {
  async loadGlyphSvg(alphabetId, character, targetStoneSizeId) {
    const cacheKey = `${alphabetId}::${targetStoneSizeId ?? 'default'}::${character}`;
    const existing = glyphCache.get(cacheKey);
    if (existing) return existing;
    const promise = loadGlyphSvgOnce(alphabetId, character, targetStoneSizeId);
    glyphCache.set(cacheKey, promise);
    let glyph: string | null = null;
    try {
      glyph = await promise;
      return glyph;
    } finally {
      if (glyph === null && glyphCache.get(cacheKey) === promise) glyphCache.delete(cacheKey);
    }
  },
};

export function clearSvgAlphabetGlyphCacheForTests() {
  glyphCache.clear();
  staticPacks.clear();
}
