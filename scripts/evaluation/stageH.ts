import { readFileSync } from 'node:fs';
import { locked } from './protocol';
import { run } from './run';
import type { Job } from './bank';

async function main() {
  const { jobs, digest } = await locked();
  const extra: Job[] = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : [];
  const output = [];
  for (const [i, j] of [...jobs, ...extra].entries()) {
    const g = await run(j, i, 'auto', true);
    const h = await run(j, i, 'auto', true, true);
    output.push({ id: j.id, name: j.name, group: j.group, width: j.width,
      original: g.original, box: g.box, solid: g.solid, g: g.auto, h: h.auto });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
