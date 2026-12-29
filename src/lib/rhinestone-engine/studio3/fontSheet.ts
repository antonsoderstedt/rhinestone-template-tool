type Centre = { x: number; y: number };

// All distances in mm. Rank whitespace only to suggest guides. Never snap source dots.
export function rowCuts(points: readonly Centre[], height: number, count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 64 || !Number.isFinite(height) || height <= 0)
    throw Error('Kontrollera antal rader och bildhöjd.');
  const ys = [...new Set(points.map(p => p.y))].sort((a, b) => a - b);
  const gaps = ys.slice(1).map((y, i) => ({ size: y - ys[i], middle: (y + ys[i]) / 2 }));
  const boundaries = gaps.sort((a, b) => b.size - a.size).slice(0, count - 1)
    .map(g => g.middle).sort((a, b) => a - b);
  if (boundaries.length !== count - 1) throw Error('För få stenar för antalet rader.');
  return [0, ...boundaries, height];
}

export function sheetRows<T extends Centre>(raw: string, points: readonly T[], cuts: number[], diameter: number, hole?: (p:T)=>number) {
  const lines = raw.normalize('NFC').split(/\r?\n/);
  const chars = Array.from(lines.join(''));
  if (lines.some(l => !l) || chars.length > 128 || lines.some(l => l.length > 64) || new Set(chars).size !== chars.length ||
      chars.some(k => !/^[\p{L}\p{N}\p{P}\p{S}]$/u.test(k)))
    throw Error('Ange 1–128 unika tecken (högst 64 per rad) utan mellanslag eller tomma rader.');
  if (cuts.length !== lines.length + 1 || cuts[0] !== 0 || !Number.isFinite(diameter) || diameter <= 0 ||
      cuts.some((c, i) => !Number.isFinite(c) || c > 1200 || (i > 0 && c <= cuts[i - 1])))
    throw Error('Kontrollera radgränserna och bildmåtten.');
  const rows = lines.map((keys, i) => ({ keys, top: cuts[i], bottom: cuts[i + 1], points: [] as T[] }));
  for (const p of points) {
    const radius=(hole?.(p)??diameter)/2;
    const row = rows.find(r => p.y < r.bottom);
    if (!row || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
        p.y - radius < row.top - 1e-8 || p.y + radius > row.bottom + 1e-8)
      throw Error('Ett hål korsar en radgräns eller bildkant. Justera gränsen eller bildbredden.');
    row.points.push(p);
  }
  if (rows.some(r => !r.points.length)) throw Error('En rad saknar stenar. Kontrollera indelningen.');
  return rows;
}
