import type { CombinedStones } from '../../studio2/combinedStones';
import type { Layout } from './layoutStorage';
import type { combinedLayout, cutVinyl } from './project';
import { createZip, crc32 } from '../lib/zip';

type Vinyl = Awaited<ReturnType<typeof cutVinyl>>;
type Assembly = ReturnType<typeof combinedLayout>;
const num = (n: number) => Number(n.toFixed(3));
export const svgUri = (s: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

export function stonePicture(stones: CombinedStones, box: { x: number; y: number; w: number; h: number }) {
  const dots = stones.points
    .map(
      (p) =>
        `<circle cx="${num(p.x - box.x)}" cy="${num(p.y - box.y)}" r="${num(p.d / 2)}" fill="${p.color}" stroke="#353442" stroke-width="0.12"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(box.w)} ${num(box.h)}">${dots}</svg>`;
}

// Compact change detector for a local placement. Actual layers and the checked
// stone transfer are reread before delivery. IDs alone do not imply equivalent cuts.
export function layoutVersion(vinyl: Vinyl, stone: CombinedStones) {
  const fingerprint = (s: string) => crc32(new TextEncoder().encode(s)).toString(16);
  return [
    fingerprint(vinyl.original),
    fingerprint(stone.token),
    fingerprint(JSON.stringify(stone.points)),
    fingerprint(JSON.stringify(stone.files)),
    stone.side,
  ].join('-');
}

export function pressKit(args: {
  sv: boolean;
  name: string;
  garment: string;
  ref: string;
  layout: Layout;
  vinyl: Vinyl;
  stone: CombinedStones;
  scene: Assembly;
  source: string;
  mat: string;
  area: string;
}) {
  const { sv, name, layout, garment, ref, vinyl, stone, scene, source, mat, area } = args;
  const text = (s: string, e: string) => (sv ? s : e);
  const test = stone.approved ? '' : text('PROV-', 'TEST-');
  const vinylFiles = vinyl.files.map((f, i) => ({
    name: 'HTV/' + test + (i + 1) + '-' + f.colourName.replace(/[^a-zA-Z0-9_-]/g, '-') + '.svg',
    data: f.svg,
  }));
  const targetSide = layout.side === 'front' ? text('Framsida', 'Front') : text('Baksida', 'Back');
  const crystalFiles = stone.files.map((f, i) => ({
    name: 'Strass/' + test + targetSide + '-' + String(i + 1).padStart(2, '0') + '.svg',
    data: f.svg,
  }));
  const sizes = new Map<string, number>();
  for (const { ss, color } of stone.points) {
    const key = ss + ' · ' + color;
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  const value = (n: number) => String(num(n)).replace('.', sv ? ',' : '.');
  const pos = (b: Assembly['vinyl']) =>
    `X ${value(b.x)} mm   Y ${value(b.y)} mm   ·   ${value(b.w)} × ${value(b.h)} mm`;
  const intro = [
    name,
    garment,
    area,
    ref,
    text(
      'Mät från zonens mitt till varje motivs övre vänsterkant. X åt höger, Y nedåt.',
      'Measure from the centre of the area to the upper left of each design. X right, Y down.',
    ),
    text(
      'Måtten gäller motivet som det ska sitta på plagget, utan arkmarginal.',
      'Positions are as worn, excluding sheet margins.',
    ),
    text(
      'Behåll 100 % skala. Mät plagget och provpressa materialen först.',
      'Keep at 100% scale. Measure the garment and test both materials first.',
    ),
    test &&
      text(
        'PROVFIL · Kontrollera håldiametern innan du skär.',
        'TEST FILE · Check the hole size before cutting.',
      ),
    '',
    text('Avstånd mellan motivramarna', 'Space between design frames') +
      ' · ' +
      value(scene.distance) +
      ' mm',
    '',
    '1. HTV · ' + source,
    pos(scene.vinyl),
    text(
      'Vinylen är redan speglad. Spegla inte igen. 6 mm rensmarginal.',
      'Vinyl is already mirrored. Do not mirror again. 6 mm weed margin.',
    ),
    mat,
    text(
      'Pressa vinylfilerna i nummerordning. Den första ligger närmast tyget.',
      'Press the vinyl files in numerical order, the first one closest to the fabric.',
    ),
    ...vinylFiles.map((f) => f.name),
    '',
    '2. ' + text('Strass', 'Stones') + ' · ' + stone.name,
    pos(scene.crystal),
    text(
      'Behåll den kontrollerade mallen som den är. Följ arkordningen.',
      'Use the checked template as provided. Follow sheet order.',
    ),
    ...Array.from(sizes, ([key, n]) => key + ' × ' + n),
    ...crystalFiles.map((f) => f.name),
    '',
    text('Pressa på vald sida · ', 'Apply to the selected side · ') + targetSide,
    text(
      'Ursprungligt strassprojekt och passning på arken',
      'Original rhinestone project and sheet registration',
    ),
    (sv ? stone.guide : (stone.guideEn ?? stone.guide)) || '',
  ].join('\n');
  // This is a separate, readable placement drawing. The verified files below
  // pass through byte-for-byte, without re-sampling the stone or vinyl paths.
  const box = scene.bounds;
  const art = vinyl.preview.slice(vinyl.preview.indexOf('<g '), vinyl.preview.lastIndexOf('</svg>'));
  const dots = stone.points;
  let x = Infinity,
    y = Infinity;
  for (const p of dots) {
    x = Math.min(x, p.x - p.d / 2);
    y = Math.min(y, p.y - p.d / 2);
  }
  const w = Math.max(125, box.w + 20),
    h = box.h + 34;
  const guide = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">
    <text x="10" y="8" font-size="4">${text('Placering · skär inte', 'Placement · do not cut')} · 100%</text>
    <rect x="6" y="12" width="${w - 12}" height="${box.h + 8}" fill="#d8d8df"/>
    <g transform="translate(${10 - box.x} ${16 - box.y})">
      <g transform="translate(${scene.vinyl.x} ${scene.vinyl.y})">${art}</g>
      <g transform="translate(${scene.crystal.x - x} ${scene.crystal.y - y})">${dots.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${p.d / 2}" fill="${p.color}" stroke="#333" stroke-width=".12"/>`).join('')}</g>
    </g><path d="M10 ${h - 8} h50" fill="none" stroke="black" stroke-width="0.4"/>
    <text x="64" y="${h - 7}" font-size="4">50 mm</text>
  </svg>`;
  const files = [
    { name: 'Guide/' + test + 'Placering.txt', data: intro },
    { name: 'Guide/' + test + 'Placering.svg', data: guide },
    { name: 'Guide/position-mm.json', data: JSON.stringify({ layout, scene }, null, 2) },
    ...vinylFiles,
    ...crystalFiles,
  ];
  return createZip(files);
}
