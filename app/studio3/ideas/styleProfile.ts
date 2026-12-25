/** Portable visual features only. Never project contents, file identifiers or user prompts. */
export type StyleProfile = {
  version: 1;
  count: number;
  palette: string[];
  contrast: number;
  density: number;
  detail: number;
  words: string;
};
export type Raster = { widthPx: number; heightPx: number; rgba: ArrayLike<number> };
type RGB = [number, number, number];
const key = 'rhinestone-studio3.visual-style.v1';
export const styleEvent = 'studio3:visual-style';
export const styleLimit = 24;
const hex = (rgb: RGB) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const channels = (color: string): RGB => [
  parseInt(color.slice(1, 3), 16),
  parseInt(color.slice(3, 5), 16),
  parseInt(color.slice(5, 7), 16),
];
const difference = (a: RGB, b: RGB) =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const colourWords = (color: string) => {
  const [r, g, b] = channels(color);
  const high = Math.max(r, g, b);
  const span = high - Math.min(r, g, b);
  if (span < 30) return high > 222 ? 'white' : high < 56 ? 'black' : 'grey';
  const hue =
    (360 + 60 * (high === r ? (g - b) / span : high === g ? 2 + (b - r) / span : 4 + (r - g) / span)) % 360;
  return hue < 15 || hue >= 343
    ? g > 95 && b > 95
      ? 'pink'
      : 'red'
    : hue < 42
      ? 'orange'
      : hue < 72
        ? 'yellow'
        : hue < 164
          ? 'green'
          : hue < 193
            ? 'teal'
            : hue < 252
              ? 'blue'
              : hue < 292
                ? 'purple'
                : 'pink';
};
type Features = Omit<StyleProfile, 'words' | 'version'>;
function describe({ contrast, density, detail, palette }: Features) {
  const colors = [...new Set(palette.map(colourWords))].slice(0, 3);
  return [
    contrast > 0.6 ? 'high contrast' : contrast > 0.26 ? 'balanced contrast' : 'soft contrast',
    density > 0.48 ? 'solid shapes' : density < 0.18 ? 'generous negative space' : 'balanced coverage',
    detail > 0.13 ? 'intricate fine lines' : detail > 0.045 ? 'clean contour lines' : 'simple bold shapes',
    colors.join(' and ') + ' palette',
  ].join(', ');
}

function inspect({ widthPx: w, heightPx: h, rgba }: Raster) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    Math.min(w, h) < 1 ||
    Math.max(w, h) > 4096 ||
    rgba.length !== w * h * 4
  )
    throw Error('En referens har ogiltiga mått.');
  const width = Math.min(80, w),
    height = Math.min(80, h);
  const pixels: RGB[] = [];
  const edge: number[][] = [[], [], []];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = (Math.floor(((y + 0.5) * h) / height) * w + Math.floor(((x + 0.5) * w) / width)) * 4;
      const a = rgba[p + 3] / 255;
      const ch = (k: number) => Math.round(rgba[p + k] * a + 255 * (1 - a));
      const rgb: RGB = [ch(0), ch(1), ch(2)];
      if (rgb.some((v) => !Number.isFinite(v) || v < 0 || v > 255)) throw Error('Ogiltigt färgvärde i bilden.');
      pixels.push(rgb);
      if (!x || !y || x === width - 1 || y === height - 1) rgb.forEach((value, i) => edge[i].push(value));
    }
  const background = edge.map((values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]) as RGB;
  const deltas = pixels.map((p) => difference(p, background));
  const sorted = [...deltas].sort((a, b) => a - b);
  const contrast = sorted[Math.floor(sorted.length * 0.98)] / 255;
  const cut = Math.max(16, contrast * 255 * 0.28);
  const histogram = new Map<number, { rgb: RGB; n: number }>();
  let ink = 0,
    edges = 0;
  for (const [i, rgb] of pixels.entries()) {
    if (i % width && difference(rgb, pixels[i - 1]) > cut) edges++;
    if (i >= width && difference(rgb, pixels[i - width]) > cut) edges++;
    if (deltas[i] < cut) continue;
    ink++;
    const bin = (rgb[0] >> 5) * 64 + (rgb[1] >> 5) * 8 + (rgb[2] >> 5);
    const record = histogram.get(bin) ?? { rgb: [0, 0, 0] as RGB, n: 0 };
    record.n++;
    rgb.forEach((v, j) => (record.rgb[j] += v));
    histogram.set(bin, record);
  }
  const colours = [...histogram.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map(({ rgb, n }) => ({ rgb: rgb.map((v) => v / n) as RGB, weight: n / ink }));
  if (!colours.length) colours.push({ rgb: background, weight: 1 });
  return { contrast, density: ink / pixels.length, detail: edges / (2 * pixels.length), colours };
}

/** Learn a compact visual prototype. Each approved reference contributes equal total weight. */
export function learnStyle(images: Raster[]): StyleProfile {
  if (!images.length || images.length > styleLimit) throw Error('Välj mellan 1 och ' + styleLimit + ' bilder.');
  const rows = images.map(inspect);
  const bins: { rgb: RGB; weight: number }[] = [];
  const samples = rows
    .flatMap((r) => r.colours)
    .sort((a, b) => b.weight - a.weight || hex(a.rgb).localeCompare(hex(b.rgb)));
  for (const { rgb, weight } of samples) {
    const bin = bins.find((a) => difference(a.rgb, rgb) < 40);
    if (!bin) bins.push({ rgb: [...rgb], weight });
    else {
      rgb.forEach((v, j) => (bin.rgb[j] = (bin.rgb[j] * bin.weight + v * weight) / (bin.weight + weight)));
      bin.weight += weight;
    }
  }
  const avg = (key: 'contrast' | 'density' | 'detail') =>
    Math.round((1000 * rows.reduce((sum, r) => sum + r[key], 0)) / rows.length) / 1000;
  const features = {
    count: rows.length,
    palette: bins
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 5)
      .map(({ rgb }) => hex(rgb)),
    contrast: avg('contrast'),
    density: avg('density'),
    detail: avg('detail'),
  };
  return { version: 1, ...features, words: describe(features) };
}

export function parseStyleProfile(value: unknown): StyleProfile {
  const invalid = () => Error('Ogiltig stilprofil. Skapa en ny från dina inspirationsbilder.');
  if (!value || typeof value !== 'object') throw invalid();
  const { version, count, palette, contrast, density, detail } = value as StyleProfile;
  if (
    version !== 1 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > styleLimit ||
    !Array.isArray(palette) ||
    !palette.length ||
    palette.length > 5 ||
    !Array.from(palette).every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c)) ||
    ![contrast, density, detail].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
  )
    throw invalid();
  const safe = { count, palette: palette.map((c) => c.toLowerCase()), contrast, density, detail };
  // Regenerate the words even when a portable file supplies its own text.
  return { version: 1, ...safe, words: describe(safe) };
}

export function readStyleProfile(): StyleProfile | null {
  try {
    const text = localStorage.getItem(key);
    return text && text.length <= 2000 ? parseStyleProfile(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}
export function writeStyleProfile(profile: StyleProfile | null): void {
  const text = profile === null ? null : JSON.stringify(parseStyleProfile(profile));
  try {
    if (text) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
  } catch {
    throw Error('Webbläsaren tillåter inte att stilprofilen sparas. Kontrollera lokal lagring.');
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(styleEvent));
}
