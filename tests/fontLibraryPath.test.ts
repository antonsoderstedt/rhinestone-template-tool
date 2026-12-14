import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveRhinestoneFontFilePath } from '../src/lib/rhinestone-engine/rhinestoneFont/fontLibraryPath';
import { getRhinestoneFontDefinition } from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';

describe('the font library folders', () => {
  const saved = process.env.RHINESTONE_FONT_LIBRARY_DIR;
  const made: string[] = [];
  afterEach(() => {
    if (saved === undefined) delete process.env.RHINESTONE_FONT_LIBRARY_DIR;
    else process.env.RHINESTONE_FONT_LIBRARY_DIR = saved;
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('looks in every folder of RHINESTONE_FONT_LIBRARY_DIR, so a library split over two places is found', () => {
    const definition = getRhinestoneFontDefinition('cheer-block');
    const relative = definition.libraryRelativePath!;
    const empty = mkdtempSync(join(tmpdir(), 'font-a-'));
    const full = mkdtempSync(join(tmpdir(), 'font-b-'));
    made.push(empty, full);
    mkdirSync(join(full, relative, '..'), { recursive: true });
    writeFileSync(join(full, relative), 'x');
    process.env.RHINESTONE_FONT_LIBRARY_DIR = [empty, full].join(delimiter);
    expect(resolveRhinestoneFontFilePath(definition)).toBe(join(full, relative));
    process.env.RHINESTONE_FONT_LIBRARY_DIR = empty;
    expect(resolveRhinestoneFontFilePath(definition)).not.toBe(join(full, relative));
  });
});
