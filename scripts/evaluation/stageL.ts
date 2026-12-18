import { readFileSync } from 'node:fs';
import { lockedL } from './bankL';
import { run } from './run';
import type { Job } from './bank';

async function main() {
  const { jobs, digest } = lockedL();
  const extra: Job[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : [];
  const output = [];
  for (const [index, item] of [...jobs, ...extra].entries()) {
    const { id, name, group, width, source, physical } = item;
    const job = { id, name, group, width, source, physical };
    const k = await run(job, index, 'auto', true, true, true, true, 'balanced');
    const l = await run(job, index, 'auto', true, true, true, true, 'balanced', true);
    if (JSON.stringify(k.solid.pts) !== JSON.stringify(l.solid.pts) || k.solid.files !== l.solid.files) throw Error('Different Solid baseline for ' + id);
    output.push({ id, name, group, width, original: k.original, box: k.box, solid: k.solid, k: k.auto, l: l.auto });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
