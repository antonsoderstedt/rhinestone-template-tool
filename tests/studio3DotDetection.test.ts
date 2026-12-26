import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { dotTechnique } from '../app/studio3/ideas/dotTechnique';
import { analyzeDotPattern, detectDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';

type RGB = [number, number, number];
const black: RGB = [0, 0, 0], white: RGB = [255, 255, 255];
const red: RGB = [255, 0, 0], blue: RGB = [0, 0, 255], pink: RGB = [255, 50, 105], green: RGB = [0, 255, 0];

// Source sample centres are at half-integers. Only use shapes we drew ourselves.
function sheet({
  columns = 10, rows = 10, pitch = 14, margin = 8, background = black as RGB | null,
  colors = [red, white], radii = [2], alpha = 255, soft = false,
} = {}) {
  const widthPx = (columns - 1) * pitch + margin * 2 + 1;
  const heightPx = (rows - 1) * pitch + margin * 2 + 1;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  const fill = background ? [...background, 255] : [83, 16, 235, 0];
  for (let i = 0; i < rgba.length; i += 4) rgba.set(fill, i);
  const expected = Array.from({ length: columns * rows }, (_, i) => {
    const col = i % columns, row = Math.floor(i / columns);
    const cx = margin + col * pitch, cy = margin + row * pitch;
    const rgb = colors[(col + row) % colors.length], r = radii[i % radii.length];
    let area = 0;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const distance = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      const coverage = soft ? Math.min(1, r + 1 - distance) : Number(distance <= r);
      if (coverage <= 0) continue;
      const samples = rgb.map((v, i) => Math.round(coverage * v + (1 - coverage) * fill[i]));
      rgba.set([...samples, alpha], 4 * (x + widthPx * y));
      area += coverage;
    }
    return { x: cx + 0.5, y: cy + 0.5, rgb, diameter: Math.sqrt(4 * area / Math.PI) };
  });
  return { image: { widthPx, heightPx, rgba }, expected };
}

type Centre = { x: number; y: number };
function compare(points: Centre[], expected: Centre[], tolerance = 0, label = '') {
  const remaining = expected.slice();
  let extra = 0;
  for (const p of points) {
    const i = remaining.findIndex(q => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 <= tolerance ** 2);
    if (i < 0) extra++;
    else remaining.splice(i, 1);
  }
  expect({ missed: remaining.length, extra }, label).toEqual({ missed: 0, extra: 0 });
}

