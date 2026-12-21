/**
 * Private installation only. Run with tsx scripts/prepare-studio2-catalog.ts [design-library].
 * Only the ignored catalog file in this checkout is written. Source files are read-only.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { checkDesign, designGroup } from '../src/lib/library/designQuality';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { estimateStoneSizeId } from '../src/lib/rhinestone-engine/templateImport/templateImport';
import type { CompactDesign } from '../src/lib/rhinestone-engine/templateImport/compactDesign';
import { measureCatalog, type CatalogPoint } from '../studio2/catalogMetrics';
import type { DesignCollectionEntry } from './import-design-bundle';

const folder = resolve(process.argv[2] || '../Studio/out/design-library');
const dest = resolve('public/design-library/studio2');
const profile = getDefaultMaterialProfile();
const words: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  fuchsia: '#ff00ff',
  blue: '#0000ff',
  yellow: '#ffff00',
  gray: '#808080',
  lime: '#00ff00',
  aqua: '#00ffff',
};
function color(value?: string) {
  if (!value) return null;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{3}$/i.test(value)) return value.replace(/[0-9a-f]/gi, (ch) => ch + ch);
  if (Object.hasOwn(words, value.toLowerCase())) return words[value.toLowerCase()];
  throw Error('Unsupported stone colour in catalog.');
}

const index: { version: number; designs: DesignCollectionEntry[] } = JSON.parse(
  readFileSync(resolve(folder, 'index.json'), 'utf8')
);
if (index.version !== 1 || !index.designs.length) throw Error('Expected compact design library v1.');
const ids = new Set<string>();
const totals = { designs: 0, stones: 0, original: 0, copy: 0, review: 0, unchecked: 0 };
const designs = index.designs.map((entry) => {
  const path = resolve(folder, entry.file);
  if (!path.startsWith(folder + sep) || !/^[a-z0-9_-]+$/i.test(entry.id) || ids.has(entry.id))
    throw Error('Invalid design source.');
  ids.add(entry.id);
  const design: CompactDesign = JSON.parse(readFileSync(path, 'utf8'));
  const { s, c } = design;
  if (design.v !== 1 || !Array.isArray(c) || !Array.isArray(s) || s.length !== 4 * entry.stones || !s.length)
    throw Error('Unexpected design length for ' + entry.id);
  const quality = entry.quality?.minGapMm === profile.minimumEdgeSpacingMm ? entry.quality : checkDesign(design);
  const group = designGroup(quality);
  const styles: [string | null, string, number][] = [];
  const stylesByKey = new Map<string, number>();
  const points: CatalogPoint[] = [];
  // Two 24-bit centre coordinates in hundredths of one mm and one 16-bit style.
  // This includes wide designs over 655.35 mm without rounding or splitting them.
  const bytes = Buffer.alloc(8 * entry.stones);
  for (let i = 0; i < s.length; i += 4) {
    const x = s[i],
      y = s[i + 1],
      diameter = s[i + 2] / 100,
      ci = s[i + 3];
    if (![x, y, s[i + 2], ci].every(Number.isInteger) || ci < -1 || ci >= c.length || diameter <= 0)
      throw Error('Invalid stone in ' + entry.id);
    const key = diameter + '/' + ci;
    let style = stylesByKey.get(key);
    if (style === undefined) {
      // The label is a stock hint. The recorded diameter is kept even if it is unfamiliar.
      const size =
        estimateStoneSizeId(diameter) ??
        profile.supportedStoneSizes
          .slice()
          .sort(
            (a, b) =>
              Math.abs(getRecommendedHoleDiameter(a) - diameter) -
              Math.abs(getRecommendedHoleDiameter(b) - diameter)
          )[0];
      style = styles.length;
      stylesByKey.set(key, style);
      styles.push([color(c[ci]), size, diameter]);
    }
    bytes.writeUIntLE(x, 2 * i, 3);
    bytes.writeUIntLE(y, 2 * i + 3, 3);
    bytes.writeUInt16LE(style, 2 * i + 6);
    points.push([x / 100, y / 100, ...styles[style]]);
  }
  const metrics = measureCatalog(points);
  totals.designs++;
  totals.stones += points.length;
  totals[group]++;
  return {
    id: entry.id,
    title: entry.title,
    category: entry.category,
    source: entry.source,
    count: points.length,
    metrics,
    quality,
    group,
    styles,
    data: bytes.toString('base64'),
  };
});
mkdirSync(dest, { recursive: true });
const file = resolve(dest, 'catalog.json');
const temp = file + '.tmp-' + process.pid;
writeFileSync(temp, JSON.stringify({ version: 1, designs }), { flag: 'wx' });
renameSync(temp, file);
console.log('Studio 2 private catalog', totals);
