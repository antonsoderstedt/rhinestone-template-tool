import type { Row } from './run';
type Method = Row['auto'];
type XY = number[];
export function distance(a: XY[], b: XY[]) {
  if (!a.length || !b.length) return null;
  const oneWay = (src: XY[], dst: XY[]) => src.reduce((sum, p) => {
    let min = Infinity;
    for (const q of dst) min = Math.min(min, (q[0]! - p[0]!) ** 2 + (q[1]! - p[1]!) ** 2);
    return sum + Math.sqrt(min);
  }, 0) / src.length;
  return (oneWay(a, b) + oneWay(b, a)) / 2;
}
// Independent local test, equally weighted by stone. A regular lattice
// also passes, so this alone cannot establish continuity along a curve.
export function rowShare(pts: Method['pts']) {
  if (!pts.length) return 0;
  let found = 0;
  for (const [x, y, d, colour] of pts) {
    const near: number[][] = [], limit = (1.4 * (d < 2.5 ? 3.298 : 4.188)) ** 2;
    for (const [a, b, e, c] of pts) {
      if (c !== colour || d !== e) continue;
      const dx = a - x, dy = b - y, dd = dx * dx + dy * dy;
      if (!dd || dd > limit) continue;
      const t = Math.sqrt(dd);
      if (near.some(([u, v, r]) => Math.max(t, r!) <= 1.08 * Math.min(t, r!) &&
        dx * u! + dy * v! <= Math.cos(160 * Math.PI / 180) * r! * t)) {
        found++;
        break;
      }
      near.push([dx, dy, t]);
    }
  }
  return 100 * found / pts.length;
}
