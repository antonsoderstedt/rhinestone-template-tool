import { readFileSync } from 'node:fs';
import { lockedJ } from './bankJ';
import { run } from './run';
import type { Job } from './bank';

async function main() {
  const { jobs, digest } = lockedJ();
  const extra: Job[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : [];
  const output = [];
  for (const [k, item] of [...jobs, ...extra].entries()) {
    const { id, name, group, width, source, physical } = item;
    const job = { id, name, group, width, source, physical };
    const j = await run(job, k, 'auto', true, true, true, true);
    const i = await run(job, k, 'auto', true, true, true);
    if (JSON.stringify(j.solid.pts) !== JSON.stringify(i.solid.pts) || j.solid.files !== i.solid.files) {
      throw Error('Solid baseline changed for ' + id);
    }
    output.push({ id, name, group, width, original: j.original, box: j.box,
      solid: j.solid, j: j.auto, i: i.auto });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
