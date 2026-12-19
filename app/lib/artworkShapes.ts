import { GALLERY_SHAPES, type GalleryShape } from './shapeGallery';

// Original centre lines, in a 100-unit drawing box. The two paths are
// independent rows for the main outline and the finer interior details.
export const artworkGroups = ['Essentials', 'Nature', 'Symbols', 'Zodiac'] as const;
type Group = typeof artworkGroups[number];
export type ArtworkShape = GalleryShape & { group: Group };
const round = (n: number) => Number(n.toFixed(3));
function radial(n: number, draw: (angle: number) => string) {
  return Array.from({ length: n }, (_, i) => draw(2 * Math.PI * i / n)).join('');
}
function polar(a: number, r: number, x = 50, y = 50) {
  return round(x + r * Math.sin(a)) + ' ' + round(y - r * Math.cos(a));
}
function star(n: number, r: number, inner: number, x = 50, y = 50) {
  return 'M' + radial(2 * n, a => polar(a, Math.round(a * n / Math.PI) % 2 ? inner : r, x, y) + ' ') + 'Z';
}
function oval(x: number, y: number, r: number, h = r) {
  return `M${x} ${y - h}A${r} ${h} 0 1 1 ${x} ${y + h}A${r} ${h} 0 1 1 ${x} ${y - h}Z`;
}
// Mirror absolute M/L/Q/C coordinates. Keep the two halves as distinct rows.
function bilateral(left: string) {
  let i = 0;
  return left + left.replace(/\d+(?:\.\d+)?/g, n => i++ % 2 ? n : String(100 - Number(n)));
}
function motif(group: Group, id: string, label: string, outline: string, detail: string): ArtworkShape {
  const stroke = (d: string, w: number) => `<path fill="none" stroke="#8b5cf6" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
  return { id, label, group, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${stroke(outline, 4)}${stroke(detail, 2.8)}</svg>` };
}
const basic = motif.bind(null, 'Essentials');
const nature = motif.bind(null, 'Nature');
const sign = motif.bind(null, 'Zodiac');
const symbol = motif.bind(null, 'Symbols');
const heart = bilateral('M50 91C33 76 6 55 6 32C6 9 34 1 50 24');
const rays = (n: number, r: number, R: number) => radial(n, a => 'M' + polar(a, r) + 'L' + polar(a, R));

