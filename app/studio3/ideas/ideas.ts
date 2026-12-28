import {
  applyIdea,
  cleanRecipe,
  dimensionChanges,
  imageLimits,
  hues,
  ideaMode,
  kinds,
  styles,
  sizes,
  typeRequest,
  variations,
} from '../../../studio2/atelierRecipes';
import { thinStones } from '../../../src/lib/rhinestone-engine/project/studioGeometry';
import { requestedInstructions } from '../../../studio2/atelierInstructions.mjs';
import { buildMotif } from '../../../studio2/atelierBuilder';
import { LARGE_WIDTH_CHANGE, needsSizeReview } from '../../../src/lib/library/designQuality';
import { measureCatalog, type CatalogPoint } from '../../../studio2/catalogMetrics';
import {
  GARMENT_PRINTS,
  garmentPrint,
  printDefaults,
} from '../../../src/lib/rhinestone-engine/allOver/garmentPrints';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '../../../src/lib/rhinestone-engine/profiles/materialProfiles';
import { traceImageSilhouette } from '../../../src/lib/rhinestone-engine/imageTrace/imageTrace';
import { portrait, type FocusArea } from '../../../src/lib/rhinestone-engine/studio3/portrait';
import { portraitStudy } from '../../../src/lib/rhinestone-engine/studio3/portraitStudy';
import { placements } from '../../../src/lib/rhinestone-engine/studio3/spacing';
import { samples } from '../../../src/lib/rhinestone-engine/studio3/brush';
import type { Artwork } from './artwork';
import { createRasterArtworkTemplate } from '../../../src/lib/rhinestone-engine/image/rasterArtworkTemplate';

