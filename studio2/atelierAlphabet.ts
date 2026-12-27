// Extend the original Studio Block dots in memory, without a network font or a
// raster text mask. Both faces use the editor's normal editable alphabet format.
const rows: Record<string, string> = {
  a: '00000e010f110f',
  b: '10101e1111111e',
  c: '00000f1010100f',
  d: '01010f1111110f',
  e: '00000e111f100e',
  f: '0609081c080808',
  g: '00000f11110f010e',
  h: '10101e11111111',
  i: '04000c0404040e',
  j: '020006020202120c',
  k: '10101214181412',
  l: '0c04040404040e',
  m: '00001a15151111',
  n: '00001e11111111',
  o: '00000e1111110e',
  p: '00001e11111e1010',
  q: '00000f11110f0101',
  r: '00001619101010',
  s: '00000f100e011e',
  t: '00081c08080906',
  u: '0000111111110f',
  v: '00001111110a04',
  w: '0000111115150a',
  x: '0000110a040a11',
  y: '00001111110f010e',
  z: '00001f0204081f',
  '&': '0c12140815120d',
  '!': '04040404040004',
  '?': '0e110102040004',
  '+': '0004041f040400',
  '-': '0000000e000000',
  '.': '00000000000004',
  ',': '0000000000000408',
  "'": '04040800000000',
  '’': '04040800000000',
  '‘': '08040400000000',
  '/': '01010204081010',
  ':': '00040000000400',
  '#': '0a0a1f0a1f0a0a',
  '♥': '000a1f1f0e0400',
};

function encode(dots: number[][], bold: boolean) {
  const cells = new Set<number>();
  const left = Math.min(...dots.map(([x]) => x));
  for (const [x, y] of dots) {
    for (const dx of bold ? [0, 1] : [0]) {
      for (const dy of bold ? [0, 1] : [0]) {
        const col = Math.round((x - left) * (bold ? 1.5 : 1)) + dx;
        const row = Math.round(y * (bold ? 1.5 : 1)) + dy;
        cells.add(row * 32 + col);
      }
    }
  }
  let data = '';
  for (const cell of cells) {
    const x = (cell % 32) * 160,
      y = Math.floor(cell / 32) * 160;
    data += String.fromCharCode(x & 255, x >> 8, y & 255, y >> 8, 0);
  }
  return btoa(data);
}

export function atelierFaces(block: Record<string, string>) {
  const glyphs: Record<string, number[][]> = {};
  for (const [letter, encoded] of Object.entries(block)) {
    const data = atob(encoded);
    const read = (offset: number) => (data.charCodeAt(offset) + 256 * data.charCodeAt(offset + 1)) / 160;
    glyphs[letter] = [];
    for (let i = 0; i < data.length; i += 5) glyphs[letter].push([read(i), read(i + 2)]);
  }
  for (const [letter, hex] of Object.entries(rows)) {
    glyphs[letter] = [];
    for (let y = 0; y < hex.length / 2; y++) {
      const bits = parseInt(hex.slice(2 * y, 2 * y + 2), 16);
      for (let x = 0; x < 5; x++) if (bits & (16 >> x)) glyphs[letter].push([x, y]);
    }
  }
  const face = (name: string, bold: boolean) => ({
    name,
    source: 'Strasstypsnitt',
    g: Object.fromEntries(Object.entries(glyphs).map(([k, dots]) => [k, encode(dots, bold)])),
  });
  return { 'studio-mix': face('Studio Mix', false), 'studio-bold': face('Studio Bold', true) };
}
