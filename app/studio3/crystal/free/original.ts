import type { Drawing, Part } from '@/src/lib/rhinestone-engine/studio3/composition';

export const petalRequest = (text: string) => /blommandala|kalejdoskop|kronblad/i.test(text);

// A known decoration ('stjärnor', 'blad') must not suppress the request to
// draw a distinctive subject. Ask the local model for actual contour points.
export function needsContour(text: string) {
  return /(?:^|[^\p{L}])(?:drake|drakar|krona|kronor|fågel|örn|djur|ansikte|porträtt|katt|kattmask|lejon|tiger|svan|häst|svala|eld|ros|orm|uggla|varg|räv|rosett|dödskalle|panter|ängel|änglar|fjärilsvingar|elefant|delfin|hund|ponny|kanin|enhörning|örnvingar|dragon|cat|skull|bird|tiger|wolf|swan|portrait)(?:en|et|ar|erna|or|s)?(?:$|[^\p{L}])/iu.test(
    text
  );
}

// Construct a family of free curves in a shared normalized drawing frame.
// Unlike the fixed radial mark, each petal is a separate editable contour.
export function petalDrawing(text: string, seed: number, colors: string[], aspect: number): Drawing {
  const m = text
    .toLowerCase()
    .match(/(\d+|tre|fyra|fem|sex|sju|åtta|nio)\s*(?:(?:böjda|raka|stora|små) )?(?:kronblad|blad|uddar)/);
  const n = m
    ? /^\d+$/.test(m[1])
      ? Number(m[1])
      : ['tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio'].indexOf(m[1]) + 3
    : 5 + (seed % 4);
  if (n < 3 || n > 9) throw Error('Välj mellan tre och nio kronblad.');
  const palette = colors.length ? colors : ['#ecf3ff', '#f395c8', '#f8cc76'];
  const radius = 45,
    tau = Math.PI * 2;
  const phase = (((seed % 1147) / 1147) * tau) / n;
  const bend = /rak|symmetrisk/i.test(text)
    ? 0
    : (/spiral|sväng|snurr|böjd/i.test(text) ? 1.2 : ((seed % 809) / 809 - 0.5) * 1.8) / n;
  const width = (2.05 + ((seed % 193) / 193) * 0.75) / n;
  const lift = 0.21 + ((seed % 103) / 103) * 0.14;
  const parts: Part[] = Array.from({ length: n }, (_, i) => {
    const path = Array.from({ length: 12 }, (_, j) => {
      const t = (tau * j) / 12,
        k = 0.5 - 0.5 * Math.cos(t);
      const a = phase + (tau * i) / n + bend * (k - 0.5) + width * Math.sin(t);
      const r = radius * (lift + k * (1 - lift));
      return [50 + r * Math.cos(a) * Math.min(1, 1 / aspect), 50 + r * Math.sin(a) * Math.min(1, aspect)];
    });
    const xs = path.map(([x]) => x),
      ys = path.map(([, y]) => y);
    const left = Math.min(...xs),
      top = Math.min(...ys);
    const w = Math.max(1, Math.max(...xs) - left),
      h = Math.max(1, Math.max(...ys) - top);
    const pct = (v: number) => Math.min(100, Math.max(0, v));
    return {
      kind: 'loop',
      x: left + w / 2,
      y: top + h / 2,
      w,
      h,
      tilt: 0,
      count: 1,
      turns: 1,
      ink: i % palette.length,
      fill: /dubbel/i.test(text) ? 'double' : /fyll(?:d|t)/i.test(text) ? 'solid' : 'outline',
      points: path.map(
        ([x, y]) => [pct(((x - left) / w) * 100), pct(((y - top) / h) * 100)] as [number, number]
      ),
    };
  });
  return { title: 'Blommandala · ' + n + ' kronblad', parts, palette };
}

export function alignedVariation(parts: Part[], index: number): Part[] {
  const mirror = index === 1 || index === 4;
  const scale = [1, 1, 0.88, 0.76, 0.84][index] ?? 1;
  return parts.map((part) => ({
    ...part,
    x: 50 + (part.x - 50) * scale * (mirror ? -1 : 1),
    y: 50 + (part.y - 50) * scale,
    w: Math.max(1, part.w * scale),
    h: Math.max(1, part.h * scale),
    tilt: mirror ? -part.tilt : part.tilt,
    points: part.points?.map(([x, y]) => [mirror ? 100 - x : x, y]),
  }));
}
