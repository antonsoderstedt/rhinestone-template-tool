import { featurePair } from '../ideas/detailTools';
import type { EyeArea, EyeDot } from './eyes';

// Image analysis of the editing view only. Join neighbours at a small scale
// to distinguish actual openings in a mask from the gaps between the stones.
const size = 256;
function silhouette(dots: EyeDot[], radius: number) {
  const ink = new Uint8Array(size * size);
  for (const dot of dots) {
    const x = dot.x * size,
      y = dot.y * size;
    for (let v = Math.max(0, Math.floor(y - radius)); v < Math.min(size, y + radius); v++)
      for (let u = Math.max(0, Math.floor(x - radius)); u < Math.min(size, x + radius); u++)
        if ((u + 0.5 - x) ** 2 + (v + 0.5 - y) ** 2 <= radius ** 2) ink[v * size + u] = 1;
  }
  return ink;
}

function openings(ink: Uint8Array) {
  const queue = new Uint32Array(ink.length);
  const found: { x: number; y: number; w: number; h: number; area: number }[] = [];
  for (let i = 0; i < ink.length; i++) {
    if (ink[i]) continue;
    let n = 1,
      left = size,
      right = 0,
      top = size,
      bottom = 0,
      sx = 0,
      sy = 0;
    queue[0] = i;
    ink[i] = 1;
    for (let j = 0; j < n; j++) {
      const k = queue[j],
        x = k % size,
        y = (k - x) / size;
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      sx += x + 0.5;
      sy += y + 0.5;
      for (const next of [k - 1, k + 1, k - size, k + size]) {
        if (ink[next] !== 0 || (x === 0 && next === k - 1) || (x === size - 1 && next === k + 1)) continue;
        ink[next] = 1;
        queue[n++] = next;
      }
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (left === 0 || right === size - 1 || top < size * 0.13 || bottom > size * 0.68) continue;
    if (n < 22 || w < 7 || w < h * 1.1 || w > h * 4.5 || n < w * h * 0.28) continue;
    found.push({ x: sx / n, y: sy / n, w, h, area: n });
  }
  return found;
}

function maskEyes(ink: Uint8Array, radius: number) {
  const holes = openings(ink).sort((a, b) => a.x - b.x);
  let best: EyeArea[] = [],
    score = 0;
  for (const a of holes)
    for (const b of holes) {
      const gap = b.x - a.x,
        tilt = Math.abs(a.y - b.y);
      if (gap < size * 0.12 || gap > size * 0.56 || tilt > 0.16 * gap) continue;
      const offset = Math.abs((a.x + b.x) / 2 - size / 2);
      if (offset > 0.15 * size || Math.min(a.w, b.w) < 0.18 * gap || Math.max(a.w, b.w) > 0.74 * gap)
        continue;
      const match = Math.min(a.area, b.area) / Math.max(a.area, b.area);
      if (match < 0.48) continue;
      const strength = (Math.min(a.area, b.area) * match) / (1 + (offset + 4 * tilt) / gap);
      if (strength <= score) continue;
      score = strength;
      // Include one rim around each opening. Limit by separation to avoid
      // reaching the bridge of the nose and include both sides symmetrically.
      const rx = Math.min(0.34 * gap, (a.w + b.w) / 4 + radius * 2.4) / size;
      const ry = Math.min(0.19 * gap, (a.h + b.h) / 4 + radius * 1.9) / size;
      best = [a, b].map(({ x, y }) => ({ x: x / size, y: y / size, rx, ry }));
    }
  return best;
}

// An eye centre outside an existing marker can mean the model has
// picked the eyebrow or cheek. Do not silently replace a measured or
// user-adjusted pair. The user can clear the rings to try another pair.
export function conflictsWithEyes(existing: EyeArea[], incoming: EyeArea[]) {
  return (
    existing.length > 0 &&
    existing.some((a) => !incoming.some((b) => ((b.x - a.x) / a.rx) ** 2 + ((b.y - a.y) / a.ry) ** 2 <= 1))
  );
}

export function suggestEyes(dots: EyeDot[]): EyeArea[] {
  if (dots.length < 24) return [];
  const ink = silhouette(dots, 2.2);
  for (const radius of [2.2, 3.6]) {
    const pair = maskEyes(radius === 2.2 ? ink.slice() : silhouette(dots, radius), radius);
    if (pair.length) return pair;
  }
  // Ink illustrations may instead show pupils and an upper lid. The existing
  // contrast detector can also suggest lips. Never include that third region.
  const rgba = new Uint8ClampedArray(4 * ink.length).fill(255);
  for (let i = 0; i < ink.length; i++) if (ink[i]) rgba.fill(0, 4 * i, 4 * i + 3);
  const pair = featurePair({ widthPx: size, heightPx: size, rgba }).slice(0, 2);
  for (const a of pair) {
    // A regular grid can imitate pupil contrast after sampling. Verify that
    // the real centres show a lid, a pupil and clear space beside the pupil.
    let lid = 0,
      pupil = false;
    for (const d of dots) {
      const dx = Math.abs(d.x - a.x) / a.rx,
        dy = (d.y - a.y) / a.ry;
      if (dx ** 2 + dy ** 2 > 1) continue;
      if (dy < -0.3) lid++;
      if (Math.abs(dy) < 0.3) {
        if (dx < 0.18) pupil = true;
        else if (dx < 0.52) return [];
      }
    }
    if (lid < 2 || !pupil) return [];
  }
  return pair;
}
