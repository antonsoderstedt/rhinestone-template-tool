/**
 * Rhinestone Font Loader
 *
 * Loads OpenType/TrueType fonts where glyphs contain pre-placed rhinestone shapes.
 * Uses opentype.js for parsing but extracts stone contours rather than rendering outlines.
 */

import * as opentype from 'opentype.js';
import {
  getRhinestoneFontDefinition,
  getPreferredRhinestoneFontStoneSize,
  isKnownRhinestoneFontId,
  DEFAULT_RHINESTONE_FONT_ID,
  type RhinestoneFontDefinition,
  type RhinestoneFontId,
} from './rhinestoneFontRegistry';
import type { StoneSizeId } from '../types/index';
import { withBasePath } from '../deploy/basePath';
import { staticRhinestoneFontFileName } from './staticFontName';

export interface LoadedRhinestoneFont {
  definition: RhinestoneFontDefinition;
  font: opentype.Font;
}

const parsedFontCache = new Map<string, Promise<LoadedRhinestoneFont>>();

function bufferToArrayBuffer(buffer: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy.buffer;
}

async function readFont(definition: RhinestoneFontDefinition, targetStoneSizeId: StoneSizeId): Promise<opentype.Font> {
  if (!definition.assetUrl && !definition.nodeFilePath && !definition.libraryRelativePath && !definition.libraryRelativePathBySize) {
    throw new Error(`Rhinestone font "${definition.displayName}" has no loadable asset.`);
  }

  if (typeof window === 'undefined') {
    const { resolveRhinestoneFontFilePath } = await import('./fontLibraryPath');
    const resolvedPath = resolveRhinestoneFontFilePath(definition, targetStoneSizeId);
    if (!resolvedPath) {
      throw new Error(`Rhinestone font "${definition.displayName}" has no node file path.`);
    }
    const { readFile } = await import('node:fs/promises');
    const { existsSync } = await import('node:fs');
    
    if (!existsSync(resolvedPath)) {
      throw new Error(
        `Rhinestone font file not found: ${resolvedPath}\n` +
        `Font: ${definition.displayName} (${definition.fontId})\n` +
        `This font must be manually placed at the expected location.`
      );
    }
    
    const fileBuffer = await readFile(resolvedPath);
    return opentype.parse(bufferToArrayBuffer(fileBuffer));
  }

  if (!definition.assetUrl) {
    throw new Error(`Rhinestone font "${definition.displayName}" has no browser asset URL.`);
  }

  // Static hosts may reject the API request or return an HTML page with status 200.
  // Only a parsed font counts as a successful response.
  const staticUrl = (size?: StoneSizeId) => withBasePath(`/font-library/rhinestone/${staticRhinestoneFontFileName(definition.fontId, size)}`);
  const urls = [
    `${definition.assetUrl}?size=${encodeURIComponent(targetStoneSizeId)}`,
    staticUrl(targetStoneSizeId),
    staticUrl(),
  ];
  let firstFailure: string | undefined;
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (response.ok) return opentype.parse(await response.arrayBuffer());
      firstFailure ??= String(response.status);
    } catch (error) {
      firstFailure ??= error instanceof Error ? error.message : 'unavailable';
    }
  }
  throw new Error(`Failed to load rhinestone font asset for ${definition.displayName}: ${firstFailure}`);
}

export async function loadRhinestoneFont(fontId: string | undefined | null, targetStoneSizeId?: StoneSizeId): Promise<LoadedRhinestoneFont> {
  const resolvedId = isKnownRhinestoneFontId(fontId) ? fontId : DEFAULT_RHINESTONE_FONT_ID;
  const definition = getRhinestoneFontDefinition(resolvedId);
  const resolvedSizeId = targetStoneSizeId ?? getPreferredRhinestoneFontStoneSize(definition.fontId);
  const cacheKey = `${definition.fontId}::${resolvedSizeId}`;

  const existing = parsedFontCache.get(cacheKey);
  if (existing) return existing;

  const promise = readFont(definition, resolvedSizeId).then(font => ({ definition, font }));
  parsedFontCache.set(cacheKey, promise);
  try {
    return await promise;
  } catch (error) {
    if (parsedFontCache.get(cacheKey) === promise) parsedFontCache.delete(cacheKey);
    throw error;
  }
}

export function clearRhinestoneFontCacheForTests() {
  parsedFontCache.clear();
}

export function listCachedRhinestoneFontIds(): RhinestoneFontId[] {
  const ids = Array.from(parsedFontCache.keys(), key => key.split('::')[0]);
  return [...new Set(ids.filter(isKnownRhinestoneFontId))];
}
