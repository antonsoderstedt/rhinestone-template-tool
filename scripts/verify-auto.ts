import { jobs, pairs } from '../tests/quality/sizeJobs';
import { compute } from '../app/editor/auto/compute';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { openProject, protect, change, autoProject } from '@/src/lib/rhinestone-engine/project/autoProject';
import { cpus, totalmem } from 'node:os';

async function run() {
  const results = [];
  for (const job of jobs) {
    const source = job.source();
    if (source.type !== 'svg') continue;
    for (const pair of pairs) {
      const { choices, elapsed } = await compute({ name: job.name, source: source.svg, width: source.widthMm, pair, mode: 'auto', profile: 'magic-flock-cricut-maker' });
      const info = [];
      for (const method of ['auto', 'required', 'core', 'detail', 'small', 'large']) {
        const orig = choices[method]; if (!orig) continue;
        const p = openProject(JSON.stringify(orig));
        try {
          const pack = proof(p, 105, true);
          const report = verifyProof(p, pack);
          info.push({ method, count: p.stones.length, files: pack.files.length, ...{ report } });
        } catch (e) { info.push({ method, error: String(e) }); }
      }
      console.error(job.id, pair, elapsed, info.filter(i => i.error));
      results.push({ id: job.id, pair, elapsed, info });
    }
  }
  const sample = autoProject({ name: '5000', source: '', width: 330, mode: 'auto', pair: ['SS6', 'SS10'], profile: 'magic-flock-cricut-maker' },
    Array.from({ length: 5000 }, (_, i) => ({ id: 's' + i, stoneSize: 'SS6', holeDiameterMm: 2.54, center: { x: 10 + i % 100 * 3.3, y: 10 + Math.floor(i / 100) * 3.3 }, metadata: { partId: String(i % 2) } })), 'bench');
  const local = [], check = [];
  for (let i = 0; i < 30; i++) {
    const t = performance.now();
    const p = change(protect(sample, 's0', 'part'), 's1', 'colour', '#123456');
    local.push(performance.now() - t);
    const a = performance.now(); verifyProof(p, proof(p, 280, true)); check.push(performance.now() - a);
  }
  const p95 = (list: number[]) => list.slice().sort((a, b) => a - b)[Math.ceil(list.length * .95) - 1];
  console.log(JSON.stringify({ jobs: results, bench: { cpu: cpus()[0]?.model, totalBytes: totalmem(), node: process.version, peakKB: process.resourceUsage().maxRSS, local5000Ms: local, proof5000Ms: check, local95: p95(local), proof95: p95(check), jobs95: p95(results.map(j => j.elapsed)) } }, null, 2));
}
run().catch(e => { console.error(e); process.exitCode = 1; });
