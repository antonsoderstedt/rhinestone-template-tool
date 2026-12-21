/**
 * Private installation only. Run with tsx scripts/prepare-studio2-catalog.ts [design-library].
 * Stage both versions in the ignored library directory. Inputs stay read-only.
 */
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { makeCatalogRow } from '../studio2/catalogEntry';
import type { CompactDesign } from '../src/lib/rhinestone-engine/templateImport/compactDesign';
import type { DesignCollectionEntry } from './import-design-bundle';

const folder = resolve(process.argv[2] || '../Studio/out/design-library');
const dest = resolve(process.argv[3] || 'public/design-library/studio2');
const target = dirname(dest);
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
  const row = makeCatalogRow(entry, design);
  if (folder !== target) {
    const copy = resolve(target, entry.file);
    if (!copy.startsWith(target + sep)) throw Error('Invalid design path.');
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(path, copy);
  }
  totals.designs++;
  totals.stones += row.count;
  totals[row.group]++;
  return row;
});
mkdirSync(dest, { recursive: true });
if (folder !== target) copyFileSync(resolve(folder, 'index.json'), resolve(target, 'index.json'));
const file = resolve(dest, 'catalog.json');
const temp = file + '.tmp-' + process.pid;
writeFileSync(temp, JSON.stringify({ version: 1, designs }), { flag: 'wx' });
renameSync(temp, file);
console.log('Studio 2 private catalog', totals);