describe('Studio 3 · dot detection and evidence for reviewing the source', () => {
  it.each([
    { background: black, colors: [white, red], radii: [2] },
    { background: black, colors: [blue, red], radii: [2, 5] },
    { background: white, colors: [black, green], radii: [5, 1] },
    { background: white, colors: [blue, pink], radii: [1, 2, 3, 4, 5] },
  ])('preserves the full grid with $colors at radii $radii', options => {
    const { image, expected } = sheet(options);
    const dots = detectDotPattern(image)?.points ?? [];
    compare(dots, expected);
    expect(dotTechnique(dots)?.first).toBe('grid');
  });

  for (const background of [black, white]) for (const color of [red, blue, pink, green]) {
    it('finds all 196 dots in ' + color + ' on ' + background, () => {
      const { image, expected } = sheet({ columns: 14, rows: 14, pitch: 9, colors: [color], background });
      compare(detectDotPattern(image)?.points ?? [], expected);
    });
  }

  it('finds one centre within one source sample of each soft-edged mark across 120 raster variants', async () => {
    for (const diameter of [3, 5, 7, 9]) for (const gap of [2, 4]) {
      const pitch = diameter + gap, margin = 4 + Math.floor(pitch / 2);
      for (const colors of [[white], [red], [blue], [green], [red, white]]) {
        const { image, expected } = sheet({
          columns: 14, rows: 14, colors, pitch, margin, radii: [(diameter - 1) / 2], soft: true,
        });
        const raw = { width: image.widthPx, height: image.heightPx, channels: 4 as const };
        for (const quality of [undefined, 90, 75]) {
          const input = sharp(Buffer.from(image.rgba), { raw });
          const rgba = quality
            ? await sharp(await input.jpeg({ quality }).toBuffer()).ensureAlpha().raw().toBuffer()
            : image.rgba;
          const points = detectDotPattern({ ...image, rgba })?.points ?? [];
          compare(points, expected, 1, JSON.stringify({ diameter, gap, colors, quality }));
        }
      }
    }
  });

  it('recognises equal-luminance colour changes without losing contrast on either side of grey', () => {
    const { image, expected } = sheet({ colors: [red, black, white], background: [54, 54, 54] });
    compare(detectDotPattern(image)?.points ?? [], expected);
  });

  it.each([black, null].map(background => ({ background })))(
    'reports aligned centres, RGB and disk diameter for 378 dots on $background',
    ({ background }) => {
      // One large stone per three small ones. Diameter is independent of colour.
      const { image, expected } = sheet({ columns: 18, rows: 21, colors: [red, white], radii: [2, 2, 2, 5], background });
      const copy = image.rgba.slice();
      const result = analyzeDotPattern(image);
      expect(result.reason).toBeNull();
      compare(result.pattern?.points ?? [], expected);
      expect(result.candidates).toEqual(expected.map(p => ({ ...p, uncertain: false })));
      expect(result.pattern?.points).toEqual(result.candidates.map(({ x, y }) => ({ x, y })));
      expect(image.rgba.every((channel, i) => channel === copy[i])).toBe(true);
      expect(analyzeDotPattern(image, 50)).toEqual(result);
    },
  );

  it('keeps dots reaching all four edges, and flags those touching the frame for inspection', () => {
    const { image, expected } = sheet({ margin: 3, radii: [3] });
    const { candidates, pattern } = analyzeDotPattern(image);
    compare(pattern?.points ?? [], expected);
    expect(candidates.filter(p => p.uncertain)).toHaveLength(36);
  });

  it('avoids joining neighbouring dots via a faint coloured fringe on a dark matte', () => {
    const { image, expected } = sheet({ colors: [red], pitch: 6 });
    for (const { x, y } of expected) {
      const k = ((y - 0.5) * image.widthPx + x - 0.5) * 4;
      for (const dx of [-3, 3]) image.rgba[k + dx * 4] = 84;
    }
    const scan = analyzeDotPattern(image);
    compare(scan.pattern?.points ?? [], expected);
    expect(scan.candidates.map(p => p.rgb)).toEqual(expected.map(p => p.rgb));
  });

  it('rejects a two-sample colour bleed without swallowing isolated blue cores', () => {
    const { image, expected } = sheet({ colors: [blue], radii: [1], pitch: 5 });
    for (const { x, y } of expected) {
      const k = ((y - 0.5) * image.widthPx + x - 0.5) * 4;
      for (const sign of [-1, 1]) {
        image.rgba[k + sign * 4 + 2] = 170;
        image.rgba[k + sign * 8 + 2] = 105;
      }
    }
    const { candidates, pattern } = analyzeDotPattern(image);
    compare(pattern?.points ?? [], expected);
    expect(candidates.map(p => p.rgb)).toEqual(expected.map(p => p.rgb));
  });

  it('retains a lone larger accent for review and rejects a dominating disk as ambiguous', () => {
    const accent = sheet({ radii: [5, ...Array(99).fill(2)] });
    const scan = analyzeDotPattern(accent.image);
    compare(scan.pattern?.points ?? [], accent.expected);
    expect(scan.candidates.filter(p => p.uncertain)).toEqual([{ ...accent.expected[0], uncertain: true }]);
    const mass = sheet({ columns: 4, rows: 4, margin: 24, pitch: 30, radii: [20, ...Array(15).fill(2)] });
    expect(analyzeDotPattern(mass.image)).toMatchObject({ pattern: null, reason: 'ambiguous' });
  });

  it('reports polarity relative to the matte even when both colours are dark', () => {
    const { image } = sheet({ background: [110, 98, 120], colors: [black] });
    expect(detectDotPattern(image)?.inverted).toBe(false);
  });

  it('finds a sparse, faint, coloured layout with a large empty margin on request', () => {
    const { image, expected } = sheet({ margin: 480, rows: 2, columns: 4, colors: [[0, 0, 32]] });
    expect(analyzeDotPattern(image).pattern).toBeNull();
    const scan = analyzeDotPattern(image, 100);
    compare(scan.pattern?.points ?? [], expected);
    expect(scan.candidates.every(p => p.uncertain)).toBe(true);
  });

  it('guards the sensitivity range and distinguishes faint ink from isolated specks', () => {
    const { image, expected } = sheet({ colors: [blue], background: null, alpha: 72 });
    for (const s of [NaN, -1, Infinity, 101]) expect(() => analyzeDotPattern(image, s)).toThrow(RangeError);
    expect(analyzeDotPattern(image, 0).pattern).toBeNull();
    compare(analyzeDotPattern(image).pattern?.points ?? [], expected);
    const noise = sheet({ colors: [red], radii: [0], pitch: 4 });
    expect(analyzeDotPattern(noise.image, 100).candidates).toHaveLength(0);
  });

  it('suppresses weak two- and four-sample compression specks at normal sensitivity', () => {
    const { image, expected } = sheet({ colors: [green] });
    const tiny = [1, 2, 5, 6, 5 + image.widthPx, 6 + image.widthPx];
    for (const i of tiny) image.rgba.set([14, 7, 58, 255], 4 * (i + image.widthPx));
    compare(analyzeDotPattern(image).pattern?.points ?? [], expected);
    const manual = analyzeDotPattern(image, 100).candidates;
    expect(manual.filter(p => p.uncertain)).toHaveLength(2);
  });

  it('retains plausible centres for correction without approving too few, mixed or empty images', () => {
    const { image, expected } = sheet({ columns: 3, rows: 2 });
    const short = analyzeDotPattern(image);
    expect(short).toMatchObject({ pattern: null, reason: 'few' });
    compare(short.candidates, expected);
    const mixed = sheet({ margin: 30 });
    mixed.image.rgba.fill(255, 0, 17 * mixed.image.widthPx * 4);
    const scan = analyzeDotPattern(mixed.image);
    expect(scan).toMatchObject({ pattern: null, reason: 'ambiguous' });
    compare(scan.candidates, mixed.expected);
    for (const tone of [0, 255]) {
      image.rgba.fill(tone);
      expect(analyzeDotPattern(image, 100)).toEqual({ pattern: null, reason: 'empty', candidates: [] });
    }
  });

  it('rejects more than 40,000 identified centres without truncating to an apparently valid proposal', () => {
    const { image } = sheet({ columns: 201, rows: 200, pitch: 5, radii: [1] });
    expect(analyzeDotPattern(image)).toMatchObject({ pattern: null, reason: 'limit' });
  });

  it('does not promote a colour gradient or texture to a design even at high sensitivity', () => {
    const { image } = sheet();
    for (let y = 0; y < image.heightPx; y++) for (let x = 0; x < image.widthPx; x++) {
      image.rgba.set([x, y, Math.floor(128 + 50 * Math.sin(x * y)), 255], 4 * (y * image.widthPx + x));
    }
    for (const sensitivity of [0, 50, 100]) expect(analyzeDotPattern(image, sensitivity).pattern).toBeNull();
  });
});

it('rejects an isolated letter-like mark with a solid centroid and missing core',()=>{
  const {image,expected}=sheet({margin:34});
  for(let y=0;y<12;y++) for(let x=0;x<12;x++){
    const r=Math.hypot(x-5.5,y-5.5);
    if(r>5.9 || (r<3 && y!==5 && y!==6)) continue;
    image.rgba.set([255,255,255,255],4*((y+6)*image.widthPx+x+6));
  }
  compare(analyzeDotPattern(image).pattern?.points??[],expected);
});
