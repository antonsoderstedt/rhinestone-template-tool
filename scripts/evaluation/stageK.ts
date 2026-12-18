import { readFileSync } from 'node:fs';
import { lockedK } from './bankK';
import { run } from './run';
import type { Job } from './bank';
import { designs } from '@/src/lib/rhinestone-engine/artwork/design';

async function main() {
  const { jobs, digest } = lockedK();
  const extra: Job[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : [];
  const output = [];
  for (const [k, item] of [...jobs, ...extra].entries()) {
    const { id, name, group, width, source, physical } = item;
    const job = { id, name, group, width, source, physical };
    const j = await run(job, k, 'auto', true, true, true, true);
    const results: Partial<Record<typeof designs[number], typeof j.auto>> = {};
    for (const design of designs) {
      const current = await run(job, k, 'auto', true, true, true, true, design);
      if (JSON.stringify(j.solid.pts) !== JSON.stringify(current.solid.pts) || j.solid.files !== current.solid.files) {
        throw Error('Solid baseline changed for ' + id);
      }
      results[design] = current.auto;
    }
    output.push({ id, name, group, width, original: j.original, box: j.box,
      solid: j.solid, j: j.auto, ...results });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
