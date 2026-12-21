import { getDefaultMaterialProfile } from '../src/lib/rhinestone-engine/profiles/materialProfiles';

/** x and y are hole centres in mm. The final field is the physical hole diameter in mm. */
export type CatalogPoint = readonly [number, number, string | null, string, number];

/**
 * Find the smallest uniform spacing which preserves every centre and hole diameter.
 * The pair that sets the limit for mixed holes need not be the closest pair.
 * Keep both measurements so switching to a single SS needs no new point scan.
 */
export function measureCatalog(points: readonly CatalogPoint[]) {
  if (!points.length) throw Error('Empty catalog item.');
  const gap = getDefaultMaterialProfile().minimumEdgeSpacingMm;
  const sizes: Record<string, number> = {};
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity,
    largest = 0;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [a, b, , size, diameter] of points) {
    if (!Number.isFinite(a + b + diameter) || diameter <= 0) throw Error('Invalid catalog stone.');
    x = Math.min(x, a);
    y = Math.min(y, b);
    right = Math.max(right, a);
    bottom = Math.max(bottom, b);
    largest = Math.max(largest, diameter);
    x0 = Math.min(x0, a - diameter / 2);
    y0 = Math.min(y0, b - diameter / 2);
    x1 = Math.max(x1, a + diameter / 2);
    y1 = Math.max(y1, b + diameter / 2);
    sizes[size] = (sizes[size] || 0) + 1;
  }
  const axis = right - x > bottom - y ? 0 : 1;
  const ordered = points.slice().sort((a, b) => a[axis] - b[axis]);
  // Same rounding allowance as templateImport/preflight for a 3-decimal cut file.
  const safeGap = gap + 0.003;
  let nearest = Infinity,
    scale = 0,
    tight = false;
  for (let i = 1; i < ordered.length && nearest > 0; i++) {
    const a = ordered[i];
    for (let j = i - 1; j >= 0; j--) {
      const b = ordered[j];
      // Beyond this bound a pair cannot tighten either minimum or alter the verdict.
      if (a[axis] - b[axis] > Math.max(nearest, (largest + safeGap) / scale, largest + gap)) break;
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      nearest = Math.min(nearest, distance);
      const radii = (a[4] + b[4]) / 2;
      tight ||= distance - radii < gap - 1e-8;
      scale = Math.max(scale, (radii + safeGap) / distance);
      if (!distance) break;
    }
  }
  if (points.length === 1) scale = 1;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  if (Number.isFinite(scale)) {
    for (const [a, b, , , diameter] of points) {
      minX = Math.min(minX, a * scale - diameter / 2);
      minY = Math.min(minY, b * scale - diameter / 2);
      maxX = Math.max(maxX, a * scale + diameter / 2);
      maxY = Math.max(maxY, b * scale + diameter / 2);
    }
  }
  return {
    mx: (right + x) / 2,
    my: (bottom + y) / 2,
    w: right - x,
    h: bottom - y,
    cx: (x1 + x0) / 2,
    cy: (y1 + y0) / 2,
    ow: x1 - x0,
    oh: y1 - y0,
    p: Number.isFinite(nearest) ? nearest : null,
    scale: Number.isFinite(scale) ? scale : null,
    minW: Number.isFinite(scale) ? maxX - minX : null,
    minH: Number.isFinite(scale) ? maxY - minY : null,
    largest,
    tight,
    safeGap,
    sizes,
  };
}
