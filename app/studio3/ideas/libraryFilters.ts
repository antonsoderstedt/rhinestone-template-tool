import type { Workshop } from '../production/materials';
import { drawRecipe, type Entry, type BrowseInfo, type IdeaItem } from './ideas';
import type { Available } from './recommend';

export const qualities = {
  original: 'Grundmotiv',
  copy: 'Justering av avstånd',
  review: 'Behöver granskas',
  unknown: 'Okänd',
};
export const subjects = {
  Hjärta: /hjart|heart|love|angelalien/,
  Fjäril: /fjaril|butterfl|monarch/,
  Stjärna: /stjarn|star|stellar|cosmic/,
  Blommor: /blom|flower|botanik|daisy|hibiskus|lilja/,
  Rosett: /rosett|bow|ribbon/,
  Djur: /djur|leopard|zebra|hund|unicorn|dragon|animal|cat|dog|katt/,
  Himmel: /star|stjarn|moon|mane|rymd|alien|astro|zodiac|zodiaken|planet/,
  Lågor: /flame|inferno|eld|lagor|flamm/,
  Vingar: /ving|wing|angel|angla/,
  Rock: /dodska|skull|skelett|spindel|tribal|eld|djavu|tatuering|kors|rock|fladdermus/,
  Smiley: /smil|emoji/,
  Paisley: /paisley|bandana/,
  Strössel: /scatter|regn|strossel|stoft|toning|tonad/,
  Grafiskt: /grid|basic|rut|diamant|schack|linje|stripe|diagonal|rand/,
  Jeans: /jeans|denim|fick|pocket/,
  Kant: /border|kant|bard|trim/,
};
export type Filters = {
  tag?: string;
  size?: string;
  quality?: string;
  order?: string;
  fit?: string;
  width?: string;
  height?: string;
  budget?: string;
  stock?: boolean;
};

const cache = new WeakMap<Entry, BrowseInfo | null>();
export function measuredItem(item: IdeaItem): BrowseInfo {
  const geometry = item.recipe ? drawRecipe(item.recipe) : item;
  const sizes: Record<string, number> = {};
  for (const d of geometry.dots ?? []) sizes[d.ss] = (sizes[d.ss] ?? 0) + 1;
  return {
    count: geometry.dots?.length ?? 0,
    sizes,
    width: geometry.width,
    height: geometry.height,
    quality: item.review ? 'review' : 'original',
  };
}
export function browseInfo(e: Entry): BrowseInfo | null {
  if (e.info) return e.info;
  if (!cache.has(e)) {
    try {
      cache.set(e, measuredItem(e.create()));
    } catch {
      cache.set(e, null);
    }
  }
  return cache.get(e) ?? null;
}
export function stockBySize(inventory: Workshop['inventory']) {
  const stock: Record<string, number> = {};
  for (const [key, { available }] of Object.entries(inventory)) {
    const ss = key.split('/')[0];
    if (available) stock[ss] = (stock[ss] ?? 0) + available;
  }
  return stock;
}
function input(value?: string) {
  const n = Number(value?.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}
export function filterEntries(
  items: Entry[],
  f: Filters,
  area?: Available,
  stock: Record<string, number> = {}
) {
  const width = input(f.width),
    height = input(f.height),
    budget = input(f.budget);
  const subject = f.tag && Object.hasOwn(subjects, f.tag) ? subjects[f.tag as keyof typeof subjects] : null;
  const result = items.filter((entry) => {
    if (
      subject &&
      !subject.test(
        [entry.name, entry.group, entry.tags].join(' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
      )
    )
      return false;
    if (!(f.size || f.quality || width || height || budget || f.stock || f.fit)) return true;
    const info = browseInfo(entry);
    if (!info || (f.size && !info.sizes[f.size]) || (f.quality && info.quality !== f.quality)) return false;
    if (
      f.stock &&
      (Object.values(info.sizes).reduce((a, b) => a + b, 0) !== info.count ||
        Object.entries(info.sizes).some(([ss, n]) => (stock[ss] ?? 0) < n))
    )
      return false;
    if (budget && info.count > budget) return false;
    if (width && (!info.width || info.width > width)) return false;
    if (height && (!info.height || info.height > height)) return false;
    if (f.fit && area) {
      if (!info.width || !info.height) return false;
      if ((info.width <= area.width && info.height <= area.height) !== (f.fit === 'yes')) return false;
    }
    return true;
  });
  if (f.order === 'az') result.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  if (f.order === 'few' || f.order === 'many') {
    const count = (entry: Entry) => browseInfo(entry)?.count ?? (f.order === 'few' ? Infinity : -Infinity);
    result.sort((a, b) => (count(a) - count(b)) * (f.order === 'few' ? 1 : -1));
  }
  return result;
}
