import type { FillKey } from './techniques';
import type { Point } from '../project';

type Match = {
  first: FillKey;
  second: FillKey;
  evidence: string;
  count: number;
};

// Dimensionless observations for the technique picker. Never derives stone
// size, cut clearance or physical dimensions from a reference photograph.
export function dotTechnique(points: readonly Point[]): Match | undefined {
  const count = points.length;
  if (count < 12 || count > 40000 || points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y)))
    return;
  const result = (first: FillKey, second: FillKey, evidence: string) => ({ first, second, evidence, count });
  const sample = Math.min(count, 192);
  const distances = new Float64Array(count);
  const spacings: number[] = [];
  const magnitude = [0, 0, 0],
    direction = [0, 0, 0];
  let pairs = 0;
  // Sample the entire design, but bound the number of neighbour searches
  // independently of the number of detected components.
  for (let i = 0; i < sample; i++) {
    const origin = points[Math.floor((i * count) / sample)];
    let nearest = Infinity;
    for (let j = 0; j < count; j++) {
      const dx = points[j].x - origin.x,
        dy = points[j].y - origin.y;
      const squared = dx * dx + dy * dy;
      distances[j] = squared;
      if (squared > 0 && squared < nearest) nearest = squared;
    }
    if (!Number.isFinite(nearest)) return;
    spacings.push(Math.sqrt(nearest));
    for (let j = 0; j < count; j++) {
      if (!distances[j] || distances[j] > nearest * 1.18 ** 2) continue;
      const a = Math.atan2(points[j].y - origin.y, points[j].x - origin.x);
      for (let m = 0; m < 3; m++) {
        const phase = 2 * (m + 1) * a;
        magnitude[m] += Math.cos(phase);
        direction[m] += Math.sin(phase);
      }
      pairs++;
    }
  }
  if (!pairs) return;
  const [axis, square, hex] = magnitude.map((x, i) => Math.hypot(x, direction[i]) / pairs);
  spacings.sort((a, b) => a - b);
  const pitch = spacings[Math.floor(sample / 2)];
  const regular =
    spacings[Math.floor(sample * 0.85)] < pitch * 1.23 && spacings[Math.floor(sample * 0.15)] > pitch * 0.78;
  if (regular && axis < 0.55 && pairs > sample * 2) {
    if (hex > 0.8 && hex > square)
      return result('hex', 'grid', 'Förskjutna rader med ungefär 60° mellan riktningarna.');
    if (square > 0.8) {
      const angle = Math.abs((Math.atan2(direction[1], magnitude[1]) * 45) / Math.PI);
      return angle > 22.5
        ? result('diagonal', 'grid', 'Lutande rader som korsar varandra i räta vinklar.')
        : result('grid', 'hex', 'Raka rader med räta vinklar och jämnt avstånd.');
    }
  }
  // Concentric bands must cover most of a turn to rule out parallel arcs.
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2;
  const radii = points
    .map(({ x, y }) => {
      const angle = Math.atan2(y - cy, x - cx) + Math.PI;
      return { radius: Math.hypot(y - cy, x - cx), sector: Math.floor((angle * 4) / Math.PI) % 8 };
    })
    .sort((a, b) => a.radius - b.radius);
  let rings = 0,
    covered = 0;
  for (let i = 0; i < count; ) {
    const sectors = new Set<number>([radii[i].sector]);
    let j = i + 1;
    while (j < count && radii[j].radius - radii[i].radius <= pitch * 0.25) {
      sectors.add(radii[j].sector);
      j++;
    }
    if (sectors.size >= 6) {
      covered += j - i;
      rings++;
    }
    i = j;
  }
  if (covered / count >= 0.72 && rings) {
    if (rings === 1) return result('contour', 'rings', 'En tunn cirkel med ett öppet centrum.');
    if (rings === 2) return result('double', 'rings', 'Två cirklar kring samma mittpunkt.');
    return result('rings', 'spiral', rings + ' koncentriska ringar med en gemensam mittpunkt.');
  }
  if (regular && pairs / sample < 2.35)
    return result('contour', 'double', 'De flesta prickarna ligger i enkla kedjor.');
  if (!regular && hex < 0.5 && square < 0.5 && axis < 0.5)
    return result('scatter', 'flow', 'Avstånd och riktning varierar. Jämför med en mjukare fyllning.');
}