export const artworkShapes: readonly ArtworkShape[] = [
  basic('heart', 'Heart', heart, bilateral('M50 78C36 66 16 49 16 32C16 16 35 14 50 39')),
  basic('star', 'Star', star(5, 46, 22, 50, 53), star(5, 28, 13, 50, 53)),
  basic('circle', 'Circle', oval(50, 50, 44) + oval(50, 50, 29), oval(50, 50, 36) + oval(50, 50, 21) + oval(50, 50, 14) + oval(50, 50, 7) + 'M49.8 50L50.2 50'),
  basic('ring', 'Ring', oval(50, 50, 44), oval(50, 50, 34)),
  basic('crown', 'Crown', 'M17 72L7 28L32 49L50 14L68 49L93 28L83 72ZM18 82L82 82',
    'M24 61L76 61' + oval(50, 45, 6, 8) + oval(7, 18, 4) + oval(93, 18, 4) + oval(50, 6, 3)),
  basic('bolt', 'Lightning', 'M64 5L16 57L42 57L31 95L84 36L55 36Z', 'M52 30L36 48L56 48L47 67'),
  basic('burst', 'Burst', star(12, 46, 33), oval(50, 50, 24) + star(4, 16, 6)),
  basic('diamond', 'Diamond', 'M26 14L74 14L95 39L50 89L5 39Z', 'M5 39L95 39M26 14L32 39L50 89L68 39L74 14M32 39L50 14L68 39'),
  basic('drop', 'Drop', bilateral('M50 6C42 23 18 47 18 63C18 82 32 94 50 94'), 'M43 40C27 61 29 74 45 81'),
  basic('cross', 'Cross', 'M38 5L62 5L62 34L88 34L88 56L62 56L62 95L38 95L38 56L12 56L12 34L38 34Z', 'M50 15L50 85M22 45L78 45'),
  basic('shield', 'Shield', bilateral('M50 6Q31 16 11 17L11 46Q11 77 50 94'), bilateral('M50 18Q38 24 22 26L22 46Q22 69 50 82') + star(5, 18, 9, 50, 47)),
  basic('bow', 'Bow', oval(50, 43, 9, 11) + bilateral('M41 38C15 9 6 9 6 38C6 67 15 68 41 48'),
    bilateral('M32 55L16 85L32 79L39 91L48 55M35 42Q22 36 16 42Q22 48 35 42')),
  nature('crescent', 'Moon', 'M62 7C1 5 1 94 61 94Q83 93 93 73C48 89 26 34 62 7Z', star(4, 15, 5, 75, 38) + 'M22 49Q22 68 40 77'),
  nature('flower', 'Flower', radial(8, a => 'M' + polar(a - .35, 16) + 'C' + polar(a - .46, 55) + ' ' + polar(a + .46, 55) + ' ' + polar(a + .35, 16)), oval(50, 50, 11) + rays(8, 21, 32)),
  nature('clover', 'Clover', radial(4, a => 'M' + polar(a - .72, 10) + 'C' + polar(a - 1, 36) + ' ' + polar(a - .22, 54) + ' ' + polar(a, 37) + 'C' + polar(a + .22, 54) + ' ' + polar(a + 1, 36) + ' ' + polar(a + .72, 10)), rays(4, 10, 26) + oval(50, 50, 4)),
  nature('paw', 'Paw', 'M50 40C38 40 11 67 17 81C23 95 39 83 50 83C61 83 77 95 83 81C89 67 62 40 50 40Z' + oval(15, 41, 9, 12) + oval(37, 22, 9, 13) + oval(63, 22, 9, 13) + oval(85, 41, 9, 12),
    bilateral('M50 73C20 51 46 46 50 57')),
  nature('cloud', 'Cloud', 'M23 76C1 76 0 41 22 41C24 14 63 12 70 39C95 32 105 76 78 76Z', 'M32 41Q42 21 59 38M22 66L78 66'),
  nature('flame', 'Flame', 'M47 6C75 30 88 52 79 75C63 110 4 91 21 45L32 29Q31 46 43 50Q54 33 47 6Z', 'M50 93Q22 76 48 60Q59 54 60 41Q79 72 50 93'),
  nature('butterfly', 'Butterfly', bilateral('M45 42C16 1 0 8 9 34Q12 48 29 52C1 63 20 109 45 61') + oval(50, 51, 5, 24),
    bilateral('M46 30Q44 19 36 12M39 46Q16 22 18 33Q20 44 39 46M39 57Q21 61 26 73Q32 78 39 57')),
  nature('sun', 'Sun', oval(50, 50, 28) + rays(12, 35, 46), oval(50, 50, 19)),
  nature('lotus', 'Lotus', bilateral('M50 74Q23 50 50 11M44 76Q10 69 10 34Q28 38 35 47'), bilateral('M40 84Q14 84 4 62L17 66M50 64L50 34')),
  nature('leaf', 'Leaf', 'M16 82C3 23 56 26 89 7C88 64 68 97 16 82ZM7 93Q33 57 74 27', 'M31 65L27 47M31 65L53 68M47 50L46 36M47 50L68 51'),
  nature('snow', 'Snowflake', rays(6, 0, 45), radial(6, a => 'M' + polar(a - .36, 37) + 'L' + polar(a, 25) + 'L' + polar(a + .36, 37)) + star(6, 19, 12)),
  nature('cherry', 'Cherries', oval(25, 70, 19) + oval(75, 70, 19) + 'M25 51Q52 39 52 10Q54 34 75 51', 'M51 13Q28 6 14 29Q37 34 51 13M14 69L18 62M64 69L68 62'),
  symbol('note', 'Music', 'M38 75L38 23L87 12L87 64M38 75C38 91 9 98 9 82Q9 67 38 68M87 64C87 80 58 87 58 71Q58 56 87 57', 'M38 36L87 25'),
  symbol('infinity', 'Infinity', 'M50 50C6 114 -12 3 35 34C50 44 56 67 74 69C108 73 97 1 59 40L50 50', bilateral('M34 50Q19 30 17 50Q19 70 34 50')),
  symbol('peace', 'Peace', oval(50, 50, 44), 'M50 6L50 94M19 81L50 50L81 81'),
  symbol('sparkle', 'Sparkle', 'M42 8Q46 48 79 54Q46 59 42 94Q38 59 5 54Q38 48 42 8Z', star(4, 15, 5, 78, 20) + star(4, 9, 3, 85, 80)),
  symbol('lips', 'Lips', bilateral('M50 27Q36 17 23 32L5 47Q19 76 50 76'), bilateral('M5 47Q34 52 50 43M16 48Q37 59 50 59')),
  symbol('ribbon', 'Awareness ribbon', 'M13 85L55 40Q77 12 50 10Q23 12 45 40L87 85L66 82L28 35C15 3 85 3 72 35L34 82Z', 'M34 24Q50 14 66 24'),
  symbol('anchor', 'Anchor', oval(50, 17, 11) + 'M50 28L50 92M28 37L72 37M8 57Q15 85 50 92Q85 85 92 57', 'M5 75L8 57L24 65M76 65L92 57L95 75'),
  symbol('planet', 'Planet', oval(50, 50, 32), 'M16 50C-33 101 137 32 84 42M16 50C21 60 73 37 84 42M34 37L45 31'),
  symbol('eye', 'Eye', bilateral('M50 20Q25 20 5 50Q25 80 50 80') + oval(50, 50, 22), oval(50, 50, 10) + 'M49 50L51 50'),
  symbol('cat', 'Cat', bilateral('M50 28L34 29L15 10L14 47Q1 87 50 89'), bilateral('M24 60L5 56M24 68L6 74M30 48Q34 56 40 48M50 64Q44 73 38 67') + 'M45 59L55 59L50 64Z'),
  sign('aries', 'Aries', bilateral('M50 91C50 9 7 0 7 28Q7 41 20 40'), bilateral('M20 40Q31 38 23 27')),
  sign('taurus', 'Taurus', oval(50, 62, 31), bilateral('M6 8C27 8 20 31 50 31')),
  sign('gemini', 'Gemini', bilateral('M32 18Q38 50 32 82'), 'M13 12Q50 24 87 12M13 88Q50 76 87 88'),
  sign('cancer', 'Cancer', oval(24, 44, 16) + oval(76, 56, 16), 'M13 32Q44 4 89 25M87 68Q56 96 11 75'),
  sign('leo', 'Leo', oval(23, 66, 16) + 'M39 66C39 49 14 16 50 10C80 6 80 36 65 60Q51 89 73 89', 'M73 89Q88 88 91 70'),
  sign('virgo', 'Virgo', 'M6 17Q18 7 18 30L18 68M18 29Q38 0 38 33L38 68M38 29Q58 0 58 33L58 58Q59 80 91 89', 'M43 89C83 68 102 29 80 29Q68 29 61 53'),
  sign('libra', 'Libra', 'M7 64L36 64C1 13 99 13 64 64L93 64', 'M7 80L93 80'),
  sign('scorpio', 'Scorpio', 'M6 21Q18 7 18 33L18 75M18 34Q36 5 36 33L36 75M36 34Q54 5 54 33L54 61Q54 96 92 57', 'M76 57L92 57L92 73'),
  sign('sagittarius', 'Sagittarius', 'M11 89L89 11M52 11L89 11L89 48', 'M12 49L51 88'),
  sign('capricorn', 'Capricorn', 'M6 25Q18 9 23 32L33 71L45 24Q54 5 59 34L66 64C76 92 104 50 82 46Q70 44 66 64', 'M66 64Q58 90 35 91'),
  sign('aquarius', 'Aquarius', 'M6 45L21 30L35 45L50 30L65 45L79 30L94 45', 'M6 70L21 55L35 70L50 55L65 70L79 55L94 70'),
  sign('pisces', 'Pisces', bilateral('M20 9Q58 50 20 91'), 'M7 50L93 50'),
];

