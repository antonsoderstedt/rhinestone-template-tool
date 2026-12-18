import { readFileSync } from 'node:fs';
import { locked } from './protocol';
import { run, type Row } from './run';
import type { Job } from './bank';

async function main() {
  const { jobs, digest } = await locked();
  const path = process.argv[2];
  // A previous F run is optional. Verify the input identity before reuse.
  const base = path ? JSON.parse(readFileSync(path, 'utf8')) as { digest: string; rows: Row[] } : undefined;
  if (base && (base.digest !== digest || base.rows.length !== jobs.length || jobs.some((j, i) => base.rows[i]?.id !== j.id || base.rows[i]?.source !== j.source))) throw Error('Different bank');
  const extra: Job[] = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : [];
  const all = [...jobs, ...extra];
  const output = [];
  for (const [i, j] of all.entries()) {
    const f = base?.rows[i] ?? await run(j, i);
    const g = await run(j, i, 'auto', true);
    output.push({ id: j.id, name: j.name, group: j.group, width: j.width, original: g.original, box: g.box, solid: f.solid, f: f.auto, g: g.auto });
  }
  console.log(JSON.stringify({ digest, output }));
}
void main();
