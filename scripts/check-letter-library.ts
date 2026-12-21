/**
 * Validate each registered size through the production generator. Without arguments this only reports.
 * An explicit output directory is for an isolated, private deployment. No user assets in source control.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { listRhinestoneFonts } from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';
import { listSvgAlphabets } from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetRegistry';
import { defaultSvgAlphabetGlyphLoader } from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetLoader';
import { checkLetterSource } from '../app/lib/letterAvailability';

async function main() {
  const output = process.argv[2] ? resolve(process.argv[2]) : null;
  if (output) {
    if (output === process.cwd() || output.startsWith(process.cwd() + sep)) throw new Error('Use a private directory outside the checkout.');
    mkdirSync(output, { recursive: true });
  }
  for (const font of listRhinestoneFonts()) {
    if (font.fontId === 'test-fixture') continue;
    for (const size of font.supportedTargetStoneSizeIds) {
      const text = font.suggestedText;
      const result = await checkLetterSource('rhinestone-font', font.fontId, size, text);
      console.log(JSON.stringify({ kind: 'OTF', name: font.fontId, size, text, ...result }));
    }
  }
  for (const alphabet of listSvgAlphabets()) {
    for (const size of alphabet.supportedTargetStoneSizeIds) {
      const text = alphabet.suggestedText;
      const id = alphabet.alphabetId;
      const { uppercase, lowercase, digits, swedish } = alphabet.characterCoverage;
      const chars = (uppercase ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '') + (lowercase ? 'abcdefghijklmnopqrstuvwxyz' : '') +
        (digits ? '0123456789' : '') + (swedish ? 'ÅÄÖåäö' : '');
      const glyphs: Record<string, string> = {};
      for (const char of chars) {
        const value = await defaultSvgAlphabetGlyphLoader.loadGlyphSvg(id, char, size);
        if (value) glyphs[char] = value;
      }
      const result = await checkLetterSource('svg-alphabet', id, size, text, {
        loadGlyphSvg: async (_, character) => glyphs[character] ?? null,
      });
      const missingGlyphs = [...chars].filter(c => !glyphs[c]);
      const kind = alphabet.libraryRelativeDir.includes('.zip/') ? 'ZIP/SVG' : alphabet.combinedSources ? 'SVG strip' : 'SVG';
      console.log(JSON.stringify({ kind, name: id, size, text, ...result, missingGlyphs: missingGlyphs.join('') }));
      if (output && chars.length && !missingGlyphs.length) writeFileSync(join(output, id + '-' + size + '.json'), JSON.stringify(glyphs), { mode: 0o600 });
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
