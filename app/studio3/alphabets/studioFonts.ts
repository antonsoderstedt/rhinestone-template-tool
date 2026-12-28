import { atelierFaces } from '../../../studio2/atelierAlphabet';
import { getDefaultMaterialProfile } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { closest } from '@/src/lib/rhinestone-engine/studio3/dotPattern';
import { latinBase } from '@/src/lib/rhinestone-engine/studio3/originals/latin';
import type { LetterDesign } from './data';

// The public 5 × 7 alphabet from studio2/mount.js also works without a private pack.
function studioAlphabet() {
  const g: Record<string, string> = {};
  const rows = [
    '0e11111f111111',
    '1e11111e11111e',
    '0f10101010100f',
    '1e11111111111e',
    '1f10101e10101f',
    '1f10101e101010',
    '0f10101311110f',
    '1111111f111111',
    '0e04040404040e',
    '0702020212120c',
    '11121418141211',
    '1010101010101f',
    '111b1515111111',
    '11191513111111',
    '0e11111111110e',
    '1e11111e101010',
    '0e11111115120d',
    '1e11111e141211',
    '0f10100e01011e',
    '1f040404040404',
    '1111111111110e',
    '11111111110a04',
    '1111111515150a',
    '11110a040a1111',
    '11110a04040404',
    '1f01020408101f',
    '0e11131519110e',
    '040c040404040e',
    '0e11010204081f',
    '1e01010e01011e',
    '02060a121f0202',
    '1f10101e01011e',
    '0e10101e11110e',
    '1f010204080808',
    '0e11110e11110e',
    '0e11110f01010e',
  ];
  for (const [index, str] of rows.entries()) {
    let data = '';
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 5; x++)
        if (parseInt(str.slice(y * 2, y * 2 + 2), 16) & (16 >> x)) {
          data += String.fromCharCode((x * 160) & 255, (x * 160) >> 8, (y * 160) & 255, (y * 160) >> 8, 0);
        }
    g['ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[index]] = btoa(data);
  }
  return { 'studio-block': { name: 'Studio Block', source: 'Strasstypsnitt', g } };
}

