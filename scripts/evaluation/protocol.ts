import { createHash } from 'node:crypto';
import { writeFileSync, readFileSync } from 'node:fs';
import { bank } from './bank';

export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const rules = {
  version: 'F1.0', base: '5bff668050e3488f599f569534e1a4b8fca6c790',
  engines: ['solid', 'auto'], mode: 'auto', profile: 'magic-flock-cricut-maker', pair: ['SS6', 'SS10'],
  score: 'Area intersection over union of reference mask and nominal disks expanded 0.75 mm on all sides. Compare each colour separately. Empty output scores zero.',
  padding: .75, tieBelowPoints: 1, overhang: 'Report nominal area outside the correct source layer, separately from score.',
  physical: 'Jobs 01 and 06 of every group, trial only. Three cards per material configuration.',
  reviewers: 3, pass: 51, minGroup: 7, negative: 'Three single-accent required mixes, three conflicting locks, three disallowed sizes, three protected openings.'
};
export async function locked(write = false) {
  const jobs = await bank();
  const doc = JSON.stringify({ ...rules, jobs: jobs.map(({ source, ...row }) => ({ ...row, sha: sha(source) })) }, null, 2) + '\n';
  const file = 'scripts/evaluation/frozen.json';
  if (write) writeFileSync(file, doc, { flag: 'wx' });
  if (doc !== readFileSync(file, 'utf8')) throw Error('Evaluation input or protocol changed. Create a new independent bank.');
  return { jobs, digest: sha(doc) };
}
