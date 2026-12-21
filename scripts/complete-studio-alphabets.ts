// Some older installations retain a compact design bundle instead of the
// original glyph ZIP. Match the precise registered path, size and case.
// Never substitute a similar-looking font or invent missing letters.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listSvgAlphabets } from '../src/lib/rhinestone-engine/svgAlphabet/svgAlphabetRegistry';
import { compactToSvg } from '../src/lib/rhinestone-engine/templateImport/compactDesign';
import type { DesignCollectionEntry } from './import-design-bundle';

const site = process.argv[2];
if (!site) throw Error('Provide the private staged site');
const source = join(site, 'design-library');
const list: DesignCollectionEntry[] = JSON.parse(readFileSync(join(source, 'index.json'), 'utf8')).designs;
const entries = new Map(list.map(row => [row.source.replaceAll(' › ', '/'), row]));
for (const font of listSvgAlphabets()) {
  const size = font.authoredStoneSizeId;
  const path = join(site, 'font-library/alphabets', font.alphabetId + '-' + size + '.json');
  if (existsSync(path) || !font.libraryRelativeDir.includes('.zip/')) continue;
  const result: Record<string, string> = {};
  for (const [type, chars] of [
    ['uppercase', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], ['lowercase', 'abcdefghijklmnopqrstuvwxyz'], ['digits', '0123456789']
  ] as const) {
    if (!font.characterCoverage[type]) continue;
    const directory = font.libraryRelativeDirBySizeAndCharacterClass?.[size]?.[type] ??
      font.libraryRelativeDirByCharacterClass?.[type] ?? font.libraryRelativeDirBySize?.[size] ?? font.libraryRelativeDir;
    for (const letter of chars) {
      const file = directory.replace(/^TEXT FONT TEMPLATE\//, '') + '/' + letter + font.glyphExtension;
      const row = entries.get(file);
      if (!row || !/^d\/[a-z0-9_-]+\.json$/i.test(row.file)) throw Error('Missing registered glyph: ' + file);
      const design = JSON.parse(readFileSync(join(source, row.file), 'utf8'));
      if (design.v !== 1 || design.s.length !== 4 * row.stones || !row.stones) throw Error('Invalid glyph: ' + file);
      result[letter] = compactToSvg(design);
    }
  }
  writeFileSync(path, JSON.stringify(result), { mode: 0o600, flag: 'wx' });
  console.log('Restored registered alphabet', font.alphabetId, Object.keys(result).length);
}
