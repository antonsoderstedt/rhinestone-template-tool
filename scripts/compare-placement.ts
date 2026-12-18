import { readFileSync } from 'node:fs';
import { comparePlacement, placementCases } from '../tests/quality/harness';

async function main() {
  const results = [];
  for (const job of placementCases) results.push(await comparePlacement(job));
  const json = JSON.stringify(results);
  if (process.argv.includes('--html')) {
    const view = readFileSync('scripts/placement-view.html', 'utf8');
    process.stdout.write(view.replace('__PLACEMENT_DATA__', () => json.replaceAll('<', '\\u003c')));
  } else process.stdout.write(json + '\n');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
