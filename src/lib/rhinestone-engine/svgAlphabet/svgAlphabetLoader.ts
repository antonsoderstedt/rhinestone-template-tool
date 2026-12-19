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
import type { SvgAlphabetId } from './svgAlphabetRegistry';
import type { StoneSizeId } from '../types/index';

const glyphCache = new Map<string, Promise<string | null>>();

const staticPacks = new Map<string, Promise<Record<string, unknown> | null>>();

async function staticGlyph(id: SvgAlphabetId, character: string, size?: StoneSizeId) {
  if (!size) return null;
  const url = withBasePath(`/font-library/alphabets/${encodeURIComponent(id)}-${size}.json`);
  let pending = staticPacks.get(url);
  if (!pending) {
    pending = fetch(url).then(async response => response.ok ? response.json() : null).catch(() => null);
    staticPacks.set(url, pending);
  }
  const pack = await pending;
  const value = pack?.[character];
  return typeof value === 'string' && /<svg[\s>]/i.test(value) ? value : null;
}

async function loadGlyphSvgOnce(alphabetId: SvgAlphabetId, character: string, targetStoneSizeId?: StoneSizeId): Promise<string | null> {
  if (typeof window === 'undefined') {
    const { getSvgAlphabetDefinition } = await import('./svgAlphabetRegistry');
    const { loadSvgAlphabetGlyphText } = await import('./svgAlphabetPath');
    const definition = getSvgAlphabetDefinition(alphabetId);
    return await loadSvgAlphabetGlyphText(definition, character, targetStoneSizeId);
  }

  const query = targetStoneSizeId ? `?size=${encodeURIComponent(targetStoneSizeId)}` : '';
  const url = withBasePath(`/api/svg-alphabets/${encodeURIComponent(alphabetId)}/${encodeURIComponent(character)}${query}`);
  const response = await fetch(url).catch(() => null);
  const text = response?.ok ? await response.text() : null;
  if (text && /<svg[\s>]/i.test(text) && !/<html[\s>]/i.test(text)) return text;
  return staticGlyph(alphabetId, character, targetStoneSizeId);
}

export const defaultSvgAlphabetGlyphLoader: SvgAlphabetGlyphLoader = {
  async loadGlyphSvg(alphabetId, character, targetStoneSizeId) {
    const cacheKey = `${alphabetId}::${targetStoneSizeId ?? 'default'}::${character}`;
    const existing = glyphCache.get(cacheKey);
    if (existing) return existing;
    const promise = loadGlyphSvgOnce(alphabetId, character, targetStoneSizeId);
    glyphCache.set(cacheKey, promise);
    return promise;
  },
};

export function clearSvgAlphabetGlyphCacheForTests() {
  glyphCache.clear();
  staticPacks.clear();
}