// Accept only the simple gallery grammar. Keep coordinates, layer order,
// viewport, paint and every extra attribute significant. Never replace the
// uploaded source (including on a match).
function galleryKey(source?: string | null) {
  if (!source || source.length > 65536 || !source.trimStart().startsWith('<svg')) return;
  const tags: string[] = [];
  let end = 0;
  for (const match of source.matchAll(/<(svg|path)\s+([^<>]*?)\s*(\/?)>/g)) {
    if (source.slice(end, match.index).trim() || (tags.length ? match[1] !== 'path' || !match[3] : match[1] !== 'svg' || match[3])) return;
    const attrs: string[] = [];
    const rest = match[2]!.replace(/([\w:-]+)\s*=\s*(["'])([\s\S]*?)\2/g, (_, key, _quote, value: string) => {
      attrs.push(JSON.stringify([key, value.trim().replace(/\s+/g,' ')]));
      return '';
    });
    if (rest.trim()) return;
    tags.push(JSON.stringify(attrs.sort()));
    end = match.index! + match[0].length;
  }
  if (tags.length >= 2 && source.slice(end).trim() === '</svg>') return JSON.stringify(tags);
}

const galleryIds = new Map(artworkShapes.map(shape => [galleryKey(shape.svg)!, shape.id]));
const filledHeart = galleryKey(GALLERY_SHAPES.find(shape => shape.id === 'heart')!.svg);
export function galleryShapeId(source: string | null | undefined): string | undefined {
  const key = galleryKey(source);
  return key ? galleryIds.get(key) : undefined;
}
export function isGalleryHeart(source: string | null | undefined) {
  const key = galleryKey(source);
  return !!key && (key === filledHeart || galleryIds.get(key) === 'heart');
}
