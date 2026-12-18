import { readFileSync } from 'node:fs';
import { parse } from 'opentype.js';
import sharp from 'sharp';
export const groups = ['Ordmärken', 'Skrivstil', 'Ringar och band', 'Illustrationer', 'Raster', 'Flera färger'];
export type Job = { id: string; group: string; name: string; source: string; width: number; physical: boolean };
const fill = (d: string, c = '#19394c') => '<path d="' + d + '" fill-rule="evenodd" fill="' + c + '"/>';
const line = (d: string, w = 5, c = '#19394c') => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>';
const dot = (x: number, y: number, r: number, c = '#19394c') => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>';
const ring = (x: number, y: number, r: number, w = 4, c = '#19394c') => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + w + '"/>';
function radial(n: number, fn: (x: number, y: number, i: number) => string) {
  return Array.from({ length: n }, (_, i) => fn(Math.cos(i * 2 * Math.PI / n), Math.sin(i * 2 * Math.PI / n), i)).join('');
}
function star(x: number, y: number, r: number, n = 5, c = '#19394c') {
  return fill('M' + radial(2 * n, (a, b, i) => [x + r * b * (i % 2 ? .49 : 1), y - r * a * (i % 2 ? .49 : 1)].join(' ') + ' ') + 'Z', c);
}
function word(font: string, txt: string) {
  const buf = readFileSync('node_modules/@fontsource/' + font + '/files/' + font + '-latin-400-normal.woff');
  const face = parse(new Uint8Array(buf).buffer);
  let x = 0;
  return Array.from(txt, char => {
    const glyph = face.charToGlyph(char);
    if (!glyph.index) throw Error('Missing glyph ' + char);
    const d = glyph.getPath(x, 100, 95).toPathData(3);
    x += (glyph.advanceWidth ?? face.unitsPerEm) * 95 / face.unitsPerEm;
    return '<path fill="#19394c" fill-rule="nonzero" d="' + d + '"/>';
  }).join('');
}
export async function bank(regenerateRaster = false) {
  const jobs: Job[] = [];
  let g = 0;
  function add(name: string, body: string, width = 126) {
    const n = jobs.length % 10 + 1;
    jobs.push({
      name, group: groups[g]!, source: '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>', width,
      id: 'F' + (g + 1) + String(n).padStart(2, '0'), physical: n === 1 || n === 6
    });
  }
  for (const [font, text, w] of [
    ['anton', 'NORD', 185], ['audiowide', 'VOLT', 194], ['bebas-neue', 'BEAT', 156], ['bitter', 'Echo', 198], ['black-ops-one', 'RUSH', 225],
    ['fredoka-one', 'Bubbla', 219], ['lilita-one', 'DREAM', 235], ['patua-one', 'Härlig', 216], ['pirata-one', 'Frost', 226], ['righteous', 'Quito', 186]
  ] as const) add(text, word(font, text), w);
  g++;
  add('Rosa', word('pacifico', 'Rosa'), 218);
  add('glow', word('caveat', 'glow'), 196);
  add('Lina', line('M16 30C60 -8 25 -10 23 25S0 49 9 39Q13 33 33 42C43 48 48 33 48 27Q36 58 61 36L64 25L60 42Q85 6 79 34T96 33C92 16 81 49 95 39L104 26Q91 50 117 32', 3.7) + dot(51, 16, 2.4), 172);
  add('Dubbel slinga', line('M5 48C38 47 73 4 44 7S15 53 53 50S116 6 89 8S61 65 119 35', 5) + line('M19 29Q54 22 107 25', 3.4), 154);
  add('Hjärtsignatur', line('M4 35Q20 11 22 31C40 70 42 17 58 25Q65 27 68 42C98 25 89 -4 71 16C61 -7 33 9 68 42Q92 59 122 22', 4.2), 182);
  add('Svepande S', line('M89 25C127 -14 14 1 36 33C46 49 112 31 92 65C77 89 -13 72 22 47Q35 37 56 56Q72 74 119 44', 6), 165);
  add('Vågskrift', line('M5 36Q20 16 23 34L31 49Q57 -2 38 9C24 19 43 63 58 37Q83 1 61 35C39 75 82 43 87 28Q93 22 89 38Q104 5 103 34Q103 52 120 33', 3.8) + dot(96, 15, 2.8), 174);
  add('Kalligrafiskt A', line('M7 64C51 82 61 -6 82 8Q69 68 112 53M30 43Q71 29 99 37M29 70Q87 62 124 72', 5.2), 154);
  add('Ampersand', line('M104 72C67 67 24 11 58 8S69 36 42 44S10 83 48 77S85 20 112 33M83 47L113 47', 6.5), 142);
  add('Monogram JR', line('M7 47C-2 86 43 90 44 28Q55 0 42 8Q25 23 60 17L78 11L60 71M62 50C147 25 99 -5 72 15M67 47C89 42 90 87 123 61', 4.5), 185);
  g++;
  add('Kedja', ring(30, 40, 23, 5) + ring(68, 40, 23, 5) + ring(106, 40, 23, 5), 161);
  add('Tre banor', ring(56, 56, 46, 4) + ring(56, 56, 32, 5) + ring(56, 56, 18, 4), 125);
  add('Öppen spiral', line('M57 55C54 44 39 61 57 70C89 76 90 28 57 25C9 21 3 98 62 99C133 96 128 3 60 4', 5), 132);
  add('Sidenband', line('M7 18C49 114 86 -35 130 54', 10), 143);
  add('Ellips', '<ellipse cx="70" cy="50" rx="60" ry="28" fill="none" stroke="#19394c" stroke-width="4"/>', 151);
  add('Droppbåge', line('M55 3Q-10 61 30 88Q55 105 80 88Q120 61 55 3Z', 7.5), 116);
  add('Ruter', line('M3 47L58 5L122 47L58 89Z', 5) + line('M33 47L59 27L91 47L59 68Z', 4), 142);
  add('Rullad remsa', line('M7 48C50 -13 84 1 87 28S46 76 43 44S75 -5 131 43', 8), 160);
  add('Klot', ring(60, 60, 46, 4) + line('M15 60H105M60 14C19 42 34 88 60 106C92 82 91 39 60 14Z', 4), 122);
  add('Valv', line('M4 70Q3 5 43 11Q69 15 69 47Q77 12 103 14Q134 11 134 70', 5) + line('M15 70H122', 4), 152);
  g++;
  add('Påfågel', radial(9, (x, y) => line('M70 70L' + (70 + 44 * x) + ' ' + (70 + 44 * y), 4) + ring(70 + x * 55, 70 + y * 55, 9, 4)) + dot(70, 70, 19), 168);
  add('Uggla', fill('M9 10L32 24Q52 16 75 24L100 10L95 61Q91 108 54 113Q8 103 9 50Z M18 48A16 16 0 1 0 50 48A16 16 0 1 0 18 48Z M58 48A16 16 0 1 0 90 48A16 16 0 1 0 58 48Z M44 75L64 75L54 90Z') + dot(34, 48, 6) + dot(74, 48, 6), 140);
  add('Krona', fill('M12 30L42 52L69 11L96 52L124 30L108 88H25Z M56 58L69 39L82 58L69 77Z') + dot(10, 18, 6) + dot(125, 18, 6) + line('M26 101H108', 7), 152);
  add('Solfjäder', line('M14 85Q67 -44 130 85L72 110Z', 5) + [24, 41, 59, 76, 94, 112].map((x, i) => line('M72 107L' + x + ' ' + [71, 44, 28, 25, 40, 58][i], 4)).join(''), 157);
  add('Sjöankare', ring(68, 22, 14, 6) + line('M68 36V119M35 55H101M11 79Q20 112 68 119Q119 112 125 79M5 97L11 77L32 87M105 87L125 77L132 97', 7), 155);
  add('Fjärilsblomma', radial(6, (x, y) => fill('M65 65Q' + (65 + x * 52 - y * 40) + ' ' + (65 + y * 52 + x * 40) + ' ' + (65 + x * 60) + ' ' + (65 + y * 60) + 'Q' + (65 + x * 52 + y * 40) + ' ' + (65 + y * 52 - x * 40) + ' 65 65Z')) + ring(65, 65, 21, 5), 148);
  add('Saturnus', ring(68, 53, 36, 7) + line('M32 46C-24 80 18 99 101 55S118 8 93 23', 5) + star(17, 15, 12) + star(127, 90, 10), 166);
  add('Katt', line('M14 48L12 7L42 32Q65 23 83 32L112 8V48C145 112 -14 116 14 48Z', 5) + dot(41, 52, 5) + dot(84, 52, 5) + line('M52 72Q64 83 74 72M62 77V66M35 70L1 66M34 77L2 84M92 70L124 66M93 77L124 84', 3.8), 155);
  add('Kompass', ring(65, 65, 43, 4) + star(65, 65, 58, 8), 136);
  add('Paisleydroppe', line('M107 13C59 8 -4 34 13 92C25 137 113 115 79 61Q66 35 107 13Z', 6) + line('M43 69C20 75 46 107 61 81C72 57 34 45 29 67', 4) + dot(56, 36, 5) + dot(77, 23, 3), 133);
  g++;
  const raster: [string, string][] = [
    ['Fisk', fill('M16 21L50 47Q99 4 136 64Q99 123 50 80L16 108Z M99 55A7 7 0 1 0 113 55A7 7 0 1 0 99 55Z')],
    ['Berg', line('M7 96L55 13L86 65L104 32L143 96H7M39 44L56 55L68 38', 7) + dot(122, 18, 11)],
    ['Körsbär', dot(35, 81, 27) + dot(106, 91, 23) + line('M35 81Q49 21 86 13Q114 45 106 91', 5) + fill('M82 12Q46 -4 23 24Q52 42 82 12')],
    ['Nyckel', ring(38, 40, 25, 11) + line('M57 55L116 110M91 87L106 73M102 97L119 83', 9)],
    ['Snäckskal', fill('M10 60Q13 1 76 9Q140 19 131 80L72 119Z M30 50L59 96L45 40Z M64 33L72 94L81 33Z M110 49L84 95L97 40Z')],
    ['Vinge', fill('M9 115Q16 14 142 6Q139 33 70 46L125 41Q112 65 54 74L104 71Q102 105 9 115Z')],
    ['Moln', line('M32 79Q-9 58 26 39Q27 8 61 24Q94 -5 109 40Q151 43 132 78Z', 7) + [41, 78, 115].map(x => line('M' + x + ' 93l-11 20', 6)).join('')],
    ['Diamant', line('M8 40L42 9H106L141 40L75 117ZM8 40H141M42 9L75 117L106 9M51 40L75 9L96 40', 5)],
    ['Skog', fill('M9 104L34 50H22L50 10L78 50H64L89 104H58V119H42V104Z') + line('M100 62L120 24L142 62H131L144 94H96L109 62Z', 5)],
    ['Blixt', fill('M67 5H114L84 50H122L37 121L57 73H22Z') + line('M31 12L15 25M122 91L136 106', 5)]
  ];
  for (const [i, [name, body]] of raster.entries()) {
    const w = [900, 1024, 1201, 1440, 1600, 1800, 1020, 1500, 1200, 2400][i]!;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + Math.round(w * 13 / 15) + '" viewBox="0 0 150 130">' + body + '</svg>';
    const pic = sharp(Buffer.from(svg));
    const png = i % 3 !== 1;
    // Keep compressed input bytes stable across native rasterizer versions.
    const filename = 'scripts/evaluation/raster/F5' + String(i+1).padStart(2,'0') + (png ? '.png' : '.jpg');
    const bytes = !regenerateRaster ? readFileSync(filename) : await (png ? pic.png() : pic.flatten({ background: '#ffffff' }).jpeg({ quality: 90 })).toBuffer();
    add(name, '', 142);
    jobs.at(-1)!.source = 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + bytes.toString('base64');
  }
  g++;
  const red = '#aa4154', blue = '#08776b', gold = '#c08b25';
  add('Solnedgång', dot(68, 59, 48, red) + fill('M11 57Q45 74 68 57T124 57L114 79Q71 99 21 79Z', blue) + line('M35 103H100', 7, gold));
  add('Rosett', fill('M65 47Q-13 -21 17 95Q50 94 65 59Z', red) + fill('M65 47Q143 -21 113 95Q80 94 65 59Z', blue) + dot(65, 53, 16, gold), 155);
  add('Pilar', fill('M5 32H72V9L132 58L72 104V80H5Z', blue) + line('M42 42L64 58L42 72M72 42L94 58L72 72', 7, red), 158);
  add('Luftballong', fill('M52 96Q-36 14 69 5Q174 14 86 96Z', red) + fill('M60 96Q22 10 69 5Q116 10 78 96Z', blue) + fill('M49 103H89L83 123H55Z', gold), 118);
  add('Vinylskiva', dot(60, 60, 54, blue) + dot(60, 60, 27, gold) + dot(60, 60, 12, red), 116);
  add('Tulpan', line('M68 58V124M67 118Q21 113 18 76Q50 77 67 118M70 111Q93 68 122 73Q115 103 70 111', 6, blue) + fill('M15 16L51 31L68 4L88 31L121 16Q70 131 15 16Z', red), 152);
  add('Dubbelstjärna', star(71, 62, 56, 6, red) + star(71, 62, 33, 6, gold), 151);
  add('Påfågelöga', fill('M5 62Q64 -29 136 62Q64 148 5 62Z', blue) + dot(70, 62, 35, gold) + dot(70, 62, 19, red), 155);
  add('Korsade band', line('M8 14Q77 138 134 14', 13, red) + line('M7 87Q75 -37 135 87', 11, blue), 162);
  add('Humla', dot(43, 38, 27, blue) + dot(99, 38, 27, blue) + fill('M7 73Q61 2 135 73Q61 152 7 73Z', gold) + line('M49 54L49 95M87 52L87 97', 11, red), 163);
  return jobs;
}