type Book = Record<string, { g: Record<string, string>; name: string }>;
const block = studioAlphabet();
const local: Book = { ...block, ...atelierFaces(block['studio-block'].g) };
const catalog: Record<string, string> = {
  'otf-trw-clean-stone': 'TRW Clean Stone',
  'otf-blessed-stone': 'Blessed',
  'otf-bride-script': 'Bride',
  'otf-old-english-stone': 'Old English',
  'otf-small-line-font': 'Small Line',
  'otf-atletico-real': 'Atletico Real',
  'otf-forever-script': 'Forever',
  'otf-cheer-block': 'Cheer Block',
  'otf-outline-stone': 'Outline',
  'otf-huge-digits': 'Huge Digits',
  'stencil-33': 'Cheer College',
  'stencil-1': 'Forever',
  'stencil-3': 'Blessed',
  'stencil-10': 'Retro',
  'stencil-11': 'Big Bold',
  'stencil-12': 'Broadway',
  'stencil-13': 'Old English',
  'stencil-14': 'Line Font',
  'stencil-21': 'College Outline',
  'stencil-20': 'College Line',
  'stencil-15': 'College Classic',
  'stencil-15Duo': 'College Classic · Duo',
  'stencil-16': 'Outline',
  'stencil-17': 'Toys',
  'stencil-18Kontur': 'Disney Script · Kontur',
  'stencil-18Inre': 'Disney Script · Inre',
  'stencil-18Duo': 'Disney Script · Duo',
  'stencil-19': 'Birthday',
  'stencil-2': 'Cheer Block / Real College',
  'stencil-23': 'Alphabet Design',
  'stencil-24': 'Retro Wide',
  'stencil-25': 'Retro Line',
  'stencil-26': 'Small Line',
  'stencil-27Duo': 'Varsity · Duo',
  'stencil-27Inre': 'Varsity · Inre',
  'stencil-27Kontur': 'Varsity · Kontur',
  'stencil-28': 'Scoreboard',
  'stencil-29': 'Airport Dot',
  'stencil-31': 'Varsity Collage A',
  'stencil-32': 'Varsity Collage B',
  'stencil-5': 'Bride',
  'stencil-6': 'College Varsity',
  'stencil-7': 'Huge Digits',
};
const profile = getDefaultMaterialProfile();
export const studioSources = Object.entries({
  ...catalog,
  ...Object.fromEntries(Object.entries(local).map(([id, f]) => [id, f.name])),
}).map(([id, label]) => ({
  id: 'studio:' + id,
  label: String(label),
  sample: /digits/i.test(id + ' ' + label) ? '2026' : 'ABC',
  style: id.startsWith('stencil') ? 'Schablon' : 'Studio 2',
  sizes: profile.supportedStoneSizes as readonly string[],
}));
let pending: Promise<Book> | undefined;
const root = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
async function load() {
  if (!pending)
    pending = fetch(root + '/design-library/studio2/pack.json', {
      mode: 'same-origin',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const pack = await r.json();
        if (!pack.stoneFonts || typeof pack.stoneFonts !== 'object') throw Error();
        return pack.stoneFonts as Book;
      })
      .catch(() => {
        pending = undefined;
        throw Error(
          'Studio 2-biblioteket saknas på den här enheten. Studio Block, Mix och Bold fungerar ändå.',
        );
      });
  return pending;
}
type Ink = { x: number; y: number; channel: number };
export function studioColor(point: { channel?: number }, color: string) {
  return [color, '#b69bff', '#8253e4', '#f193c1'][point.channel ?? 0] ?? color;
}
function decode(value: string) {
  if (!value || value.length > 80000) throw Error('Ogiltig bokstav i Studio 2.');
  const data = atob(value);
  if (data.length % 5) throw Error('Skadad bokstav i Studio 2.');
  const bytes = new DataView(Uint8Array.from(data, (s) => s.charCodeAt(0)).buffer);
  const points: Ink[] = [],
    seen = new Set<string>();
  for (let i = 0; i < bytes.byteLength; i += 5) {
    const x = bytes.getInt16(i, true) / 160,
      y = bytes.getInt16(i + 2, true) / 160,
      k = bytes.getUint8(i + 4);
    if (seen.has(x + ',' + y)) continue;
    seen.add(x + ',' + y);
    points.push({ x, y, channel: k ? ((k - 1) % 3) + 1 : 0 });
  }
  return points;
}
export async function studioGlyphs(design: Pick<LetterDesign, 'word' | 'ss' | 'factor' | 'source'>) {
  const preset = profile.holePresets!.find((p) => p.stoneSize === design.ss);
  const id = design.source.slice(7);
  if (!preset || !studioSources.some((a) => a.id === design.source))
    throw Error('Välj ett befintligt alfabet.');
  const face = Object.hasOwn(local, id) ? local[id] : (await load())[id];
  if (!face?.g) throw Error('Alfabetet saknas i Studio 2 på den här datorn.');
  const letters = [...new Set(Array.from(design.word.normalize('NFC')).filter((c) => c.trim()))];
  const glyphs = letters.map((character) => {
    const mapped = face.g[character] ? character : character.toUpperCase();
    const base = latinBase(mapped);
    const unmarked =
      base !== mapped &&
      !!face.g[mapped] &&
      (face.g[mapped] === face.g[base] || face.g[mapped] === face.g[base.toUpperCase()]);
    const nordic = /[ÅÄÖåäö]/u.test(character) && (!face.g[mapped] || unmarked);
    let key = nordic ? latinBase(character) : mapped;
    if (!face.g[key]) key = key.toUpperCase();
    if (!face.g[key] || (unmarked && !nordic))
      throw Error('Alfabetet saknar ' + character + '. Byt alfabet eller ändra ordet.');
    const points = decode(face.g[key]);
    const top = Math.min(...points.map((q) => q.y)),
      bottom = Math.max(...points.map((q) => q.y));
    const midpoint = (Math.min(...points.map((q) => q.x)) + Math.max(...points.map((q) => q.x))) / 2;
    if (nordic) {
      if (/[Åå]/u.test(character)) {
        for (let i = 0; i < 6; i++)
          points.push({
            x: midpoint + 1.08 * Math.sin((i * Math.PI) / 3),
            y: top - 2.68 + 1.08 * Math.cos((i * Math.PI) / 3),
            channel: 0,
          });
      } else for (const dir of [-1, 1]) points.push({ x: midpoint + dir, y: top - 1.6, channel: 0 });
    }
    const lift = id.startsWith('studio-')
      ? id === 'studio-bold'
        ? -10
        : -6
      : id.startsWith('stencil') && /[gjpqy]/u.test(key)
        ? (bottom - top) * 0.26
        : 0;
    const minX = Math.min(...points.map((q) => q.x));
    for (const pt of points) {
      pt.x -= minX;
      pt.y += lift;
    }
    // A composed å uses the case of its base but keeps the original ring.
    const upper = face.g[key.toUpperCase()] === face.g[key];
    return { character, points, shownAs: upper ? character.toUpperCase() : character };
  });
  const distance = Math.min(1, ...glyphs.map((g) => closest(g.points)));
  if (!Number.isFinite(distance) || distance < 0.29)
    throw Error('Det finns överlappande stenar i alfabetet. Prova motsvarande familj under Strasstypsnitt.');
  const pitch = ((preset.holeDiameterMm + profile.minimumEdgeSpacingMm + 0.008) * design.factor) / distance;
  for (const glyph of glyphs)
    for (const pt of glyph.points) {
      pt.x *= pitch;
      pt.y *= pitch;
    }
  return glyphs;
}
