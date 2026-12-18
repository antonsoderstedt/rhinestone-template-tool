import { readFileSync } from 'node:fs';
import { lockedO } from './bankO';
import { run } from './run';
import type { Job } from './bank';

async function main() {
  const { jobs, digest } = lockedO();
  const extra: Job[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : [];
  const output = [];
  for (const [index, item] of [...jobs, ...extra].entries()) {
    const { id, name, group, width, source, physical } = item;
    const job = { id, name, group, width, source, physical };
    const n = await run(job, index, 'auto', true, true, true, true, 'balanced', true, true, true);
    const o = await run(job, index, 'auto', true, true, true, true, 'balanced', true, true, true, true);
    if (JSON.stringify(o.solid.pts) !== JSON.stringify(n.solid.pts) || o.solid.files !== n.solid.files) throw Error('Different Solid baseline for ' + id);
    output.push({ id, name, group, width, original: n.original, box: n.box, solid: n.solid, n: n.auto, o: o.auto });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
