import { outline } from './wardrobe';

type Pt = [number, number];
type Ring = Pt[];

// Include the handle, hood and peak in the preview mesh only. The fill area
// deliberately stops before these folds and stays in the garment plane.
function panels(style: string, back: boolean): Ring[] {
  const rings = outline(style, back);
  if (style === 'tote') {
    const handle: Ring = [];
    for (const dir of [1, -1]) {
      for (let i = 0; i <= 36; i++) {
        const a = (Math.PI * (dir === 1 ? i : 36 - i)) / 36;
        handle.push([(0.225 + dir * 0.027) * Math.cos(a), 0.368 - (0.337 + dir * 0.026) * Math.sin(a)]);
      }
    }
    rings.push(handle);
  }
  if (style === 'cap' && !back)
    rings.push([
      [-0.5, 0.612],
      [-0.404, 0.679],
      [0, 0.707],
      [0.404, 0.679],
      [0.5, 0.612],
      [0.468, 0.783],
      [0.39, 0.935],
      [0.278, 0.992],
      [0.16, 0.969],
      [0, 0.944],
      [-0.16, 0.969],
      [-0.278, 0.992],
      [-0.39, 0.935],
      [-0.468, 0.783],
    ]);
  if (style === 'zip') {
    const [center, neck, rim] = rings[0];
    const hood: Ring = [
      [-rim[0], rim[1]],
      [-neck[0], neck[1]],
      center,
      neck,
      rim,
      [0.183, 0.178],
      [0.161, 0.076],
      [0.105, 0.021],
      [0.079, 0.012],
      [0, 0.006],
      [-0.079, 0.012],
      [-0.105, 0.021],
      [-0.161, 0.076],
      [-0.183, 0.178],
    ];
    rings.push(hood);
    if (!back) rings.splice(1, 1); // The zip is visible metal, excluded only from the stone field.
  }
  return rings;
}

// Slice at every vertex before tessellating. Inside each band, the order
// of boundary intersections is fixed. Pairing them even-odd preserves gaps
// between trouser legs and cut-outs on the back of a cap.
export function patternSurface(style: string, side: 1 | -1, width: number, height: number) {
  const rings = panels(style, side === -1);
  const pts = rings.flat();
  const levels = Array.from(
    new Set([...pts.map(([, y]) => y), ...Array.from({ length: 61 }, (_, i) => i / 60)])
  ).sort((a, b) => a - b);
  const edges = rings.flatMap((ring) =>
    ring.map(([x, y], i) => {
      const [ex, ey] = ring[(i + 1) % ring.length],
        dx = ex - x,
        dy = ey - y;
      return { x, y, dx, dy, len: dx * dx + dy * dy, at: (v: number) => x + ((v - y) * dx) / dy };
    })
  );
  function depth(x: number, y: number) {
    // At sewn edges the two faces taper towards one another. Keep the
    // folded brim in front of the cap and the hood over the back panel.
    let nearest = 1;
    for (const edge of edges) {
      const u = x - edge.x,
        v = y - edge.y;
      const t = edge.len ? Math.min(1, Math.max(0, (u * edge.dx + v * edge.dy) / edge.len)) : 0;
      const dx = u - t * edge.dx,
        dy = v - t * edge.dy;
      nearest = Math.min(nearest, dx * dx + dy * dy);
    }
    const distance = Math.sqrt(nearest);
    const fold = 0.007 * Math.sin(27 * x + 4 * y) + 0.004 * Math.sin(49 * x - 6 * y);
    let z = (0.037 + fold) * Math.sin((Math.min(1, distance / 0.108) * Math.PI) / 2);
    if (style === 'cap')
      z =
        0.35 * Math.sqrt(Math.max(0, 1 - 4 * x * x)) * Math.min(1, 2.4 * y) +
        (side === 1 ? Math.max(0, y - 0.65) * 1.19 : 0);
    if (style === 'beanie') z *= 2.6;
    if (style === 'tote' || style === 'sack') z *= 0.6;
    return side * (0.15 + z * Math.min(width, height));
  }
  const positions: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const vertices = new Map<string, number>();
  function vertex(x: number, y: number) {
    const key = x.toFixed(7) + '/' + y.toFixed(7);
    const found = vertices.get(key);
    if (found !== undefined) return found;
    const index = positions.length / 3;
    vertices.set(key, index);
    positions.push(x * width * side, -y * height, depth(x, y));
    uv.push(x + 0.5, 1 - y);
    return index;
  }
  for (let i = 1; i < levels.length; i++) {
    const top = levels[i - 1],
      bottom = levels[i],
      middle = (top + bottom) / 2;
    if (bottom - top < 1e-8) continue;
    const active = edges
      .filter((edge) => edge.y > middle !== edge.y + edge.dy > middle)
      .sort((a, b) => a.at(middle) - b.at(middle));
    for (let k = 0; k < active.length; k += 2) {
      const left = active[k],
        right = active[k + 1];
      if (!(right.at(middle) - left.at(middle) > 1e-8)) continue;
      const lt = left.at(top),
        rt = right.at(top),
        lb = left.at(bottom),
        rb = right.at(bottom);
      let a = vertex(lt, top),
        b = vertex(lb, bottom);
      // The x lattice stays aligned above and below each band, including
      // the transition from a single waistband to the two hanging legs.
      for (let j = 1; j <= 56; j++) {
        const x = j / 56 - 0.5;
        const c = vertex(Math.max(lt, Math.min(rt, x)), top);
        const d = vertex(Math.max(lb, Math.min(rb, x)), bottom);
        if (c !== a) indices.push(a, b, c);
        if (d !== b) indices.push(c, b, d);
        a = c;
        b = d;
        if (x >= Math.max(rt, rb)) break;
      }
    }
  }
  return { positions, indices, uv };
}
