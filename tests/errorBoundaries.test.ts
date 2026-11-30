import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.join(__dirname, '..', 'app');

describe('error boundaries', () => {
  // A studio that throws while rendering must show the "stopped working" page, not a blank screen.
  const studios = readdirSync(APP, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(APP, entry.name, 'page.tsx')))
    .map((entry) => entry.name);

  it('finds the pages', () => {
    expect(studios).toEqual(expect.arrayContaining(['rhinestone', 'htv', 'papercraft', 'garment']));
  });

  it.each(studios)('%s has an error page', (name) => {
    expect(existsSync(path.join(APP, name, 'error.tsx')), `app/${name}/error.tsx`).toBe(true);
  });

  it('the root has a last-resort error page and a page for addresses that do not exist', () => {
    expect(existsSync(path.join(APP, 'global-error.tsx'))).toBe(true);
    expect(existsSync(path.join(APP, 'not-found.tsx'))).toBe(true);
  });
});
