import { placements, reserve, type Dot } from './spacing';

type Raster = { widthPx: number; heightPx: number; rgba: ArrayLike<number> };
// Ellipses are relative to the input frame, never to a re-centred layer.
export type FocusArea = { x: number; y: number; rx: number; ry: number };
export function inFocus(areas: readonly FocusArea[], x: number, y: number) {
  for (const area of areas) {
    if (((x - area.x) / area.rx) ** 2 + ((y - area.y) / area.ry) ** 2 <= 1) return true;
  }
  return false;
}
type Options = { focus?: readonly FocusArea[]; width: number; ss: string; d: number; gap: number; threshold: number; invert: boolean };

// The source grid is only an image-analysis device. Features and separation
// tests are specified as fractions of the selected physical hole pitch.
function classify(image: Raster, options: Options, pitch: number) {
  const { widthPx: w, heightPx: h, rgba } = image;
  const luma = new Uint8Array(w * h);
  const sum = new Uint32Array((w + 1) * (h + 1));
  const stride = w + 1;
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = x + y * w;
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], a = rgba[i * 4 + 3];
      if (!(r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255 && a >= 0 && a <= 255))
        throw new RangeError('Ogiltiga bildpunkter.');
      luma[i] = Math.round(255 - (255 - r * 0.2126 - g * 0.7152 - b * 0.0722) * a / 255);
      row += luma[i];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }
  const sourcePitch = pitch * w / options.width;
  const radius = Math.max(1, Math.round(sourcePitch * 0.45));
  // A faint thread can be much lighter than its neighbours yet darker than
  // the global threshold. Reject low-contrast texture before boosting detail.
  const bits = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - radius), bottom = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const i = x + y * w;
      if (!rgba[4 * i + 3]) continue;
      const left = Math.max(0, x - radius), right = Math.min(w, x + radius + 1);
      const mean = (sum[bottom * stride + right] - sum[top * stride + right] -
        sum[bottom * stride + left] + sum[top * stride + left]) / ((right - left) * (bottom - top));
      const difference = luma[i] - mean;
      const focused = options.focus?.length && inFocus(options.focus, (x + 0.5) / w, (y + 0.5) / h);
      // Inside selected details preserve fainter relative edges, not flat texture.
      const boost = focused ? Math.min(96, Math.max(0, Math.abs(difference) - 5) * 2.3)
        : Math.min(80, Math.max(0, Math.abs(difference) - 24) * 0.94);
      const value = luma[i] + Math.sign(difference) * boost;
      bits[i] = Number(options.invert ? value >= options.threshold : value <= options.threshold);
    }
  }
  // A single bright compression artefact must not open an entire missing
  // stone in a solid area. Keep transparent cut-outs and diagonal threads.
  if (sourcePitch > 3) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = x + y * w;
      if (!bits[i] && rgba[4 * i + 3] && bits[i - 1] && bits[i + 1] && bits[i - w] && bits[i + w] &&
          bits[i - 1 - w] && bits[i + 1 - w] && bits[i - 1 + w] && bits[i + 1 + w]) bits[i] = 1;
    }
  }
  // Subdivide small source images to provide enough samples across one hole.
  const scale = Math.max(1, Math.min(Math.ceil(5 / sourcePitch), Math.floor(Math.sqrt(2400000 / (w * h)))));
  const cols = w * scale + 2, rows = h * scale + 2;
  const mask = new Uint8Array(cols * rows);
  for (let y = 1; y < rows - 1; y++) {
    const row = Math.floor((y - 1) / scale) * w;
    for (let x = 1; x < cols - 1; x++) mask[y * cols + x] = bits[row + Math.floor((x - 1) / scale)];
  }
  return { mask, cols, rows, mm: options.width / (cols - 2) };
}

type Mask = ReturnType<typeof classify>;

