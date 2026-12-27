import { upload, type Picture } from '../../ideas/pictures';
import { channels, learnStyle } from '../../ideas/styleProfile';
import { sanitizeTaste, tasteLimit, type Taste } from '../styleMemory';
import { reviewImage } from '../visionClient';

export const roles = ['placement', 'mood', 'colour'] as const;
export type Role = (typeof roles)[number];
export const roleName = { placement: 'Placering', mood: 'Stämning', colour: 'Färg' };
const prompt: Record<Role, string> = {
  placement: 'Beskriv bara placering, riktning och fördelning av tomrum i style. Högst sex ord.',
  mood: 'Beskriv bara stämning, linjernas karaktär och uttryck i style. Högst sex ord.',
  colour: 'Beskriv bara färgtoner och kontrast i style. Högst sex ord. Ange bildens färger i palette.',
};

export type ReferenceImage = {
  reference: string;
  role: Role;
  local: Record<Role, string>;
  palette: string[];
  words: string;
  reviewed: boolean;
};

// A coarse centre of mass is enough for placement words. Do not pass the
// bitmap, an inferred path or any physical coordinates to the drawing model.
function placement({ image, initial }: Picture) {
  const { widthPx: w, heightPx: h, rgba } = image;
  const threshold = initial?.threshold ?? 165;
  let count = 0,
    cx = 0,
    cy = 0;
  const step = Math.max(1, Math.ceil(Math.max(w, h) / 96));
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const i = 4 * (y * w + x);
      const tone = rgba[i] * 0.2126 + rgba[i + 1] * 0.7152 + rgba[i + 2] * 0.0722;
      if (initial?.invert ? tone < threshold : tone > threshold) continue;
      cx += (x + 0.5) / w;
      cy += (y + 0.5) / h;
      count++;
    }
  if (!count) return 'jämn fördelning';
  const horizontal = cx / count < 0.39 ? 'till vänster' : cx / count > 0.61 ? 'till höger' : '';
  const vertical = cy / count < 0.39 ? 'upptill' : cy / count > 0.61 ? 'nedtill' : '';
  return ['tyngdpunkt', vertical, horizontal, !vertical && !horizontal && 'i mitten']
    .filter(Boolean)
    .join(' ');
}

export async function readReference(file: File, role: Role): Promise<ReferenceImage> {
  const image = await upload(file);
  const { contrast, detail, density, palette } = learnStyle([image.raw ?? image.image]);
  const coverage = density < 0.18 ? 'luftig' : density > 0.48 ? 'tät' : 'balanserad';
  const line = detail > 0.13 ? 'många små detaljer' : detail > 0.045 ? 'tydliga linjer' : 'enkla former';
  const [r, g, b] = channels(palette[0]);
  const tone = Math.max(r, g, b) - Math.min(r, g, b) < 30 ? 'neutral' : r > b ? 'varm' : 'kall';
  const local = {
    placement: placement(image),
    mood: coverage + ', ' + line,
    colour:
      tone +
      ' palett, ' +
      (contrast > 0.6 ? 'stark kontrast' : contrast < 0.26 ? 'mjuk kontrast' : 'medelkontrast'),
  };
  // Drop the File, name, full-size preview and raster as soon as possible.
  return { role, local, palette, words: local[role], reviewed: false, reference: image.reference };
}

export async function analyzeReference(row: ReferenceImage, signal: AbortSignal) {
  const result = await reviewImage(
    { mode: 'style', reference: row.reference, prompt: prompt[row.role] },
    signal
  );
  signal.throwIfAborted();
  // Keep the actual sampled colours visible even when the model suggests a different palette.
  return { ...row, words: result.words.slice(0, 70), reviewed: true };
}

function shorten(words: string, max: number) {
  if (words.length <= max) return words;
  const text = words.slice(0, max);
  return (text.lastIndexOf(' ') > max / 2 ? text.slice(0, text.lastIndexOf(' ')) : text).replace(
    /[,.-]+$/,
    ''
  );
}

export function combinedTaste(rows: ReferenceImage[], profile?: Taste): Taste | undefined {
  if (!rows.length) return sanitizeTaste(profile);
  const parts = rows.map((row) => ({ label: roleName[row.role], words: row.words.trim() }));
  if (profile) parts.push({ label: 'Inspiration', words: profile.words });
  const active = parts.filter((part) => part.words);
  // Leave room for each role before applying the shared style-memory bound.
  const available = tasteLimit - active.reduce((n, part) => n + part.label.length + 5, -2);
  const limit = Math.floor(available / Math.max(1, active.length));
  const words = active.map(({ label, words }) => label + ' · ' + shorten(words, limit)).join(', ');
  const colours = rows.filter((row) => row.role === 'colour');
  const sources = colours.length ? colours : profile ? [profile, ...rows] : rows;
  return sanitizeTaste({
    words: words || 'färger från referensbilder',
    palette: sources.flatMap((row) => row.palette),
  });
}
