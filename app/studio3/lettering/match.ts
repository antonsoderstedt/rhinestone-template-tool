import { makeText } from '../lettering';
import { prepareArtwork } from '../ideas/artwork';
import { bounds, isArabic, type Point } from '../project';

const W = 176,
  H = 56;
type Source = { widthPx: number; heightPx: number; rgba: Uint8ClampedArray };
function descriptor(aspect: number, ink: Uint8Array, limitation = '') {
  const edge = new Uint8Array(W * H);
  for (let i = 0; i < ink.length; i++)
    if (ink[i] && (!(i % W) || i % W === W - 1 || !ink[i - 1] || !ink[i + 1] || !ink[i + W] || !ink[i - W]))
      edge[i] = 1;
  return { aspect, ink, edge, limitation };
}
type Sample = ReturnType<typeof descriptor>;

// Reference pixels are used only to compare silhouettes. Never use these
// masks as cut geometry. The chosen editable font supplies all contours.
export function photoSample(source: Source, invert = false): Sample {
  const { widthPx: w, heightPx: h } = source;
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 8 ||
    h < 8 ||
    w * h > 4_000_000 ||
    source.rgba.length !== 4 * w * h
  )
    throw Error('Välj en tydligare bild av ett ord.');
  const prepared = prepareArtwork(source);
  const pixels = prepared.image.rgba;
  const raw = new Uint8Array(w * h);
  const row = new Uint32Array(h),
    col = new Uint32Array(w);
  let count = 0,
    foreground = 0,
    background = 0;
  for (let i = 0; i < raw.length; i++) {
    const t = Math.round(0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2]);
    if (t <= prepared.threshold === (invert !== prepared.invert)) {
      background += t;
      continue;
    }
    foreground += t;
    raw[i] = 1;
    row[Math.floor(i / w)]++;
    col[i % w]++;
    count++;
  }
  const first = (v: Uint32Array) =>
    v.findIndex((n) => n >= Math.max(1, Math.min(4, Math.ceil(count * 0.00015))));
  const l = first(col),
    t = first(row),
    width = w - l - first(col.reverse()),
    height = h - t - first(row.reverse());
  if (count < 15 || count > w * h * 0.92 || l < 0 || t < 0 || width < 6 || height < 6)
    throw Error('Inga tydliga bokstäver hittades. Beskär bilden tätare runt ordet.');
  const ink = new Uint8Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++)
      ink[j * W + i] =
        raw[(t + Math.floor(((j + 0.5) * height) / H)) * w + l + Math.floor(((i + 0.5) * width) / W)];
  const contrast = Math.abs(foreground / count - background / (w * h - count));
  const limitation =
    l === 0 || t === 0 || l + width === w || t + height === h
      ? 'Motivet når bildens kant. Ta med hela ordet och lite tyg runtom. Kontrollera också ljus och mörk text.'
      : height < 18
        ? 'Bokstäverna har få bildpunkter på höjden. Ta en närmare bild av hela ordet.'
        : contrast < 36
          ? 'Bilden har låg kontrast. Prova en ny bild i jämnt ljus utan reflexer.'
          : '';
  return descriptor(width / height, ink, limitation);
}

export function outlineSample(rings: Point[][]): Sample {
  const { x, y, w, h } = bounds(rings.flat());
  if (!w || !h) throw Error('Saknar synliga bokstäver.');
  const ink = new Uint8Array(W * H);
  for (let row = 0; row < H; row++) {
    const level = y - h / 2 + ((row + 0.5) * h) / H;
    const hit: number[] = [];
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length];
        if (a.y > level === b.y > level) continue;
        const cut = a.x + ((level - a.y) * (b.x - a.x)) / (b.y - a.y);
        hit.push(Math.max(0, Math.min(W, Math.ceil(W * ((cut - x) / w + 0.5) - 0.5))));
      }
    hit.sort((a, b) => a - b);
    for (let i = 1; i < hit.length; i += 2) ink.fill(1, row * W + hit[i - 1], row * W + hit[i]);
  }
  return descriptor(w / h, ink);
}
function dice(a: Uint8Array, b: Uint8Array) {
  let total = 0,
    overlap = 0;
  for (let i = 0; i < a.length; i++) {
    total += a[i] + b[i];
    overlap += a[i] & b[i];
  }
  return total ? (2 * overlap) / total : 0;
}
export function similarity(a: Sample, b: Sample) {
  return (
    0.65 * dice(a.ink, b.ink) +
    0.2 * dice(a.edge, b.edge) +
    0.15 * Math.min(a.aspect / b.aspect, b.aspect / a.aspect)
  );
}
export type FontMatch = { id: string; score: number; rings: Point[][] };
// Scores compare silhouettes, edges and proportions. They are not calibrated
// probabilities. Even a close match is a suggestion from the local catalogue.
function adviceFor(photo: Sample, word: string, best: FontMatch[]) {
  const [first, second] = best;
  let reason = photo.limitation;
  if (!reason && !second) reason = 'Bara en stil kunde visa ordet. Jämför gärna med fler lokala typsnitt.';
  if (!reason && new Set(word.toLowerCase().match(/[\p{L}\p{N}]/gu)).size < 2)
    reason = 'Prova ett längre ord med olika bokstäver eller siffror för en tydligare jämförelse.';
  if (!reason && first.score < 0.85)
    reason =
      'Originalet kan saknas bland stilarna. Kontrollera stavningen och prova ett foto utan veck eller reflexer.';
  if (!reason && first.score - second.score < 0.07)
    reason = 'Flera stilar har liknande former. Jämför öppningar och ändar i bokstäverna.';
  return {
    uncertain: !!reason,
    message: reason || 'Den första stilen ligger närmast i form. Kontrollera bokstäverna innan du väljer.',
  };
}
export async function compareFonts(
  photo: Sample,
  word: string,
  ids: string[],
  signal: AbortSignal,
  progress?: (n: number) => void
) {
  if (!word.trim()) throw Error('Skriv ordet som står på bilden.');
  if (isArabic(word)) throw Error('Tajawal Bold används för arabiska namn. Matchning jämför latinsk text.');
  const best: FontMatch[] = [];
  let skipped = 0;
  const candidates = [...new Set(ids)];
  for (const [i, id] of candidates.entries()) {
    signal.throwIfAborted();
    try {
      const layer = await makeText(word, 120, id);
      const rings = layer.rings!;
      const score = similarity(photo, outlineSample(rings));
      best.push({ id, score, rings });
      best.sort((a, b) => b.score - a.score);
      if (best.length > 3) best.pop();
    } catch {
      skipped++;
    }
    signal.throwIfAborted();
    progress?.(i + 1);
    if (i % 3 === 2) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  if (!best.length) throw Error('Inget lokalt typsnitt kunde visa hela ordet. Kontrollera tecknen.');
  return { best, checked: candidates.length - skipped, skipped, advice: adviceFor(photo, word, best) };
}
