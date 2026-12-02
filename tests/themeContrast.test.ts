/**
 * Contrast of the studio colour tokens (plan 3.8). Reads the tokens straight from globals.css and checks WCAG AA (4.5:1 for text) of every text
 * token on every surface token, in both themes, and that the focus ring is clearly visible (3:1) on the surfaces it is drawn on.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// comments removed, so the text before a rule is only its selector
const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The rule whose selector list is exactly `selectors` (spaces and line breaks between them do not matter). */
function tokens(selector: string): Record<string, string> {
  const wanted = selector.split(',').map((part) => part.trim()).join(',');
  let block: string | null = null;
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (rule[1]!.split(',').map((part) => part.trim()).join(',') === wanted) { block = rule[2]!; break; }
  }
  if (block === null) throw new Error(`no ${selector} block`);
  const found: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) found[match[1]!] = match[2]!;
  return found;
}

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

const TEXT = ['studio-ink', 'studio-ink-secondary', 'studio-ink-muted', 'studio-ink-subtle'];
const SURFACES = ['studio-surface', 'studio-surface-2', 'studio-surface-hover', 'studio-well'];

for (const [theme, selector] of [['dark', "[data-theme='dark'],\n[data-focus-surface='dark']"], ['light', "[data-theme='light']"]] as const) {
  describe(`${theme} theme contrast`, () => {
    // the studio tokens of the theme: in the dark theme they sit in the block that starts a few lines above the light one
    const found = theme === 'dark' ? darkTokens() : tokens(selector);
    for (const text of TEXT) {
      for (const surface of SURFACES) {
        it(`${text} on ${surface} is at least 4.5:1`, () => {
          expect(found[text], text).toBeDefined();
          expect(found[surface], surface).toBeDefined();
          expect(contrast(found[text]!, found[surface]!)).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  });
}

function darkTokens(): Record<string, string> {
  // the dark values are the default block: the first block that defines --studio-surface
  const start = css.indexOf('--studio-surface:');
  const open = css.lastIndexOf('{', start);
  const block = css.slice(open, css.indexOf('}', start));
  const found: Record<string, string> = {};
  for (const match of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) found[match[1]!] = match[2]!;
  return found;
}

describe('focus ring', () => {
  it('is at least 3:1 on the surfaces it is drawn on, in both themes', () => {
    const root = tokens(':root');
    const darkRing = tokens("[data-theme='dark'],\n[data-focus-surface='dark']")['focus-ring']!;
    const dark = darkTokens();
    const light = tokens("[data-theme='light']");
    for (const surface of SURFACES) {
      expect(contrast(darkRing, dark[surface]!), `dark ${surface}`).toBeGreaterThanOrEqual(3);
      expect(contrast(root['focus-ring']!, light[surface]!), `light ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });
});
