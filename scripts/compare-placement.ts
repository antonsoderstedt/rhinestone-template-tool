import complexCases from '../tests/quality/complex.json';
import { readFileSync } from 'node:fs';
import { comparePlacement, placementCases } from '../tests/quality/harness';

async function main() {
  const results = [];
  const complex = process.argv.includes('--complex');
  const jobs = complex ? [...placementCases.slice(4), ...complexCases] : placementCases;
  for (const job of jobs) results.push(await comparePlacement(job, complex ? 'complex' : true));
  const json = JSON.stringify(results);
  if (process.argv.includes('--html')) {
    const view = readFileSync(complex ? 'scripts/complex-view.html' : 'scripts/placement-view.html', 'utf8');
    process.stdout.write(view.replace('__PLACEMENT_DATA__', () => json.replaceAll('<', '\\u003c')));
  } else process.stdout.write(json + '\n');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
