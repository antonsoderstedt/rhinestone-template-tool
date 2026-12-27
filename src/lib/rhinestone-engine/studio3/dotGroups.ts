import { ALL_OVER_MAX_STONES } from '../allOver/allOverTemplate';
import { getDefaultMaterialProfile, getRecommendedHoleDiameter } from '../profiles/materialProfiles';
import { getStoneSizeProfile } from '../profiles/stoneSizes';
import type { StoneSizeId } from '../types/index';
import { closest, type DotCandidate } from './dotPattern';
import { collisions, reserve } from './spacing';

export type DotGroup = { count: number; color: string; ss: StoneSizeId; diameter: number };
const profile = getDefaultMaterialProfile();
const sizes = profile.supportedStoneSizes;
const gap = profile.minimumEdgeSpacingMm + reserve + 0.005;

// Sample colours, visual diameters and coordinates are relative observations.
// No physical diameter is read from an image. These are editable defaults.
export type SizeBands = 'normal' | 'fine' | 'single';
export function groupDots(points: readonly DotCandidate[], bandsMode: SizeBands = 'normal') {
  const ratio = bandsMode === 'fine' ? 1.08 : bandsMode === 'single' ? Infinity : 1.24;
  const palette: number[][] = [];
  const bands: number[] = [];
  const members = new Map<string, number>();
  const indices: number[] = [];
  const groups: DotGroup[] = [];
  const sums: number[][] = [];
  const ordered = points.map((p, i) => ({ ...p, i })).sort((a, b) => a.diameter - b.diameter);
  let previous = 0;
  for (const { diameter, rgb, i } of ordered) {
    if (
      !Number.isFinite(diameter) ||
      diameter <= 0 ||
      rgb.some((x) => !Number.isFinite(x) || x < 0 || x > 255)
    )
      throw Error('Kontrollera prickarnas färg och storlek.');
    // Tiny raster dots often have a continuous spread of apparent diameters.
    // In normal mode require a visible break between the two populations.
    const distinct = bandsMode !== 'normal' || diameter > previous * 1.1;
    if (!bands.length || (distinct && bands.length < sizes.length && diameter > bands[bands.length - 1] * ratio))
      bands.push(diameter);
    previous = diameter;
    const band = bands.length - 1;
    let best = Infinity,
      match = -1;
    for (let j = 0; j < palette.length; j++) {
      const [r, g, b] = palette[j];
      const error = (r - rgb[0]) ** 2 + (g - rgb[1]) ** 2 + (b - rgb[2]) ** 2;
      if (error < best) {
        best = error;
        match = j;
      }
    }
    if (best > 56 ** 2 && palette.length < 8) match = palette.push([...rgb]) - 1;
    const key = band + '/' + match;
    let index = members.get(key);
    if (index === undefined) {
      const target = (getStoneSizeProfile('SS6').stoneDiameterMm * bands[band]) / bands[0];
      const error = (ss: StoneSizeId) => Math.abs(getStoneSizeProfile(ss).stoneDiameterMm - target);
      const ss = sizes.reduce((a, b) => (error(a) <= error(b) ? a : b));
      index = groups.push({ count: 0, color: '', diameter: 0, ss }) - 1;
      members.set(key, index);
      sums.push([0, 0, 0]);
    }
    const group = groups[index];
    group.count++;
    group.diameter += diameter;
    for (let channel = 0; channel < 3; channel++) sums[index][channel] += rgb[channel];
    indices[i] = index;
  }
  groups.forEach((g, i) => {
    g.diameter /= g.count;
    g.color =
      '#' +
      sums[i]
        .map((value) =>
          Math.round(value / g.count)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  });
  return { groups, indices };
}

export function fitGroups(
  points: readonly DotCandidate[],
  indices: readonly number[],
  groups: readonly DotGroup[],
  sourceWidth: number,
  target?: number | { factor: number },
) {
  const pageWidthMm = typeof target === 'number' ? target : undefined;
  const factor = typeof target === 'object' ? target.factor : 1;
  if (
    points.length < 2 ||
    points.length > ALL_OVER_MAX_STONES ||
    indices.length !== points.length ||
    !(sourceWidth > 0 && sourceWidth <= 8192) ||
    !(factor >= 1 && Number.isFinite(factor)) ||
    (pageWidthMm !== undefined && !(pageWidthMm > 0 && pageWidthMm <= 1200))
  )
    throw Error('Kontrollera antal prickar och hela bildens bredd i mm.');
  let minD = Infinity,
    maxD = 0;
  const dots = points.map(({ x, y }, i) => {
    const group = groups[indices[i]];
    if (
      !group ||
      !sizes.includes(group.ss) ||
      !/^#[0-9a-f]{6}$/i.test(group.color) ||
      !(x >= 0 && x <= sourceWidth && y >= 0 && y <= 8192)
    )
      throw Error('Kontrollera lägen och stengrupper.');
    const { ss, color } = group;
    const d = getRecommendedHoleDiameter(ss);
    minD = Math.min(minD, d);
    maxD = Math.max(maxD, d);
    return { x, y, ss, color, d };
  });
  const nearest = closest(dots);
  if (nearest < 1e-4) throw Error('Två prickar ligger på samma plats. Ta bort en av dem.');
  // The closest pair supplies a lower bound. Pairs farther apart than
  // reach are safe even with the largest two holes at that scale.
  let minimum = (minD + gap) / nearest;
  const reach = (maxD + gap) / minimum;
  const stride = Math.ceil(sourceWidth / reach) + 3;
  const cells = new Map<number, typeof dots>();
  for (const p of dots) {
    const key = Math.floor(p.x / reach) + stride * Math.floor(p.y / reach);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cell = cells.get(key + i + j * stride);
        if (cell)
          for (const q of cell)
            minimum = Math.max(minimum, ((p.d + q.d) / 2 + gap) / Math.hypot(p.x - q.x, p.y - q.y));
      }
    const cell = cells.get(key);
    if (cell) cell.push(p);
    else cells.set(key, [p]);
  }
  const scale = pageWidthMm === undefined ? minimum * factor : pageWidthMm / sourceWidth;
  if (scale < minimum - 1e-10)
    throw Error(
      'Hålen blir för täta. Hela bilden behöver minst ' +
        (Math.ceil(minimum * sourceWidth * 10) / 10).toLocaleString('sv-SE') +
        ' mm eller mindre stenar.',
    );
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const p of dots) {
    p.x *= scale;
    p.y *= scale;
    left = Math.min(left, p.x - p.d / 2);
    top = Math.min(top, p.y - p.d / 2);
    right = Math.max(right, p.x + p.d / 2);
    bottom = Math.max(bottom, p.y + p.d / 2);
  }
  for (const p of dots) {
    p.x -= left;
    p.y -= top;
  }
  if (collisions(dots, profile.minimumEdgeSpacingMm + reserve).length)
    throw Error('Hålen blir för täta. Välj mindre stenar.');
  return { dots, width: right - left, height: bottom - top, scale };
}
