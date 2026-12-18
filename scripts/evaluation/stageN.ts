import { readFileSync } from 'node:fs';
import { lockedM } from './bankM';
import { run } from './run';
import type { Job } from './bank';

async function main() {
  const { jobs, digest } = lockedM();
  const extra: Job[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : [];
  const output = [];
  for (const [index, item] of [...jobs, ...extra].entries()) {
    const { id, name, group, width, source, physical } = item;
    const job = { id, name, group, width, source, physical };
    const m = await run(job, index, 'auto', true, true, true, true, 'balanced', true, true);
    const n = await run(job, index, 'auto', true, true, true, true, 'balanced', true, true, true);
    if (JSON.stringify(m.solid.pts) !== JSON.stringify(n.solid.pts) || m.solid.files !== n.solid.files) throw Error('Different Solid baseline for ' + id);
    output.push({ id, name, group, width, original: m.original, box: m.box, solid: n.solid, n: n.auto, m: m.auto });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