// Suppress tiny isolated ink specks without dropping long single-sample hairs.
function clean({ mask, cols, rows }: Mask, pitch: number) {
  const isolated: number[] = [];
  const queue = new Int32Array(mask.length);
  const adjacent = [-1, 1, -cols, cols, -cols - 1, -cols + 1, cols - 1, cols + 1];
  for (let start = cols + 1; start < (rows - 1) * cols; start++) {
    if (mask[start] !== 1) continue;
    mask[start] = 2;
    queue[0] = start;
    let size = 1, left = cols, right = 0, top = rows, bottom = 0;
    for (let n = 0; n < size; n++) {
      const i = queue[n], x = i % cols, y = (i - x) / cols;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (const delta of adjacent) {
        const next = i + delta;
        if (mask[next] !== 1) continue;
        mask[next] = 2;
        queue[size++] = next;
      }
    }
    const span = Math.max(right - left + 1, bottom - top + 1);
    if (size < 0.105 * pitch * pitch && span < 0.72 * pitch)
      for (let j = 0; j < size; j++) mask[queue[j]] = 0;
    else if (span - 1 < 1.05 * pitch || span <= 1.65 * pitch) {
      const x = Math.round((right + left) / 2), y = Math.round((bottom + top) / 2);
      const center = x + y * cols;
      if (mask[center] !== 2) continue;
      if (span - 1 >= 1.05 * pitch) {
        // A round pupil just wider than the spacing would otherwise turn
        // into two off-centre stones. Keep long strokes and hollow centres.
        if (size < 0.55 * span * span) continue;
        let compact = true;
        for (let j = 0; j < size; j++) {
          const i = queue[j];
          if ((i % cols - x) ** 2 + (Math.floor(i / cols) - y) ** 2 >= (0.98 * pitch) ** 2) {
            compact = false;
            break;
          }
        }
        if (!compact) continue;
      }
      isolated.push(center);
    }
  }
  return isolated;
}

// Chamfer distance to the nearest unprinted sample. A one-cell empty border
// closes crops at the exact edge instead of losing the last row of material.
function distances({ mask, cols, rows }: Mask) {
  const field = new Float32Array(mask.length);
  const diagonal = Math.SQRT2;
  for (let i = cols + 1; i < (rows - 1) * cols; i++) if (mask[i])
    field[i] = Math.min(Math.min(field[i - 1], field[i - cols]) + 1,
      Math.min(field[i - cols - 1], field[i - cols + 1]) + diagonal);
  for (let i = (rows - 1) * cols - 1; i >= cols + 1; i--) if (mask[i])
    field[i] = Math.min(field[i], Math.min(field[i + 1], field[i + cols]) + 1,
      Math.min(field[i + cols - 1], field[i + cols + 1]) + diagonal);
  return field;
}

// Sparse foreground marks need a single centred row. In solid ink, a pale
// mark instead needs open ground along both sides, down to a single sample.
function density({ mask, cols, rows }: Mask, step: number) {
  const radius = Math.round(1.06 * step);
  const sum = new Uint32Array(mask.length);
  for (let y = 1; y < rows - 1; y++) {
    let line = 0;
    for (let x = 1, i = y * cols + 1; x < cols - 1; x++, i++) {
      if (mask[i]) line++;
      sum[i] = line + sum[i - cols];
    }
  }
  return (i: number) => {
    const x = i % cols, y = (i - x) / cols;
    const l = Math.max(0, x - radius - 1), r = Math.min(cols - 2, x + radius);
    const t = Math.max(0, y - radius - 1), b = Math.min(rows - 2, y + radius);
    return (sum[b * cols + r] - sum[b * cols + l] - sum[t * cols + r] + sum[t * cols + l]) / ((b - t) * (r - l));
  };
}