export type Recipe = ReturnType<typeof cleanRecipe>;
type Dot = { x: number; y: number; d: number; ss: string; color: string };
export type IdeaItem = {
  name: string;
  recipe?: Recipe;
  text?: string;
  placement?: 'pair' | 'left' | 'right' | 'center' | 'edges';
  review?: { omitted: number; total: number };
  pairLayout?: 'row' | 'stack';
  displayDiameter?: number;
  displaySizes?: Record<string,number>;
  displayHoles?: boolean;
  showColors?: boolean;
  ss?: string;
  dots?: Dot[];
  width?: number;
  height?: number;
};
const profile = getDefaultMaterialProfile();
const crystal = '#ecf3ff';
export const base = cleanRecipe({ width: 96, ss: 'SS6', decoration: 'none', budget: 400 });
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const kindIds = Object.keys(kinds) as Recipe['kind'][];
const motif = (recipe: Recipe, placement?: IdeaItem['placement']): IdeaItem => ({
  name: kinds[recipe.kind],
  recipe: { ...recipe, pair: false },
  placement: recipe.pair ? 'pair' : placement,
});
function placement(s: string): IdeaItem['placement'] {
  if (/båda|bakfickorna|spegelpar|vardera/i.test(s)) return 'pair';
  if (/vänst|left/i.test(s)) return 'left';
  if (/hög(?:er|ra)|right/i.test(s)) return 'right';
  if (/kanterna|sidorna/i.test(s)) return 'edges';
  if (/mitt|centr/i.test(s)) return 'center';
}
export const imageHint = 'Prova att skapa en AI-bild eller sök efter motivet i biblioteket.';
export function exact(value: string, width = 160, ss = 'SS6'): IdeaItem {
  const text = value.trim();
  if (!text) throw Error('Skriv ordet som ska stå på plagget.');
  if (text.length > 64) throw Error('Använd högst 64 tecken per textlager.');
  if (!Number.isFinite(width) || width < 10 || width > 1200)
    throw Error('Välj en bredd mellan 10 och 1 200 mm.');
  return { name: text, text, width, ss };
}
export function plan(
  input: string,
  selected = '',
  reply: Partial<Recipe> = {},
  initial?: Recipe
): IdeaItem[] {
  const prompt = input.trim();
  if (!prompt) return [];
  // Preserve spelling before tokenizing the motif or looking for layer separators.
  const text =
    typeRequest(prompt) ??
    (/^.+?\s+i (?:ett )?(?:fet|bold|tjock)/i.test(prompt) && ideaMode(prompt, base) === 'image'
      ? typeRequest('Skriv ' + prompt)
      : null);
  if (text?.illustration) throw Error(imageHint);
  if (text && text.text.length > 64) throw Error('Använd högst 64 tecken per textlager.');
  const subject = text?.context ?? prompt;
  const editing =
    /^(?:byt|ersätt|gör den|ändra|ta bort|lägg till|mer|mindre|utan|med|färre|fler|minska|öka|sänk|höj|behåll|bredd|max|högst|ss|[+-]?\d)/i.test(
      subject.trim()
    );
  const where = placement(subject) ?? (editing && initial?.pair ? 'pair' : undefined);
  const word = text && { ...exact(text.text, text.width, text.ss), placement: where };
  if (word && !text.subject) return [word];
  const kind = initial?.kind ?? kindIds.find((k) => fold(selected).startsWith(fold(kinds[k])));
  const current = cleanRecipe({ ...base, ...(editing ? initial : {}), kind: kind ?? base.kind, pair: false });
  const layers = subject.split(/\s*(?:\+|\n|\boch\b|\bsamt\b)\s*/i);
  const parts =
    layers.length > 1 &&
    layers.every((s) => ideaMode(s, base) === 'form' && !/^\d+\s*(?:mm|cm|stenar)/i.test(s))
      ? layers
      : [subject];
  if (parts.length > 8) throw Error('Använd högst åtta lager åt gången.');
  const items = parts.map((part) => {
    const swap = /^(?:byt|ersätt) (stjärn\p{L}*|hjärt\p{L}*) (?:mot|med|till) (.+)$/iu.exec(part);
    const detail = swap && kind && kind !== 'star' && kind !== 'heart';
    const request = detail ? 'lägg till ' + swap[2] : part;
    const fixed = requestedInstructions(request, current) as Partial<Recipe>;
    const changes =
      Object.keys(fixed).some((k) => !['width', 'ss', 'budget'].includes(k)) || /[0-9]/.test(request);
    if (ideaMode(request, current) === 'image' || (!text && !fixed.kind && (!kind || !changes)))
      throw Error(imageHint);
    const recipe = applyIdea(current, { ...reply, kind: text?.subject ?? current.kind }, request);
    return motif(recipe, placement(request) ?? where);
  });
  if (word) {
    if (text.position === 'above') items.unshift(word);
    else items.push(word);
  }
  return items;
}
export function drawRecipe(recipe: Recipe) {
  const d = getRecommendedHoleDiameter(recipe.ss);
  const { stones, width, height } = buildMotif(recipe, d, profile.minimumEdgeSpacingMm);
  return {
    width,
    height,
    dots: stones.map((p) => ({
      x: p.x,
      y: p.y,
      d,
      ss: recipe.ss,
      color: p.accent ? hues[recipe.hue][1] : crystal,
    })),
  };
}
export function variants(items: IdeaItem[]) {
  if (!items.some((i) => i.recipe)) return [items];
  const seen = new Set<string>(),
    result: IdeaItem[][] = [];
  for (let i = 0; i < 10 && result.length < 3; i++) {
    const option = items.map((item) =>
      item.recipe ? { ...item, recipe: variations(item.recipe)[i] } : item
    );
    const key = JSON.stringify(option.map((item) => (item.recipe ? drawRecipe(item.recipe).dots : [])));
    if (!seen.has(key)) {
      seen.add(key);
      result.push(option);
    }
  }
  return result;
}
function fromPoints(name: string, points: CatalogPoint[], compact = false): IdeaItem {
  if (!points.length) throw Error('Inga stenar hittades. Prova ett tydligare motiv.');
  const { scale } = measureCatalog(points);
  if (!scale) throw Error('Mallen innehåller överlappande hål.');
  // Increase spacing if required, never scale the physical holes.
  const factor = compact ? scale : Math.max(1, scale);
  const dots = points.map(([x, y, color, ss, d]) => ({
    x: x * factor,
    y: y * factor,
    ss,
    d,
    color: color ?? crystal,
  }));
  const { cx, cy, ow, oh } = measureCatalog(dots.map((p) => [p.x, p.y, p.color, p.ss, p.d]));
  if (Math.max(ow, oh) > 3000) throw Error('Mallen är för stor. Välj en mindre mall.');
  for (const dot of dots) {
    dot.x -= cx - ow / 2;
    dot.y -= cy - oh / 2;
  }
  return { name, dots, width: ow, height: oh };
}
export function libraryOption(item: IdeaItem, ss: string, compact: boolean): IdeaItem {
  if (!ss && !compact) return item;
  if (item.recipe) {
    if (!ss || !Object.hasOwn(sizes, ss)) throw Error('Välj en storlek för motivet.');
    const recipe = cleanRecipe({ ...item.recipe, ss });
    if (!drawRecipe(recipe).dots.length) throw Error('Prova mindre stenar.');
    return { ...item, recipe };
  }
  if (!item.dots || (ss && !profile.supportedStoneSizes.some((x) => x === ss)))
    throw Error('Kontrollera vald storlek.');
  const diameter = ss ? getRecommendedHoleDiameter(ss as Recipe['ss']) : undefined;
  const next = fromPoints(
    item.name,
    item.dots.map((d) => [d.x, d.y, d.color, ss || d.ss, diameter ?? d.d]),
    compact
  );
  return { ...item, ...next, ss: ss || item.ss };
}
export type BrowseInfo = {
  count: number;
  sizes: Record<string, number>;
  quality: 'original' | 'copy' | 'review' | 'unknown';
  width?: number;
  height?: number;
};
export type Entry = {
  id: string;
  name: string;
  group: string;
  source: 'Studio' | 'Mallpaket' | 'Uppladdat';
  tags: string;
  info?: BrowseInfo;
  create: () => IdeaItem;
};
const groups = { denim: 'Denim', repeat: 'Mönster', bandana: 'Bandana', trim: 'Bårder', pocket: 'Fickor' };
export const library: Entry[] = [
  ...kindIds.map(
    (kind): Entry => ({
      id: 'recipe-' + kind,
      name: kinds[kind],
      group: 'Motiv',
      source: 'Studio',
      tags: kind + ' ' + styles.y2k,
      create: () => motif({ ...base, kind }),
    })
  ),
  ...GARMENT_PRINTS.map(
    (design): Entry => ({
      id: 'print-' + design.id,
      name: design.sv,
      group: groups[design.group],
      source: 'Studio',
      tags: [design.en, design.keywords, design.group].join(' '),
      create: () => {
        const { stones } = garmentPrint({
          ...printDefaults(design, design.id === 'heart-net' ? 'SS6' : 'SS10'),
          seed: 1,
        });
        return fromPoints(
          design.sv,
          stones.map((s) => [
            s.center.x,
            s.center.y,
            typeof s.metadata?.stoneColour === 'string' ? s.metadata.stoneColour : null,
            s.stoneSize,
            s.holeDiameterMm,
          ])
        );
      },
    })
  ),
];
export function search(entries: Entry[], query: string) {
  const terms = fold(query)
    .replace(/(?:bak|byx|jeans)?fick(?:an|a|orna|or)/g, 'fick')
    .replace(/fjarilar/g, 'fjaril')
    .split(/\s+/);
  const aliases = [
    ['fjaril', 'butterfl'],
    ['dodska', 'skull'],
    ['hjart', 'heart'],
    ['stjarn', 'star'],
    ['rosett', 'bow'],
    ['fick', 'pocket'],
    ['ving', 'wing'],
    ['blom', 'flower', 'flover'],
    ['djur', 'animal'],
    ['eld', 'flam'],
    ['hund', 'dog'],
    ['katt', 'cat'],
    ['lapp', 'lips'],
  ];
  const matches = terms.map((t) => aliases.find((group) => group.some((word) => t.startsWith(word))) ?? [t]);
  return entries.filter((e) => {
    const index = fold([e.name, e.tags, e.group, e.source].join(' '));
    return matches.every((words) => words.some((t) => index.includes(t)));
  });
}
type BundleRow = {
  id: string;
  title: string;
  category: string;
  data: string;
  count: number;
  group?: string;
  source?: string;
  metrics?: ReturnType<typeof measureCatalog>;
  styles: [string | null, string, number][];
};
// Index the install-time hints only. Decoding every source point on each
// keystroke would block drawing. A selected card still recomputes its geometry.
function bundleInfo(r: BundleRow): BrowseInfo {
  const m = r.metrics;
  const sizes: Record<string, number> = {};
  if (m?.sizes) {
    for (const ss of profile.supportedStoneSizes)
      if (Number.isSafeInteger(m.sizes[ss]) && m.sizes[ss] > 0 && m.sizes[ss] <= r.count)
        sizes[ss] = m.sizes[ss];
  }
  const quality = r.group === 'original' || r.group === 'copy' || r.group === 'review' ? r.group : 'unknown';
  const valid =
    quality !== 'review' &&
    m &&
    [m.minW, m.minH, m.ow, m.oh].every((n) => Number.isFinite(n) && Number(n) > 0);
  return {
    count: r.count,
    quality,
    sizes,
    ...(valid && { width: Math.max(m.ow, m.minW!), height: Math.max(m.oh, m.minH!) }),
  };
}
function decode(row: BundleRow): IdeaItem {
  const binary = atob(row.data);
  const b = (i: number) => binary.charCodeAt(i);
  const mm = (i: number) => (b(i) + 256 * b(i + 1) + 65536 * b(i + 2)) / 100;
  if (binary.length !== row.count * 8) throw Error('Ogiltig mall.');
  const points: CatalogPoint[] = [];
  for (let i = 0; i < binary.length; i += 8) {
    const style = row.styles[b(i + 6) + 256 * b(i + 7)];
    if (!Array.isArray(style)) throw Error('Okänd sten.');
    const [color, ss, d] = style;
    if (Number.isFinite(d) && (d < 0.5 || d > 12)) throw Error('Håldiameter utanför intervallet 0,5–12 mm.');
    if (
      (color !== null && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) ||
      !profile.supportedStoneSizes.some((x) => x === ss) ||
      !Number.isFinite(d)
    )
      throw Error('Ogiltig sten.');
    points.push([mm(i), mm(i + 3), color, ss, d]);
  }
  const { minW, minH, ow } = measureCatalog(points);
  if (minW && minH && !needsSizeReview(ow, { widthMm: minW, heightMm: minH }))
    return fromPoints(row.title, points);
  // Preserve the source. For an outlying pair, offer a clearly labeled copy
  // and identify exactly how many crowded centres were excluded.
  const largest = points.reduce((size, p) => Math.max(size, p[4]), 0);
  const { place, dots } = placements({
    ss: points[0][3],
    d: largest,
    gap: profile.minimumEdgeSpacingMm + 0.003,
    style: 'raw',
    maxCount: row.count,
  });
  const kept = points.filter(([x, y, , ss, d]) => {
    const before = dots.length;
    place({ x: x * LARGE_WIDTH_CHANGE, y: y * LARGE_WIDTH_CHANGE }, { ss, d });
    return dots.length > before;
  });
  return { ...fromPoints(row.title, kept), review: { omitted: row.count - kept.length, total: row.count } };
}
export function loadBundle(value: unknown): Entry[] {
  const payload = value as { version: number; designs: BundleRow[] };
  if (payload?.version !== 1 || !Array.isArray(payload.designs)) throw Error('Okänt bibliotek.');
  return payload.designs
    .filter(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        /^[\w-]+$/.test(r.id) &&
        typeof r.title === 'string' &&
        r.title.length > 0 &&
        r.title.length < 300 &&
        typeof r.category === 'string' &&
        Number.isSafeInteger(r.count) &&
        r.count > 0 &&
        r.count <= 40000 &&
        Array.isArray(r.styles) &&
        typeof r.data === 'string' &&
        r.data.length === 4 * Math.ceil((8 * r.count) / 3)
    )
    .map((r) => ({
      id: 'bundle-' + r.id,
      name: r.title,
      group: r.category,
      source: r.id.startsWith('upload-') ? 'Uppladdat' : 'Mallpaket',
      tags: [
        'bundle',
        r.title,
        typeof r.source === 'string' ? r.source.slice(-260).split(/[\\/]/).at(-1) : '',
      ].join(' '),
      info: bundleInfo(r),
      create: () => decode(r),
    }));
}

