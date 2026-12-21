// Generate local centres in millimetres for the editable shape and image layers.
// Raster data stays here, independent of the canvas zoom and the cut engine.
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const limit = 300000;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const make = (w, h) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(w));
    canvas.height = Math.max(1, Math.ceil(h));
    return canvas.getContext('2d', { willReadFrequently: true });
  };

  function shape(c, name) {
    c.translate(300, 300);
    c.scale(265, 265);
    c.beginPath();
    if (name === 'heart') {
      c.moveTo(0, -0.54);
      for (const s of [1, -1]) {
        if (s < 0) c.moveTo(0, -0.54);
        c.bezierCurveTo(0.32 * s, -1.16, 1.02 * s, -0.97, 1.02 * s, -0.39);
        c.bezierCurveTo(1.02 * s, 0.19, 0.43 * s, 0.55, 0, 1);
      }
    } else if (name === 'circle') c.arc(0, 0, 1, 0, tau);
    else if (name === 'crescent') {
      c.arc(0, 0, 1, 0, tau);
      // Subtract the second disk, including the part outside the first.
      c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.arc(0.58, -0.19, 0.88, 0, tau);
    } else if (name === 'star' || name === 'flower') {
      const petals = name === 'flower';
      const n = petals ? 360 : 10;
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n;
        const r = petals ? 0.72 + 0.28 * Math.cos(6 * a) : i % 2 ? 0.46 : 1;
        c.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      }
    } else if (name === 'diamond') {
      c.moveTo(0, -1);
      c.lineTo(1, 0);
      c.lineTo(0, 1);
      c.lineTo(-1, 0);
    } else if (name === 'bolt') {
      for (const [x, y] of [
        [0.06, -1],
        [0.96, -1],
        [0.27, -0.19],
        [0.94, -0.19],
        [-0.7, 1],
        [-0.23, 0.14],
        [-0.98, 0.14],
      ])
        c.lineTo(x, y);
    } else c.rect(-1, -1, 2, 2);
    c.fill();
  }

  // Draw glyphs on tangents of one baseline. Fit the actual ink afterwards
  // so slanted letters and accents do not get clipped by their advance widths.
  function lettering(o, width) {
    const lines = String(o.text ?? '')
      .slice(0, 240)
      .split(/\r?\n/)
      .slice(0, 8);
    if (!lines.some((line) => line.trim())) return null;
    const font = (o.italic ? 'italic ' : '') + (o.bold ? 'bold ' : '') + '120px ' + (o.font || 'Georgia');
    const m = make(1, 1);
    m.font = font;
    const arc = (clamp(+o.arc || 0, -55, 55) * Math.PI) / 180;
    const glyphs = [];
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity,
      y = 0;
    for (const line of lines) {
      const chars = Array.from(line.trim(), (ch) => ({ ch, met: m.measureText(ch) }));
      if (!chars.length) {
        y += 145;
        continue;
      }
      const natural = chars.reduce((n, g) => n + g.met.width, 0);
      const gapMM = clamp(+o.tracking || 0, 0, 10);
      const gap = (natural * gapMM) / Math.max(width * 0.25, width - (chars.length - 1) * gapMM);
      const length = natural + gap * (chars.length - 1);
      const bend = chars.length > 1 ? arc : 0;
      const radius = bend ? length / (2 * bend) : 0;
      let pen = -length / 2;
      for (const { ch, met } of chars) {
        const offset = pen + met.width / 2;
        const a = length ? (2 * bend * offset) / length : 0;
        const x = bend ? radius * Math.sin(a) : offset;
        const row = y + (bend ? radius * (1 - Math.cos(a)) : 0);
        const dx = -met.width / 2,
          dy = 40;
        glyphs.push({ ch, x, y: row, a, dx, dy });
        for (const u of [dx - met.actualBoundingBoxLeft, dx + met.actualBoundingBoxRight]) {
          for (const v of [dy - met.actualBoundingBoxAscent, dy + met.actualBoundingBoxDescent]) {
            const X = x + Math.cos(a) * u - Math.sin(a) * v,
              Y = row + Math.sin(a) * u + Math.cos(a) * v;
            left = Math.min(left, X);
            right = Math.max(right, X);
            top = Math.min(top, Y);
            bottom = Math.max(bottom, Y);
          }
        }
        pen += met.width + gap;
      }
      y += 145;
    }
    const scale = Math.min(3, 1650 / Math.max(1, right - left, bottom - top));
    const c = make((right - left) * scale + 14, (bottom - top) * scale + 14);
    c.font = font;
    c.translate(7 - left * scale, 7 - top * scale);
    c.scale(scale, scale);
    for (const g of glyphs) {
      c.save();
      c.translate(g.x, g.y);
      c.rotate(g.a);
      c.fillText(g.ch, g.dx, g.dy);
      c.restore();
    }
    return c;
  }

  function inkBounds(p, w, h) {
    let l = w,
      t = h,
      r = -1,
      b = -1;
    for (let i = 3; i < p.length; i += 4)
      if (p[i] >= 96) {
        const x = (i >> 2) % w,
          y = Math.floor((i >> 2) / w);
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        if (y > b) b = y;
      }
    return r < l || b < t ? null : [l, t, r - l + 1, b - t + 1];
  }

  // Decoded assets are immutable. Reuse the same thresholded pixels and crop
  // for every preview, budget candidate and regeneration of the image layer.
  const imageMasks = new WeakMap();
  function imported(img) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    if (imageMasks.has(img)) return imageMasks.get(img);
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = make(img.naturalWidth * scale, img.naturalHeight * scale);
    const { width: w, height: h } = c.canvas;
    c.drawImage(img, 0, 0, w, h);
    const frame = c.getImageData(0, 0, w, h),
      p = frame.data;
    let alpha = 0,
      edge = 0,
      hits = 0,
      lo = 255,
      hi = 0;
    for (let i = 0; i < w * h; i++) {
      const n = i * 4,
        l = 0.2126 * p[n] + 0.7152 * p[n + 1] + 0.0722 * p[n + 2];
      if (p[n + 3] < 64) alpha++;
      if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) {
        edge += l;
        hits++;
      }
      lo = Math.min(lo, l);
      hi = Math.max(hi, l);
      p[n] = l;
    }
    // Keep the existing threshold for saved layers and boolean operations.
    // New imports must explicitly confirm an opaque, uniform or faint source.
    const useAlpha = alpha > w * h * 0.002,
      flat = !useAlpha && hi - lo < 4,
      mid = (lo + hi) / 2,
      light = edge / hits > mid;
    let visibleInk = false;
    for (let i = 0; i < p.length; i += 4) {
      const on = useAlpha ? p[i + 3] >= 96 : flat || (light ? p[i] < mid : p[i] > mid);
      // A tiny transparent corner alone must never pass the import check.
      if (on && p[i + 3] >= 96) visibleInk = true;
      p[i + 3] = on ? 255 : 0;
    }
    c.putImageData(frame, 0, 0);
    const bounds = inkBounds(p, w, h);
    // Map the mask crop back to the original for the split view. Rounding
    // the two canvas dimensions can make their scale factors slightly differ.
    const crop = bounds?.map((v, i) => v * (i % 2 ? img.naturalHeight / h : img.naturalWidth / w));
    const result = {
      src: c,
      bounds,
      crop,
      ratio: crop && crop[3] / crop[2],
      issue: !bounds || !visibleInk ? 'empty' : flat ? 'flat' : !useAlpha && hi - lo < 16 ? 'faint' : null,
    };
    imageMasks.set(img, result);
    return result;
  }

  function raster(o, w, h) {
    let src, bounds;
    if (o.type === 'motif' && o.motifPoints20) {
      // Rebuild a silhouette from the generated motif, leaving its editable
      // recipe and all individual stone adjustments in the project.
      src = make(w, h);
      src.translate(w / 2, h / 2);
      src.scale(w / o.w, h / o.h);
      const radius = Math.max(o.d * 0.8, o.pitch * 0.72);
      for (const [x, y] of o.motifPoints20) {
        src.beginPath();
        src.arc(x, y, radius, 0, tau);
        src.fill();
      }
    } else if (o.type === 'text') src = lettering(o, w);
    else if (o.type === 'image') {
      const image = imported(window.maskImages?.[o.image]);
      if (!image?.bounds) return null;
      ({ src, bounds } = image);
    } else {
      src = make(600, 600);
      shape(src, o.shape);
    }
    if (!src) return null;
    const { width: W, height: H } = src.canvas;
    bounds ??= inkBounds(src.getImageData(0, 0, W, H).data, W, H);
    if (!bounds) return null;
    const c = make(w, h);
    c.imageSmoothingQuality = 'high';
    c.drawImage(src.canvas, ...bounds, 0, 0, w, h);
    const pixels = c.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = pixels[i * 4 + 3] >= 112 ? 1 : 0;
    return mask;
  }

  // Follow oriented boundary edges, including internal holes. A right turn at
  // a diagonal contact keeps distinct contours from crossing into each other.
  function trace(mask, w, h, sx, sy, pitch, put) {
    const stride = w + 1,
      step = [1, stride, -1, -stride];
    const edges = new Uint8Array(stride * (h + 1));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          v = y * stride + x;
        if (!mask[i]) continue;
        if (y === 0 || !mask[i - w]) edges[v] |= 1;
        if (x === w - 1 || !mask[i + 1]) edges[v + 1] |= 2;
        if (y === h - 1 || !mask[i + w]) edges[v + stride + 1] |= 4;
        if (x === 0 || !mask[i - 1]) edges[v + stride] |= 8;
      }
    const loops = [];
    for (let start = 0; start < edges.length; start++)
      while (edges[start]) {
        let v = start,
          d = 0;
        const row = [];
        do {
          row.push(v);
          for (const turn of [1, 0, 3, 2]) {
            const next = (d + turn) % 4;
            if (edges[v] & (1 << next)) {
              d = next;
              break;
            }
          }
          edges[v] &= ~(1 << d);
          v += step[d];
        } while (v !== start && edges[v]);
        if (row.length >= 4) loops.push(row);
        if (loops.length > 24000) {
          put.limit4 = true;
          return;
        }
      }
    loops.sort((a, b) => b.length - a.length);
    for (const row of loops) {
      const n = row.length,
        path = [];
      const smooth = clamp(Math.round((0.19 * pitch) / Math.max(sx, sy)), 1, 4);
      let length = 0;
      for (let j = 0; j <= n; j++) {
        let x = 0,
          y = 0;
        for (let k = -smooth; k <= smooth; k++) {
          const v = row[(j + k + n) % n];
          x += v % stride;
          y += Math.floor(v / stride);
        }
        x = (x / (2 * smooth + 1) - w / 2) * sx;
        y = (y / (2 * smooth + 1) - h / 2) * sy;
        if (j) length += Math.hypot(x - path[j - 1].x, y - path[j - 1].y);
        path.push({ x, y, length });
      }
      if (length < 0.35 * pitch) continue;
      const count = clamp(Math.floor(length / (pitch * 1.022)), 1, limit);
      let j = 1;
      for (let k = 0; k < count; k++) {
        const at = (k * length) / count;
        while (j < n && path[j].length < at) j++;
        const a = path[j - 1],
          b = path[j],
          f = (at - a.length) / (b.length - a.length || 1);
        put(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
      }
    }
  }

  function inset(mask, w, h, sx, sy, depth) {
    const next = new Uint8Array(mask.length);
    const ring = Array.from({ length: 28 }, (_, i) => [
      Math.round((depth * Math.cos((i * tau) / 28)) / sx),
      Math.round((depth * Math.sin((i * tau) / 28)) / sy),
    ]);
    for (let i = 0; i < mask.length; i++)
      if (mask[i]) {
        const x = i % w,
          y = Math.floor(i / w);
        next[i] = ring.every(
          ([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && mask[i + dy * w + dx]
        )
          ? 1
          : 0;
      }
    return next;
  }

  window.studioImageMask4 = imported;
  window.studioRaster = raster;
  window.maskDots = function maskDots(o, lib = {}) {
    const W = Number(o.w),
      H = Number(o.h),
      d = Number(o.d),
      pitch = Math.max(d + 0.51, Number(o.pitch) || d * 1.3);
    if (!(d > 0 && W >= d && H >= d && Number.isFinite(W + H + pitch))) return [];
    const X = (W - d) / 2,
      Y = (H - d) / 2;
    const scale = Math.min(10 / pitch, 1080 / Math.max(W, H));
    const w = Math.max(5, Math.round(W * scale)),
      h = Math.max(5, Math.round(H * scale));
    let mask;
    try {
      mask = raster(o, w, h);
    } catch (e) {
      if (e.name === 'SecurityError') return [];
      throw e;
    }
    if (!mask) return [];
    const inside = (x, y) =>
      Math.abs(x) <= X + 1e-6 &&
      Math.abs(y) <= Y + 1e-6 &&
      !!mask[clamp(Math.floor((y / H + 0.5) * h), 0, h - 1) * w + clamp(Math.floor((x / W + 0.5) * w), 0, w - 1)];
    const fill = o.fill || 'outline',
      accent = !o.uniform20 && lib[fill]?.accent?.(o.ss),
      dots = [],
      bins = new Map(),
      gap = Math.max(d + 0.508, pitch * 0.935, accent ? window.sizes[accent] + 0.508 : 0);
    const stride = Math.ceil(W / gap) + 5;
    function put(x, y, tilePoint) {
      const diameter = tilePoint?.[4] || window.sizes?.[tilePoint?.[3]] || d;
      if (dots.length >= limit || Math.abs(x) * 2 + diameter > W + 1e-6 || Math.abs(y) * 2 + diameter > H + 1e-6)
        return;
      const k = Math.floor(x / gap) + Math.floor(y / gap) * stride;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const a = bins.get(k + j * stride + i);
          if (a)
            for (const p of a) {
              const min = tilePoint ? (diameter + (p[4] || window.sizes?.[p[3]] || d)) / 2 + 0.508 : gap;
              if ((x - p[0]) ** 2 + (y - p[1]) ** 2 < min * min - 1e-9) return;
            }
        }
      const p = tilePoint ? [x, y, tilePoint[2], tilePoint[3], tilePoint[4]] : [x, y];
      dots.push(p);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(p);
    }
    const outline = () => trace(mask, w, h, (2 * X) / w, (2 * Y) / h, pitch, put);
    let seed = o.seed4 || 213578299;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    function* generate4() {
      if (fill === 'outline' || fill === 'double') {
        outline();
        if (fill === 'double' && X > pitch && Y > pitch)
          trace(
            inset(mask, w, h, (2 * X) / w, (2 * Y) / h, 1.08 * pitch),
            w,
            h,
            (2 * X) / w,
            (2 * Y) / h,
            pitch,
            put
          );
      } else if (fill === 'scatter') {
        const tries = Math.min(2500000, Math.ceil((10 * W * H) / (pitch * pitch)));
        for (let i = 0; i < tries && dots.length < limit; i++) {
          if (i % 12000 === 0) yield i / tries;
          const x = (random() * 2 - 1) * X,
            y = (random() * 2 - 1) * Y;
          if (inside(x, y)) put(x, y);
        }
      } else if (
        fill !== 'fade' &&
        fill !== 'hex' &&
        fill !== 'solid' &&
        lib[fill]?.pts?.length &&
        lib[fill].w > 0 &&
        lib[fill].h > 0
      ) {
        const entry = lib[fill];
        const factor = entry.pitch > 0 ? pitch / entry.pitch : 1;
        let tile = {
          w: entry.w * factor,
          h: entry.h * factor,
          pts: entry.pts.map(([x, y, color, size]) => [
            x * factor,
            y * factor,
            color,
            accent && size !== entry.ss ? accent : o.ss,
          ]),
        };
        // Repeat the actual motif cell, not a whole sheet with its blank margins.
        if (entry.period?.[0] > 0 && entry.period[1] > 0 && entry.make) {
          const ss = o.ss || Object.keys(window.sizes || {}).find((key) => Math.abs(window.sizes[key] - d) < 0.001);
          const maxD = accent ? Math.max(d, window.sizes[accent]) : d,
            spacing = Math.max(pitch, (d + maxD) / 2 + 0.52),
            tw = entry.period[0] * spacing,
            th = entry.period[1] * spacing;
          if (ss)
            try {
              const pts = entry.make(tw + maxD, th + maxD, ss, pitch, o.uniform20);
              tile = { w: pts.stepX || tw, h: pts.stepY || th, pts };
            } catch {
              /* Use the precomputed preview for unsupported minimum sizes. */
            }
        }
        const nx = Math.ceil(X / tile.w) + 1,
          ny = Math.ceil(Y / tile.h) + 1;
        let budget = 4000000;
        outer: for (let row = -ny; row <= ny; row++)
          for (let col = -nx; col <= nx; col++) {
            for (const p of tile.pts) {
              const [u, v] = p;
              if (--budget < 0 || dots.length >= limit) {
                put.limit4 = true;
                break outer;
              }
              const x = u + col * tile.w + ((o.offset4?.[0] || 0) % tile.w),
                y = v + row * tile.h + ((o.offset4?.[1] || 0) % tile.h);
              if (budget % 8000 === 0) yield (row + ny) / (2 * ny + 1);
              if (inside(x, y)) put(x, y, p);
            }
          }
        if (accent) dots.mixed20 = true;
      } else {
        const hex = fill !== 'solid',
          dy = hex ? (pitch * Math.sqrt(3)) / 2 : pitch;
        const rows = Math.min(1000, Math.floor((2 * Y) / dy)),
          cols = Math.min(1000, Math.floor((2 * X) / pitch));
        for (let j = 0; j <= rows && dots.length < limit; j++) {
          if (j % 24 === 0) yield j / (rows + 1);
          const y = (j - rows / 2) * dy,
            n = cols - (hex && j % 2 && cols > 0 ? 1 : 0);
          for (let i = 0; i <= n; i++) {
            const x = (i - n / 2) * pitch;
            if (inside(x, y) && (fill !== 'fade' || random() < 0.1 + 0.9 * (0.5 - y / H) ** 1.4)) put(x, y);
          }
        }
        // Recover narrow letter strokes that fell between the regular rows.
        if (o.type === 'text' && fill !== 'fade') outline();
      }
      if (!dots.length && inside(0, 0)) put(0, 0);
      if (put.limit4 || dots.length >= limit) {
        dots.length = 0;
        dots.problem4 = 'Ytan är för stor. Öka avståndet eller minska ytan.';
      }
      return dots;
    }
    const task = generate4();
    if (
      (W * H) / (pitch * pitch) > 14000 &&
      typeof computeFill4 === 'function' &&
      doc.objects.some((x) => x.id === o.id) &&
      !['outline', 'double'].includes(fill)
    )
      return computeFill4(o, task);
    let r;
    do {
      r = task.next();
    } while (!r.done);
    return r.value;
  };
})();