export function portrait(image: Raster, options: Options): Dot[] {
  const { widthPx: w, heightPx: h } = image;
  const { width, d, threshold } = options;
  const height = width * h / w;
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 ||
      w > 8192 || h > 8192 || w * h > 4194304 || image.rgba?.length !== w * h * 4)
    throw new RangeError('Kontrollera bildens storlek och innehåll.');
  if (!Number.isFinite(width) || width < 1 || width > 1200 || height > 1200 ||
      !Number.isFinite(threshold) || threshold < 0 || threshold > 255 || typeof options.invert !== 'boolean')
    throw new RangeError('Kontrollera motivets mått och tröskelvärde.');
  if (options.focus && (options.focus.length > 12 || options.focus.some(a =>
    !(a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1 && a.rx > 0 && a.rx <= 1 && a.ry > 0 && a.ry <= 1))))
    throw new RangeError('Välj upp till tolv detaljområden inom bilden.');
  const { place, gap, dots, maxCount } = placements({ ss: options.ss, d, gap: options.gap, style: 'raw' });
  const pitch = d + gap + reserve + 0.005;
  if (Math.min(width, height) < d) return [];
  const grid = classify(image, options, pitch);
  const { cols, rows, mm } = grid;
  const step = pitch / mm;
  const isolated = clean(grid, step);
  const field = distances(grid);
  const inset = d / 2;
  function add(x: number, y: number) {
    if (x < inset || y < inset || x > width - inset || y > height - inset) return;
    if (dots.length === maxCount) throw new RangeError('För många stenar. Välj en mindre bredd eller större stenar.');
    place({ x, y });
  }
  function at(i: number) {
    add((i % cols - 0.5) * mm, (Math.floor(i / cols) - 0.5) * mm);
  }
  for (const i of isolated) at(i);
  // First reserve medial ridges of positive strokes. Work across the normal
  // instead of accepting every edge, which doubles a single eyelid.
  const radius = Math.max(2, Math.round(step * 0.75));
  const diagonal = Math.round(radius / Math.SQRT2);
  const axes = [1, cols, cols + 1, cols - 1];
  const far = [radius, cols * radius, (cols + 1) * diagonal, (cols - 1) * diagonal];
  const shiftX = [radius, 0, diagonal, -diagonal];
  function across(i: number, axis: number, side: number) {
    const x = (i % cols) + side * shiftX[axis];
    if (x <= 0 || x >= cols - 1) return 0;
    return field[i + side * far[axis]] ?? 0;
  }
  const cover = density(grid, step);
  const interior = new Uint8Array(field.length);
  const contours: number[] = [];
  for (let i = cols + 1; i < (rows - 1) * cols; i++) {
    const r = field[i];
    if (!r) continue;
    if (r > 1.18 * step + 1) { interior[i] = 1; continue; }
    const fraction = cover(i);
    const dense = Math.max(0, Math.min(1, (fraction - 0.56) / 0.31));
    const edge = (0.115 + 0.495 * dense) * step + 0.5;
    if (r >= edge) {
      interior[i] = 1;
      if (Math.min(field[i - 1], field[i + 1], field[i - cols], field[i + cols]) < edge) {
        const focused = options.focus?.length && inFocus(options.focus,
          (i % cols - 0.5) * mm / width, (Math.floor(i / cols) - 0.5) * mm / height);
        if (dense < 0.35 || focused) contours.push(i);
      }
    }
    // Prioritise the narrow channels between paired stitches where a third
    // pale line cuts across. A lattice phase can otherwise miss every other slot.
    if (fraction > 0.64 && r >= 0.5 * step && r <= 1.16 * step) {
      for (let j = 0; j < axes.length; j++) {
        const e = axes[j], tangent = j ^ 1;
        if (r > field[i - e] && r >= field[i + e] &&
            Math.max(across(i, j, -1), across(i, j, 1)) < 0.43 * step &&
            Math.min(across(i, tangent, -1), across(i, tangent, 1)) < 0.34 * step) {
          at(i);
          break;
        }
      }
    }
    if (r > 0.50 * step + 0.5 || (fraction > 0.68 && r < 0.46 * step + 0.5)) continue;
    for (let j = 0; j < axes.length; j++) {
      const e = axes[j];
      if (r > field[i - e] && r >= field[i + e] && !across(i, j, -1) && !across(i, j, 1)) {
        at(i);
        break;
      }
    }
  }
  // Trace the ink side of both outer edges and counterforms. This leaves a
  // physical gap along a negative stroke even if the source line is hair-thin.
  for (const i of contours) at(i);
  // Complete broad ink masses on a regular staggered lattice, with the same
  // collision index covering every edge, medial point and interior stone.
  const row = pitch * Math.sqrt(3) / 2;
  for (let j = 0, y = inset; y <= height - inset; j++, y += row)
    for (let x = inset + (j % 2) * pitch / 2; x <= width - inset; x += pitch)
      if (interior[(Math.floor(y / mm) + 1) * cols + Math.floor(x / mm) + 1]) add(x, y);
  // Bridge any wider spaces where the two sets of rows meet.
  const stride = Math.max(1, Math.floor(step * 0.23));
  for (let y = 1; y < rows - 1; y += stride) for (let x = 1; x < cols - 1; x += stride) {
    const i = y * cols + x;
    if (interior[i] && field[i] < 2.5 * step) at(i);
  }
  return dots;
}