export type ImageSettings = { ss: Recipe['ss']; width?: number; budget?: number };
export function imageSettings(prompt: string): ImageSettings {
  const current = cleanRecipe({ ...base, width: 240, budget: imageLimits.budget }, true);
  const changes = dimensionChanges(prompt, current);
  const values = applyIdea(current, {}, prompt, true);
  return {
    ss: values.ss,
    ...(Object.hasOwn(changes, 'width') && { width: values.width }),
    ...(Object.hasOwn(changes, 'budget') && { budget: values.budget }),
  };
}
export function rasterItem(
  image: Artwork,
  name: string,
  width: number,
  ss: Recipe['ss'],
  threshold = 165,
  invert = false,
  contour: boolean | 'detail' = false,
  budget = imageLimits.budget,
  colors: 1 | 3 = 1,
  focus?: readonly FocusArea[]
) {
  return rasterVariant({ image, name, width, ss, threshold, invert, contour, colors, budget, focus }).item;
}

type VariantRequest = {
  image: Artwork;
  name: string;
  width: number;
  ss: Recipe['ss'];
  threshold: number;
  invert: boolean;
  contour: boolean | 'detail';
  colors: 1 | 3;
  budget?: number;
  focus?: readonly FocusArea[];
  study?: ReturnType<typeof portraitStudy>;
  density?: number;
};

