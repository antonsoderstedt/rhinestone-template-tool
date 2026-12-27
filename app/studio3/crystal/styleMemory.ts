import { useMemo, useSyncExternalStore } from 'react';
import { channels } from '../ideas/styleProfile';
import type { Layer } from '../project';

export type Taste = { words: string; palette: string[] };
export const tasteLimit = 180;
const key = 'rhinestone-studio3.crystal-style.v1';
const changed = 'studio3:crystal-style';
const color = (value: unknown): value is string => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);

/** Keep only a short, visible image prompt suffix and up to five swatches. */
export function sanitizeTaste(input: unknown): Taste | undefined {
  if (!input || typeof input !== 'object') return;
  const { words, palette } = input as Partial<Taste>;
  if (typeof words !== 'string') return;
  const clean = words
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}<>]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, tasteLimit)
    .replace(/\p{Cs}/gu, '')
    .trimEnd();
  if (!clean) return;
  const colors = Array.isArray(palette) ? palette.filter(color).map((v) => v.toLowerCase()) : [];
  return { words: clean, palette: [...new Set(colors)].slice(0, 5) };
}

export function readTaste(): Taste | undefined {
  try {
    const text = localStorage.getItem(key);
    if (!text || text.length > 2048) return;
    const data = JSON.parse(text);
    if (data?.version === 1) return sanitizeTaste(data);
  } catch {
    return;
  }
}

export function writeTaste(input: Taste | null) {
  const taste = sanitizeTaste(input);
  if (input !== null && !taste) throw Error('Skriv några stilord först.');
  try {
    if (taste) localStorage.setItem(key, JSON.stringify({ version: 1, ...taste }));
    else localStorage.removeItem(key);
  } catch {
    throw Error('Kunde inte ändra stilminnet. Kontrollera att webbläsaren tillåter lokal lagring.');
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(changed));
}

function listen(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener('storage', notify);
  };
}
const snapshot = () => JSON.stringify(readTaste());
const empty = () => undefined;
export function useTaste(): Taste | undefined {
  const value = useSyncExternalStore(listen, snapshot, empty);
  return useMemo(() => (value ? JSON.parse(value) : undefined), [value]);
}

const tones = {
  '#ecf3ff': 'crystal white',
  '#ff9ed4': 'rose pink',
  '#ce143f': 'ruby red',
  '#9361ef': 'violet',
  '#69b6ff': 'sky blue',
  '#2849de': 'royal blue',
  '#93ead8': 'mint',
  '#f8ce77': 'gold',
  '#262438': 'black',
  '#939393': 'silver grey',
  '#30b67c': 'green',
  '#ff8632': 'orange',
};
function approximateColor(hex: string) {
  const rgb = channels(hex);
  const distance = (code: string) => channels(code).reduce((d, c, i) => d + (c - rgb[i]) ** 2, 0);
  return Object.entries(tones).sort(([a], [b]) => distance(a) - distance(b))[0][1];
}

const fills = new Map([
  ['contour', 'clean outlines'],
  ['outline', 'clean outlines'],
  ['double', 'double outlines'],
  ['flow', 'flowing lines'],
  ['hex', 'dense fill'],
  ['solid', 'solid shapes'],
  ['grid', 'regular grid'],
  ['diagonal', 'diagonal lines'],
  ['pave', 'mixed sizes'],
  ['infill', 'two sizes'],
  ['rings', 'concentric rings'],
  ['spiral', 'spiral lines'],
  ['scatter', 'scattered accents'],
  ['fade', 'gradient'],
  ['fadeDown', 'downward gradient'],
  ['fadeUp', 'upward gradient'],
  ['fadeRadial', 'radial gradient'],
]);

/** Take visual tendencies only. Never reuse a layer's text, subject, ID, or placement. */
export function layerTaste(layer: Layer): Taste {
  const { recipe, dots } = layer;
  let palette = [layer.color];
  if (dots?.length) {
    const counts = new Map<string, number>();
    for (const { color } of dots) counts.set(color, (counts.get(color) ?? 0) + 1);
    palette = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!).slice(0, 5);
  } else if (recipe || layer.style === 'pave' || layer.style === 'infill') palette.push(layer.accent);
  const colors = [...new Set(palette.filter(color).map(approximateColor))].slice(0, 3);
  const words = [
    recipe && recipe.style !== 'none' && recipe.style,
    layer.material === 'vinyl'
      ? 'bold vinyl silhouette'
      : dots?.length
        ? 'rhinestone dot work'
        : (fills.get(recipe?.fill ?? layer.style) ?? 'rhinestone lines'),
    recipe && recipe.decoration !== 'none' && recipe.decoration + ' as accents',
    layer.pair && 'mirror symmetry',
    colors.length && colors.join(' and ') + ' palette',
  ]
    .filter(Boolean)
    .join(', ');
  return sanitizeTaste({ words, palette })!;
}
