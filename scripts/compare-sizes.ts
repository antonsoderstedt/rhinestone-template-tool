import { readFileSync } from 'node:fs';
import { jobs, pairs } from '../tests/quality/sizeJobs';
import { sizeLayers, compareSizes } from '@/app/editor/sizeComparison';
import { generateAndResolveTemplate } from '@/app/editor/generateAndResolveTemplate';
import { createArtworkTemplate } from '@/src/lib/rhinestone-engine/artwork/artworkTemplate';
import { extractContours } from '@/src/lib/rhinestone-engine/artwork/contours';
import { buildRegionField } from '@/src/lib/rhinestone-engine/artwork/regionField';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { minimumHoleGap } from '@/src/lib/rhinestone-engine/quality/artworkQuality';
import { checkExportReadiness, importSvgArtwork, type RhinestoneTemplate } from '@/src/lib/rhinestone-engine/index';

function pack(t: RhinestoneTemplate) {
  const pts = t.stones.map(s => [s.center.x, s.center.y, s.stoneSize, s.holeDiameterMm, s.metadata?.layerColour ?? '', s.metadata?.partId ?? '']);
  const min = minimumHoleGap(t.stones);
  return { pts, gap: Number.isFinite(min) ? min : null, issues: [...new Set(checkExportReadiness(t).issues.map(i => i.code))] };
}
async function run() {
  const results = [];
  for (const test of jobs) {
    const source = test.source(), artwork = await sizeLayers(source);
    const shapes = artwork.placedShapes?.map(s => ({ lines: s.polylines, fill: s.fill, stroke: s.stroke, width: s.strokeWidthMm, rule: s.fillRule })) ??
      artwork.layers.map(l => ({ lines: extractContours(buildRegionField(l.mask), 0).map(c => ({ points: c.points, closed: true })), fill: l.colour, stroke: null, width: 0, rule: 'evenodd' }));
    const variants = [];
    for (const [small, large] of pairs) {
      const result = await compareSizes({ artwork, small, large });
      const { auto, required, alternatives, ...audit } = result;
      const legacy = createArtworkTemplate({
        id: 'reference', name: test.name, look: 'solid', stoneSize: large, edgeStoneSize: small,
        widthMm: source.widthMm, densityPreset: 'standard', ...(source.type === 'svg' ? { shapes: importSvgArtwork(source.svg).shapes } : { layers: artwork })
      });
      const old = await generateAndResolveTemplate({ sourceTool: 'svg', generateTemplate: () => legacy.template });
      const choices: Record<string, ReturnType<typeof pack> & { focus?: { x: number; y: number }; methods?: string[]; selected?: NonNullable<typeof auto>['selections'] }> = { legacy: pack(old.template!) };
      const aliases: Record<string, string> = {};
      const signatures = new Map<string, string>();
      for (const [key, c] of Object.entries({ required, auto, ...alternatives })) {
        if (!c) continue;
        const signature = JSON.stringify(c.template.stones.map(s => [s.center.x, s.center.y, s.stoneSize]));
        const same = signatures.get(signature);
        if (same) { aliases[key] = same; continue; }
        signatures.set(signature, key);
        choices[key] = { ...pack(c.template), focus: c.focus, selected: c.selections, methods: c.selections.map(s => s.method) };
      }
      variants.push({ small: spec(small), large: spec(large), audit, choices, aliases, legacySizes: old.sizes });
      console.error(test.id, small, large, old.sizes?.final, auto?.counts, required?.counts, required?.signature, result.reason ?? '');
    }
    results.push({ id: test.id, name: test.name, width: source.widthMm, type: source.type, shapes, variants });
  }
  const json = JSON.stringify(results);
  if (process.argv.includes('--html')) {
    const view = readFileSync('scripts/size-view.html', 'utf8');
    process.stdout.write(view.replace('__SIZE_REPORT__', () => json.replaceAll('<', '\\u003c')));
  } else process.stdout.write(json + '\n');
}
run().catch(e => { console.error(e); process.exitCode = 1; });