// Keep source coordinates until stock limits have been applied. Only the
// existing, recentered item crosses the boundary into a project or library.
export function rasterVariant(request: VariantRequest) {
  const { name, width, ss, contour, study, budget = imageLimits.budget } = request;
  const { points, fullCount } = convert(request);
  const item = fromPoints(name, points);
  const dots = item.dots!;
  const selected = dots.length > budget ? thinStones(dots, budget).map((i) => dots[i]) : dots;
  const final =
    selected === dots
      ? item
      : fromPoints(
          name,
          selected.map((p) => [p.x, p.y, p.color, p.ss, p.d])
        );
  const dx = points[0][0] - dots[0].x;
  const dy = points[0][1] - dots[0].y;
  const aligned = study ? selected.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) : undefined;
  const span = contour === 'detail' ? width : width - getRecommendedHoleDiameter(ss);
  const quality = aligned && study?.inspect(aligned, span);
  // Keep comparison geometry in the complete image frame instead of zooming
  // each tightly cropped result independently. It is never stored on the layer.
  const ratio = request.image.heightPx / request.image.widthPx;
  const inset = (width - span) / 2;
  const comparison = aligned && {
    name, width, height: width * ratio, displayHoles: true,
    dots: aligned.map((p) => ({...p, x:p.x+inset, y:p.y+inset*ratio})),
  };
  return { item: final, comparison, quality, fullCount: fullCount ?? points.length };
}
function convert({
  image,
  name,
  width,
  ss,
  threshold,
  invert,
  contour,
  colors,
  budget = imageLimits.budget,
  focus,
  density,
  study,
}: VariantRequest): { points: CatalogPoint[]; fullCount?: number } {
  if (!Number.isFinite(width) || width < 40 || width > imageLimits.width)
    throw Error('Välj en bildbredd mellan 40 och 1 200 mm.');
  const hole = getRecommendedHoleDiameter(ss);
  if ((image.heightPx * width) / image.widthPx > 1200)
    throw Error('Bilden blir för hög. Välj en mindre bredd.');
  const allowed = (x: number, y: number, span: number) => {
    if (!image.alpha) return true;
    const col = Math.max(0, Math.min(image.widthPx - 1, Math.floor((x * image.widthPx) / span)));
    const row = Math.max(0, Math.min(image.heightPx - 1, Math.floor((y * image.widthPx) / span)));
    return image.alpha[row * image.widthPx + col] > 0;
  };
  if (contour === 'detail') {
    if (!Number.isInteger(budget) || budget < 1 || budget > imageLimits.budget)
      throw Error('Kontrollera stengränsen. Välj ett heltal mellan 1 och 40 000.');
    let dots = portrait(image, {
      focus,
      width,
      ss,
      d: hole,
      gap: profile.minimumEdgeSpacingMm + 0.005,
      threshold,
      invert,
    });
    if (image.alpha) dots = dots.filter((dot) => allowed(dot.x, dot.y, width));
    const fullCount = dots.length;
    if (density !== undefined && study) {
      dots = study.shade(dots, density, budget);
    } else if (dots.length > budget) {
      // Reflows and direct imports may omit the preview study. Match its
      // stock allocation while the centres are still in source coordinates.
      const analysis = study ?? portraitStudy(image, { width, d: hole, threshold, invert, focus });
      dots = analysis.limit(dots, budget);
    }
    if (dots.length > imageLimits.budget)
      throw Error('Fler än 40 000 stenar. Minska bredden eller välj större stenar.');
    return { fullCount, points: dots.map((p) => [p.x, p.y, null, p.ss, p.d]) };
  }
  if (contour) {
    // Follow the ink itself so fine lines survive even when narrower than one hole.
    const { polylines } = traceImageSilhouette({
      image,
      threshold,
      invert,
      targetWidthMm: width - hole,
      minAreaMm2: 0.6,
    });
    const { place, dots, gap } = placements({
      ss,
      d: hole,
      gap: profile.minimumEdgeSpacingMm + 0.005,
      style: 'raw',
      maxCount: 40000,
    });
    for (const path of polylines) {
      for (const p of samples(path.points.slice(0, -1), true, hole + gap + 0.01, 40000)) place(p);
    }
    if (dots.length >= 40000) throw Error('Välj en mindre bredd eller större stenar.');
    return { points: dots.map((s) => [s.x, s.y, null, ss, hole]) };
  }
  const { template } = createRasterArtworkTemplate({
    image,
    name,
    stoneSize: ss,
    targetWidthMm: width - hole,
    spacingMm: hole + profile.minimumEdgeSpacingMm + 0.01,
    threshold,
    detail: 160,
    invert,
    colorCount: colors,
    maxStones: 40000,
  });
  return {
    // Neighbour averaging must never fill a cut-out at a candidate centre.
    points: template.stones
      .filter(({ center }) => allowed(center.x, center.y, width - hole))
      .map((s) => [
        s.center.x,
        s.center.y,
        colors > 1 && typeof s.metadata?.fill === 'string' ? s.metadata.fill : null,
        ss,
        hole,
      ]),
  };
}
export const onMac = () =>
  typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);
