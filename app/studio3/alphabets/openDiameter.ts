/** Approximate the largest empty circle inside the tight word bounds.
 * Account for the whole perimeter of every cut. This is a reading aid,
 * never a substitute for the exact material and collision checks. */
export function openDiameter(
  points: readonly { x: number; y: number; d: number }[],
  box: { x: number; y: number; w: number; h: number },
) {
  let best = 0;
  if (!points.length) return best;
  const left = box.x - box.w / 2,
    top = box.y - box.h / 2;
  const cols = 32,
    rows = 16;
  for (let i = 1; i < cols; i++) {
    const x = (box.w * i) / cols;
    const bound = Math.min(x, box.w - x, box.h / 2);
    if (bound <= best) continue;
    const near = points.filter((p) => Math.abs(p.x - (x + left)) < bound + p.d / 2);
    for (let j = 1; j < rows; j++) {
      const y = (box.h * j) / rows;
      let radius = Math.min(bound, y, box.h - y);
      for (const p of near) {
        if (radius <= best) break;
        const dx = p.x - (x + left),
          dy = p.y - (y + top);
        radius = Math.min(radius, Math.sqrt(dx * dx + dy * dy) - p.d / 2);
      }
      best = Math.max(best, radius);
    }
  }
  return best * 2;
}
