import sharp from 'sharp';
import { sizeLayers, compareSizes, type SizeSource } from '../../app/editor/sizeComparison';
import { generateAndResolveTemplate } from '../../app/editor/generateAndResolveTemplate';
import { createArtworkTemplate } from '@/src/lib/rhinestone-engine/artwork/artworkTemplate';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { boundsOfPolylines } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { autoProject, assertValid, colourOf, openProject, type AutoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { locked, rules } from './protocol';
import { decision } from './scoring';
import type { Job } from './bank';

type Art = Awaited<ReturnType<typeof sizeLayers>>;
type Disk = [number, number, number, string];
export async function decode(j: Job): Promise<SizeSource> {
  if (!j.source.startsWith('data:')) return { type: 'svg', svg: j.source, widthMm: j.width };
  const { data, info } = await sharp(Buffer.from(j.source.split(',')[1]!, 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { type: 'raster', widthMm: j.width, image: { rgba: new Uint8ClampedArray(data), widthPx: info.width, heightPx: info.height } };
}
// Sample beyond the reference border too, so protrusions aren't rewarded.
export function measure(art: Art, pts: Disk[], padding = rules.padding) {
  const { originX, originY, cell, cols, rows } = art.grid;
  const active = art.layers.filter(l => l.role === 'stones');
  const colours = new Set([...active.map(l => l.colour.toLowerCase()), ...pts.map(p => p[3])]);
  let both = 0, either = 0, outside = 0, total = 0;
  for (const colour of colours) {
    const mask = active.find(l => l.colour.toLowerCase() === colour)?.mask.data;
    const samples = new Map<number, number>();
    const extra = Math.ceil(10 / cell), stride = cols + 2 * extra;
    for (const [x, y, d, c] of pts) {
      if (c !== colour) continue;
      const r = d / 2, R = r + padding;
      const u = (x - originX) / cell - .5, v = (y - originY) / cell - .5;
      for (let b = Math.ceil(v - R / cell); b <= v + R / cell; b++)for (let a = Math.ceil(u - R / cell); a <= u + R / cell; a++) {
        const ds = ((a - u) ** 2 + (b - v) ** 2) * cell * cell;
        if (ds > R * R) continue;
        if (a < -extra || a >= cols + extra) throw Error('Disk outside scoring grid');
        const k = b * stride + a;
        const inside = a >= 0 && a < cols && b >= 0 && b < rows && mask?.[b * cols + a];
        const old = samples.get(k) ?? 0;
        if (!old) { if (inside) both++; else either++; }
        if (ds <= r * r && old !== 2) { total++; if (!inside) outside++; samples.set(k, 2); }
        else if (!old) samples.set(k, 1);
      }
    }
    if (mask) for (const v of mask) if (v) either++;
  }
  return { score: either ? 100 * both / either : 0, spill: total ? 100 * outside / total : null };
}
export async function run(j: Job, i: number, mode: 'auto' | 'small' | 'large' = 'auto', guided = false, compose = false, balanceRows = false, structure = false, design?: Recipe['design'], character = false, scene = false, portfolio = false, rowPlan = false) {
  const recipe: Recipe = { ...(design ? { design } : {}), name: j.name, source: j.source, width: j.width, pair: ['SS6', 'SS10'], mode, profile: rules.profile };
  const source = await decode(j);
  const art = await sizeLayers(source, guided);
  const { originX, originY, cell, cols, rows } = art.grid;
  const box = [originX - 3, originY - 3, cols * cell + 6, rows * cell + 6];
  let original = j.source;
  if (source.type === 'svg') {
    const shapes = importSvgArtwork(source.svg).shapes;
    const b = boundsOfPolylines(shapes.flatMap(s => s.polylines));
    const pad = Math.max(2, ...shapes.map(s => s.strokeWidth / 2 + 1));
    const view = [b.minX - pad, b.minY - pad, b.maxX - b.minX + 2 * pad, b.maxY - b.minY + 2 * pad];
    original = 'data:image/svg+xml;base64,' + Buffer.from(source.svg.replace('<svg ', '<svg viewBox="' + view.join(' ') + '" ')).toString('base64');
  }
  let drafts: (import('@/src/lib/rhinestone-engine/artwork/portfolio').Rating & {pts: Disk[];roles:unknown[]})[]=[];
  let spaces: Awaited<ReturnType<typeof compareSizes>>['spaces'] = [];
  let landmarks: Awaited<ReturnType<typeof compareSizes>>['landmarks'] = [];
  let reviews: string[] = [];
  async function generate(auto: boolean) {
    if (!auto) {
      const before = createArtworkTemplate({ id: 'reference', name: 'Referens', look: 'solid', stoneSize: mode === 'small' ? 'SS6' : 'SS10', edgeStoneSize: mode === 'auto' ? 'SS6' : undefined, widthMm: j.width, densityPreset: 'standard', ...(source.type === 'svg' ? { shapes: importSvgArtwork(source.svg).shapes } : { layers: art }) });
      const resolved = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => before.template });
      return autoProject(recipe, resolved.template?.stones ?? [], 'legacy');
    }
    const plan = await compareSizes({ guided, compose, balanceRows, structure, design, character, scene, portfolio, rowPlan, artwork: art, small: 'SS6', large: 'SS10', profile: recipe.profile });
    drafts = plan.ranking.map(r=>{
      const list=plan.proposals[r.key]!.template.stones;
      return {...r,pts:list.map(s=>[s.center.x,s.center.y,spec(s.stoneSize).visible,colourOf(s)] as Disk),roles:list.map(s=>s.metadata?.compositionRole)};
    });
    landmarks = plan.landmarks;
    spaces = plan.spaces;
    reviews = plan.warnings;
    const holes = plan.parts.flatMap(p => p.holes.filter(h => h.radius > 0).map(h => ({ ...h, part: p.id })));
    const choices: Record<string, typeof plan.auto> = { auto: plan.auto, ...plan.alternatives };
    if (plan.auto) for (const key of mode === 'auto' ? ['auto', 'core', 'detail', 'local', 'small', 'large'] : [mode]) {
      const v = choices[key]; if (!v) continue;
      const p = autoProject(recipe, v.template.stones, key, v.focus, holes);
      try { assertValid(p); return p; } catch { continue; }
    }
    throw Error('Inget giltigt förstaförslag');
  }
  async function test(auto: boolean) {
    const start = performance.now();
    let project: AutoProject | undefined, error = '', files = 0;
    try { project = await generate(auto); } catch (e) { error = String(e); }
    const ms = Math.round(performance.now() - start);
    const pts: Disk[] = [], stones = project?.stones ?? [];
    for (const s of stones) pts.push([s.center.x, s.center.y, spec(s.stoneSize).visible, colourOf(s)]);
    if (project) try {
      const opened = openProject(JSON.stringify(project));
      const pack = proof(opened);
      verifyProof(project, pack); files = pack.files.length;
    } catch (e) { error = String(e); }
    const small = stones.filter(s => s.stoneSize === 'SS6').length;
    return { ...(portfolio&&auto?{drafts}:{}), count: pts.length, small, large: pts.length - small, ...measure(art, pts), ...(scene && auto ? { spaces, roles: stones.map(s => s.metadata?.compositionRole) } : {}), ...(character && auto ? { landmarks } : {}), ...(structure && auto ? { reviews } : {}), files, error, ms, pts, method: project?.method, ...(compose && auto ? {layouts:[...new Set(stones.map(s=>s.metadata?.layout).filter(Boolean))]} : {}), project: project && j.physical && auto ? project : undefined };
  }
  const first = await test(i % 2 === 0), second = await test(i % 2 !== 0);
  const [auto, solid] = i % 2 === 0 ? [first, second] : [second, first];
  const winner = decision(solid.score, auto.score);
  console.error(j.id, j.name, solid.score.toFixed(1), auto.score.toFixed(1), winner, solid.error, auto.error);
  return { ...j, box, original, solid, auto, winner };
}
export type Row = Awaited<ReturnType<typeof run>>;
async function main() {
  const { jobs, digest } = await locked();
  const rows: Row[] = [];
  const mode = process.argv[2];
  if (mode === 'small' || mode === 'large') {
    for (const [i, j] of jobs.entries()) rows.push(await run({ ...j, physical: false }, i, mode));
    console.log(JSON.stringify({ digest, mode, rows }));
    return;
  }
  for (const [i, j] of jobs.entries()) rows.push(await run(j, i));
  // Separate diagnostic only. Never replace frozen failures or feed these rows into acceptance.
  const diagnostic: Row[] = [];
  for (const [i, j] of jobs.entries()) if (j.source.includes('fill-rule="nonzero"')) {
    const source = j.source.replace(/ d="([^"]+)"/g, (_, d: string) => ' d="' + d.replace(/(?!^)M/g, 'ZM') + 'Z"');
    diagnostic.push(await run({ ...j, physical: false, source }, i));
  }
  console.log(JSON.stringify({ digest, rules, rows, diagnostic }));
}
if (process.argv[1]?.endsWith('/run.ts')) void main();
