import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getSvgAlphabetLibraryRoots } from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetLibraryRoots';

describe('the SVG alphabet library folders', () => {
  const saved = process.env.RHINESTONE_FONT_LIBRARY_DIR;
  const made: string[] = [];
  afterEach(() => {
    if (saved === undefined) delete process.env.RHINESTONE_FONT_LIBRARY_DIR;
    else process.env.RHINESTONE_FONT_LIBRARY_DIR = saved;
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('takes every folder of RHINESTONE_FONT_LIBRARY_DIR, not the whole line as one path', () => {
    const a = mkdtempSync(join(tmpdir(), 'svg-a-'));
    const b = mkdtempSync(join(tmpdir(), 'svg-b-'));
    made.push(a, b);
    process.env.RHINESTONE_FONT_LIBRARY_DIR = [a, b].join(delimiter);
    const roots = getSvgAlphabetLibraryRoots();
    expect(roots).toContain(a);
    expect(roots).toContain(b);
    expect(roots).not.toContain([a, b].join(delimiter));
  });
});
