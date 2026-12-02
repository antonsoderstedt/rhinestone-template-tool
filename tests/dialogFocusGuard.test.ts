/**
 * Focus order of dialogs (plan 3.8). Every full-screen overlay has to go through the shared Modal, which moves focus into the dialog, keeps Tab
 * inside it, closes on Escape and gives focus back to the button that opened it. This fails when a new overlay is built by hand without it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(__dirname, '../app');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : /\.tsx$/.test(name) ? [full] : [];
  });

// A full-screen overlay: `fixed` and `inset-0` in the same class string, in any order.
const isOverlay = (source: string) => /className="[^"]*\bfixed\b[^"]*\binset-0\b|className="[^"]*\binset-0\b[^"]*\bfixed\b/.test(source) || /`[^`]*\bfixed\b[^`]*\binset-0\b/.test(source) || /overlayClassName="[^"]*\bfixed\b/.test(source);

describe('dialogs use the shared Modal', () => {
  const overlays = files(APP).filter((file) => isOverlay(readFileSync(file, 'utf8')));

  it('finds some overlays (so the guard cannot pass by matching nothing)', () => {
    expect(overlays.length).toBeGreaterThan(0);
  });

  for (const file of overlays) {
    const relative = path.relative(APP, file).split(path.sep).join('/');
    it(`${relative} goes through Modal`, () => {
      if (relative === 'editor/ui/Modal.tsx') return;
      expect(readFileSync(file, 'utf8')).toMatch(/<Modal\b/);
    });
  }

  it('the Modal traps Tab, closes on Escape, restores focus and marks itself modal', () => {
    const source = readFileSync(path.join(APP, 'editor/ui/Modal.tsx'), 'utf8');
    expect(source).toMatch(/event\.key !== 'Tab'/);
    expect(source).toMatch(/event\.key === 'Escape'/);
    expect(source).toMatch(/trigger\.focus\(\)/);
    expect(source).toMatch(/aria-modal="true"/);
  });
});
