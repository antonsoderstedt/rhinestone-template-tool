import { buildSync } from 'esbuild';
import { jobs } from '../tests/quality/sizeJobs';
const samples = jobs.filter(j => !j.id.startsWith('T17')).flatMap(j => {
  const s = j.source();
  return s.type === 'svg' ? [{ source: s.svg, name: j.name, width: s.widthMm }] : [];
});
function bundle(entry: string) {
  return buildSync({
    entryPoints: [entry], bundle: true, platform: 'browser', write: false, outdir: 'out', minify: true, external: ['node:*'],
    define: { 'process.env.NEXT_PUBLIC_BASE_PATH': '""', 'process.env.NODE_ENV': '"production"' }
  }).outputFiles;
}
const worker = bundle('app/editor/auto/worker.ts')[0]!.text;
const main = bundle('scripts/auto-preview.tsx');
const js = main.find(f => f.path.endsWith('.js'))!.text;
const css = main.find(f => f.path.endsWith('.css'))!.text;
const safe = (v: unknown) => JSON.stringify(v).replaceAll('<', '\\u003c');
process.stdout.write(`<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sten för sten · Auto</title><link rel="icon" href="data:,"><style>body{margin:0;background:#f6f5ef}${css}</style><div id="root"></div><script>const samples=${safe(samples)},workerSource=${safe(worker)};${js}</script></html>`);
