// Project from a flat sewing panel onto the closest visible triangle.
// Work in mm. Each side is viewed straight on, with +Y up, +Z facing front.
type Panel = 'body' | 'sleeve';
type Point = { x: number; y: number; panel?: Panel };
export type TriangleSurface = {
  positions: ArrayLike<number>;
  indices?: ArrayLike<number>;
  panel?: Panel;
  face?: 1 | -1;
};
type Hit = {
  z: number; nx: number; ny: number; nz: number; surface: number;
  // Offsets into positions and the two independent barycentric weights.
  triangle?: { a: number; b: number; c: number; u: number; v: number };
};
export function drapePoints(stones: Point[], surfaces: TriangleSurface[], side: 1 | -1, attach = false) {
  const hits = new Array<Hit | undefined>(stones.length);
  if (!stones.length) return hits;
  // Bucket the stone centres rather than duplicating the full garment mesh.
  const bins = new Map<number, number[]>();
  const bucket = (v: number) => Math.floor(v / 6);
  const key = (x: number, y: number) => x + 65536 * y;
  stones.forEach(({ x, y }, index) => {
    const id = key(bucket(x), bucket(y));
    const bin = bins.get(id);
    if (bin) bin.push(index);
    else bins.set(id, [index]);
  });
  for (const [surface, { positions: p, indices: i }] of surfaces.entries()) {
    const len = i?.length ?? p.length / 3;
    for (let n = 0; n < len; n += 3) {
      const a = i ? 3 * i[n] : 3 * n,
        b = i ? 3 * i[n + 1] : 3 * n + 3,
        c = i ? 3 * i[n + 2] : 3 * n + 6;
      const x = p[a],
        y = p[a + 1],
        z = p[a + 2],
        ux = p[b] - x,
        uy = p[b + 1] - y,
        vx = p[c] - x,
        vy = p[c + 1] - y;
      const denom = ux * vy - uy * vx;
      if (Math.abs(denom) < 1e-8) continue;
      const left = bucket(Math.min(x, p[b], p[c])),
        right = bucket(Math.max(x, p[b], p[c]));
      const top = bucket(Math.min(y, p[b + 1], p[c + 1])),
        bottom = bucket(Math.max(y, p[b + 1], p[c + 1]));
      for (let j = top; j <= bottom; j++)
        for (let k = left; k <= right; k++) {
          const bin = bins.get(key(k, j));
          if (!bin) continue;
          for (const id of bin) {
            const dx = stones[id].x - x,
              dy = stones[id].y - y;
            const u = (dx * vy - dy * vx) / denom;
            if (u < -1e-6 || u > 1.000001) continue;
            const v = (dy * ux - dx * uy) / denom;
            if (v < -1e-6 || u + v > 1.000001) continue;
            const uz = p[b + 2] - z,
              vz = p[c + 2] - z;
            const depth = z + uz * u + vz * v;
            const prev = hits[id];
            if (prev && side * prev.z >= side * depth) continue;
            const nx = uy * vz - uz * vy,
              ny = uz * vx - ux * vz;
            const inv = (side * Math.sign(denom)) / Math.hypot(nx, ny, denom);
            const hit: Hit = { z: depth, nx: nx * inv, ny: ny * inv, nz: denom * inv, surface };
            if (attach) hit.triangle = { a, b, c, u, v };
            hits[id] = hit;
          }
        }
    }
  }
  // Reject a wrong *visible* panel, even if the intended sleeve sits just
  // behind it. Mounting a stone on the occluded triangle hides the mistake.
  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i];
    if (!hit) continue;
    const { panel, face } = surfaces[hit.surface];
    if ((stones[i].panel && stones[i].panel !== panel) || (face && face !== side)) hits[i] = undefined;
  }
  return hits;
}
