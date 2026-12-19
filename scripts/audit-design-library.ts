/**
 * node_modules/.bin/tsx scripts/audit-design-library.ts /path/to/design-library [--index-copy]
 * Default: read-only. Add --index-copy only in a built site to include the checks
 * in that installation's private index. Source drawings are always read-only.
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { checkDesign, designGroup } from '../src/lib/library/designQuality';
import type { DesignCollectionEntry } from './import-design-bundle';

const folder = resolve(process.argv[2] || 'public/design-library');
const indexFile = resolve(folder, 'index.json');
const index: { designs: DesignCollectionEntry[] } = JSON.parse(readFileSync(indexFile, 'utf8'));
const stats = {
  groups: { original: 0, copy: 0, review: 0, unchecked: 0 },
  files: 0, stones: 0, passed: 0, tight: 0, overlapping: 0, unknown: 0, unknownHoles: 0,
  passedAndIdentified: 0, copies: 0, copiesAndIdentified: 0, originalsOverOneMetre: 0,
  copiesOverOneMetre: 0, copiesOver125PercentWidth: 0, minGapMm: 0,
};
const designs = index.designs.map(entry => {
  const path = resolve(folder, entry.file);
  if (!path.startsWith(folder + sep)) throw Error('Invalid design path.');
  const compact = JSON.parse(readFileSync(path, 'utf8'));
  if (compact.s.length !== 4 * entry.stones) throw Error('Unexpected count for ' + entry.id);
  const quality = checkDesign(compact);
  stats.groups[designGroup(quality)]++;
  stats.files++;
  stats.stones += entry.stones;
  stats.minGapMm = quality.minGapMm;
  if (Math.max(quality.widthMm, quality.heightMm) > 1000) stats.originalsOverOneMetre++;
  if (quality.unknownHoles) stats.unknown++;
  stats.unknownHoles += quality.unknownHoles;
  if (quality.overlaps) stats.overlapping++;
  else if (quality.tight) stats.tight++;
  else {
    stats.passed++;
    if (!quality.unknownHoles) stats.passedAndIdentified++;
  }
  if (quality.copy) {
    stats.copies++;
    if (!quality.unknownHoles) stats.copiesAndIdentified++;
    if (Math.max(quality.copy.widthMm, quality.copy.heightMm) > 1000) stats.copiesOverOneMetre++;
    if (quality.copy.widthMm > quality.widthMm * 1.25) stats.copiesOver125PercentWidth++;
  }
  return { ...entry, quality };
});
if (process.argv.includes('--index-copy')) {
  const tempFile = indexFile + '.tmp-' + process.pid;
  writeFileSync(tempFile, JSON.stringify({ ...index, designs }), { flag: 'wx' });
  renameSync(tempFile, indexFile);
}
console.log(JSON.stringify(stats, null, 2));