export const localLandmarks = () => onMac() && ['3031', '3033'].includes(location.port);
export async function localCall(
  endpoint: 'status' | 'text' | 'image' | 'crystal' | 'landmarks' | 'vision' | 'compose',
  signal: AbortSignal,
  data?: object
) {
  if (!onMac() || (endpoint === 'landmarks' && !localLandmarks()))
    throw Error('Starta den lokala studion för AI.');
  const response = await fetch('/_atelier/' + endpoint, {
    signal,
    mode: 'same-origin',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'X-Studio-Local': '1', 'Content-Type': 'application/json' },
    method: data ? 'POST' : 'GET',
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 409) throw Error('Datorn skapar redan ett förslag. Vänta en stund och prova igen.');
  if (response.status === 504) throw Error('Det tog för lång tid. Försök igen.');
  if (!response.ok && endpoint === 'vision') {
    if (response.status === 503)
      throw Error('Bildanalysen är inte redo. Starta om Studio 3 eller fortsätt med de lokala verktygen.');
    if (response.status === 502)
      throw Error('Crystal fick inget komplett bildsvar. Prova igen med en kort fråga.');
    throw Error('Det gick inte att läsa bilden. Välj en annan bild eller försök igen.');
  }
  if (!response.ok) throw Error('Den lokala modellen svarade inte. Prova igen.');
  return (await response.json()) as {
    text?: boolean;
    image?: unknown;
    recipe?: Recipe;
    imagePrompt?: string;
    vision?: boolean;
    analysis?: unknown;
    drawing?: unknown;
    intent?: string;
    areas?: unknown;
  };
}
