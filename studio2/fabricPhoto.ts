// Optical preview only. The source photograph and the millimetre layout stay immutable.
type Stone = { x: number; y: number; d: number; color: string; holeD?: number; outside?: boolean };
type View = {
  angle: number; power: number; zoom: number; centerX: number; centerY: number;
  panX?: number; panY?: number; hideWarnings?: boolean;
};
type RGB = [number, number, number];
const tau = Math.PI * 2;
const sat = (n: number) => Math.max(0, Math.min(1, n));
const randomPhase = (x: number, y: number) => {
  const h = Math.sin(x * 51.071 + y * 29.489) * 19231.551;
  return (h - Math.floor(h)) * tau;
};

function makeLayer(source: HTMLCanvasElement, w: number, h: number) {
  const image = source.ownerDocument.createElement('canvas');
  image.width = w;
  image.height = h;
  const g = image.getContext('2d');
  if (!g) throw Error('Kan inte visa bilden i den här webbläsaren.');
  return { image, g };
}

// Sample one small copy once. Gentle differences across a seam approximate its
// local slope. Transparent pixels must never read as deep creases at the hem.
function fabric(source: HTMLCanvasElement, width: number, height: number) {
  const ratio = Math.min(1, 640 / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * ratio)),
    h = Math.max(1, Math.round(source.height * ratio));
  const { image, g } = makeLayer(source, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, 0, 0, w, h);
  let pixels: Uint8ClampedArray;
  try {
    pixels = g.getImageData(0, 0, w, h).data;
  } catch {
    // An opaque cross-origin canvas can still be displayed without pixel sampling.
    pixels = new Uint8ClampedArray(w * h * 4).fill(160);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  }
  const lum = new Float32Array(w * h),
    nx = new Float32Array(w * h),
    ny = new Float32Array(w * h);
  const texture = new Float32Array(w * h);
  let cutout = false;
  for (let i = 0; i < lum.length; i++) {
    const p = i * 4;
    lum[i] = (0.2126 * pixels[p] + 0.7152 * pixels[p + 1] + 0.0722 * pixels[p + 2]) / 255;
    if (pixels[p + 3] < 16) cutout = true;
  }
  const sample = (i: number, offset: number) => (pixels[4 * (i + offset) + 3] > 96 ? lum[i + offset] : lum[i]);
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const i = y * w + x;
      const gain = 1.35 / (0.31 + lum[i]);
      nx[i] = Math.tanh(gain * (sample(i, 3) - sample(i, -3)));
      ny[i] = Math.tanh(gain * (sample(i, 3 * w) - sample(i, -3 * w)));
      const local = (sample(i, 1) + sample(i, -1) + sample(i, w) + sample(i, -w)) * 0.25;
      texture[i] = Math.min(1, Math.abs(local - lum[i]) * gain * 4);
    }
  // Accept a partially covered stone until the entire disk is off the fabric.
  function contact(p: Stone) {
    const r = p.d * 0.5;
    if (
      ![p.x, p.y, p.d].every(Number.isFinite) ||
      r <= 0 ||
      p.x + r <= 0 ||
      p.y + r <= 0 ||
      p.x - r >= width ||
      p.y - r >= height
    )
      return -1;
    const X = (p.x * w) / width,
      Y = (p.y * h) / height;
    if (X >= 0 && X < w && Y >= 0 && Y < h) {
      const i = Math.floor(Y) * w + Math.floor(X);
      if (pixels[i * 4 + 3] > 16) return i;
    }
    const a = (r * w) / width,
      b = (r * h) / height;
    for (let y = Math.max(0, Math.floor(Y - b)); y < Math.min(h, Y + b); y++) {
      for (let x = Math.max(0, Math.floor(X - a)); x < Math.min(w, X + a); x++) {
        const dx = Math.max(0, Math.abs(X - x - 0.5) - 0.5) / a,
          dy = Math.max(0, Math.abs(Y - y - 0.5) - 0.5) / b;
        if (dx * dx + dy * dy < 1 && pixels[4 * (y * w + x) + 3] > 16) return y * w + x;
      }
    }
    return -1;
  }
  const pad = 16;
  const shadow = cutout ? makeLayer(source, w + 2 * pad, h + 2 * pad) : undefined;
  if (shadow) {
    const ctx = shadow.g;
    ctx.filter = 'blur(5px)';
    ctx.drawImage(image, pad, pad);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#25202a';
    ctx.fillRect(0, 0, w + 2 * pad, h + 2 * pad);
  }
  const light = makeLayer(source, w, h);
  const veil = light.g.createImageData(w, h);
  let lastX = NaN,
    lastY = NaN;
  function illuminate(lx: number, ly: number) {
    if (lastX !== lx || lastY !== ly) {
      for (let i = 0; i < lum.length; i++) {
        const n = lx * nx[i] + ly * ny[i],
          k = i * 4;
        veil.data[k] = n > 0 ? 255 : 19;
        veil.data[k + 1] = n > 0 ? 249 : 21;
        veil.data[k + 2] = n > 0 ? 237 : 31;
        veil.data[k + 3] = pixels[k + 3] * Math.abs(n) * 0.21;
      }
      light.g.putImageData(veil, 0, 0);
      lastX = lx;
      lastY = ly;
    }
    return light.image;
  }
  return { lum, nx, ny, texture, contact, shadow: shadow?.image, hPad: pad / w, vPad: pad / h, illuminate };
}

function parseColor(color: string): RGB {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? parseInt(color.slice(1), 16) : 0xe7eff8;
  return [c >> 16, (c >> 8) & 255, c & 255];
}
function tint(c: RGB, gain: number, white = 0) {
  const k = gain * (1 - white);
  return (
    'rgb(' +
    Math.round(c[0] * k + 255 * white) +
    ',' +
    Math.round(c[1] * k + 255 * white) +
    ',' +
    Math.round(c[2] * k + 255 * white) +
    ')'
  );
}

// A brilliant cut seen from above: opposed crown facets, reflected pavilion
// and table. Reflection follows the light. The cut orientation stays fixed.
function jewel(source: HTMLCanvasElement, c: RGB, key: number, energy: number) {
  const { image, g } = makeLayer(source, 80, 80);
  g.translate(40, 40);
  g.scale(40, 40);
  const edge = g.createLinearGradient(-1, -1, 0.85, 1);
  edge.addColorStop(0, tint(c, 0.57, 0.45));
  edge.addColorStop(0.38, tint(c, 0.32));
  edge.addColorStop(0.77, tint(c, 0.95, 0.18));
  edge.addColorStop(1, tint(c, 0.23));
  g.beginPath();
  g.arc(0, 0, 1, 0, tau);
  g.fillStyle = edge;
  g.fill();
  const point = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];
  const step = tau / 10;
  for (let i = 0; i < 10; i++) {
    const a = i * step;
    const left = point(0.96, a - step / 2),
      right = point(0.96, a + step / 2);
    const lo = point(0.405, a - step / 2),
      hi = point(0.405, a + step / 2),
      mid = point(0.665, a);
    const side = Math.cos(a - key);
    const beam = Math.pow(Math.max(0, side), 34) * energy;
    const returnLight = Math.cos(3 * a + key * 2.0);
    const fill = (p: [number, number], q: [number, number], r: [number, number], gain: number, shine: number) => {
      g.beginPath();
      g.moveTo(...p);
      g.lineTo(...q);
      g.lineTo(...r);
      g.closePath();
      g.fillStyle = tint(c, gain * (0.67 + 0.61 * energy), sat(shine * (0.4 + energy)));
      g.fill();
    };
    fill(left, right, mid, 0.61 + 0.35 * side, 0.06 + beam);
    fill(left, mid, lo, 0.62 + 0.29 * returnLight, 0.07 + Math.max(0, -side) * energy * 0.28);
    fill(right, hi, mid, 0.7 - 0.37 * returnLight, 0.02 + 0.45 * beam);
    fill(lo, mid, hi, 0.72 - 0.27 * side, 0.07 + energy * sat(-side) ** 18);
    fill(lo, hi, point(0.09, key + 1), 0.69 + 0.21 * returnLight, 0.08 + energy * sat(returnLight) ** 18 * 0.68);
  }
  const table = g.createLinearGradient(...point(-0.43, key), ...point(0.43, key));
  table.addColorStop(0, '#1b24345c');
  table.addColorStop(0.74, '#ffffff08');
  table.addColorStop(1, '#ffffffa8');
  g.beginPath();
  g.arc(0, 0, 0.4, 0, tau);
  g.fillStyle = table;
  g.fill();
  return image;
}

function glow(source: HTMLCanvasElement, shadow: boolean) {
  const { g, image } = makeLayer(source, 80, 80);
  const gradient = g.createRadialGradient(40, 40, 0, 40, 40, 40);
  gradient.addColorStop(0, shadow ? '#130f18' : 'white');
  gradient.addColorStop(shadow ? 0.51 : 0.24, shadow ? '#18111dc0' : '#eef7ff7c');
  gradient.addColorStop(1, shadow ? '#130f1800' : '#daecff00');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 80, 80);
  if (!shadow) {
    g.translate(40, 40);
    g.rotate(-0.27);
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      g.lineTo(39, 0);
      g.lineTo(2.4, 2.4);
      g.rotate(Math.PI / 2);
    }
    g.closePath();
    g.fill();
  }
  return image;
}

export function createFabricPhoto(
  background: HTMLCanvasElement,
  width: number,
  height: number,
  stones: readonly Stone[]
) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw Error('Kontrollera plaggets mått.');
  const cloth = fabric(background, width, height);
  const shade = glow(background, true),
    shine = glow(background, false);
  const cache = new Map<string, HTMLCanvasElement>();
  const misses: number[] = [];
  const flagged = stones.filter((p) => p.outside);
  const list = stones.flatMap((p, index) => {
    const i = cloth.contact(p);
    if (i < 0) {
      misses.push(index);
      return [];
    }
    return [{ ...p, i, rgb: parseColor(p.color), phase: randomPhase(p.x, p.y) }];
  });
  const omitted = stones.length - list.length;
  const render = (canvas: HTMLCanvasElement, view: View) => {
    const g = canvas.getContext('2d');
    const W = canvas.width,
      H = canvas.height;
    if (!g || !W || !H || canvas === background) return omitted;
    const scale = Math.min(W / width, H / height) * view.zoom;
    const X = W * (0.5 + (view.panX ?? 0)) - view.centerX * scale,
      Y = H * (0.5 + (view.panY ?? 0)) - view.centerY * scale,
      w = width * scale,
      h = height * scale;
    const angle = (view.angle * Math.PI) / 180,
      lx = Math.cos(angle),
      ly = Math.sin(angle),
      power = sat(view.power);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = true;
    const studio = g.createRadialGradient(
      W * 0.5 + W * 0.19 * lx,
      H * 0.5 + H * 0.19 * ly,
      0,
      W * 0.5,
      H * 0.5,
      Math.hypot(W, H) * 0.65
    );
    studio.addColorStop(0, '#faf9f5');
    studio.addColorStop(1, '#dcd9d4');
    g.fillStyle = studio;
    g.fillRect(0, 0, W, H);
    if (cloth.shadow) {
      const padX = w * cloth.hPad,
        padY = h * cloth.vPad;
      const offset = scale * 3 * power;
      g.globalAlpha = 0.25;
      g.drawImage(
        cloth.shadow,
        X - padX - offset * lx,
        Y - padY + scale * 2 - offset * ly,
        w + padX * 2,
        h + padY * 2
      );
      g.globalAlpha = 1;
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(background, X, Y, w, h);
    g.globalAlpha = power;
    if (power) g.drawImage(cloth.illuminate(lx, ly), X, Y, w, h);
    g.imageSmoothingQuality = 'low';
    for (const p of list) {
      const x = X + p.x * scale,
        y = Y + p.y * scale,
        r = p.d * scale * 0.5;
      if (x + 3 * r < 0 || y + 3 * r < 0 || x - 3 * r > W || y - 3 * r > H) continue;
      const i = p.i,
        tilt = lx * cloth.ny[i] - ly * cloth.nx[i],
        face = lx * cloth.nx[i] + ly * cloth.ny[i];
      const local = angle + tilt * 0.75 - p.phase;
      const spec = sat(Math.cos(local)) ** 46;
      const energy = sat(
        0.23 + 0.15 * cloth.lum[i] + power * (0.37 + 0.34 * face + 0.22 * Math.sin(p.phase * 2) + 0.32 * spec)
      );
      if (r >= 1.2) {
        const displacement = r * (0.12 + 0.23 * power) * (0.94 - 0.3 * face),
          span = r * (1.54 + cloth.texture[i] * 0.12);
        g.globalAlpha = 0.5 + 0.17 * power;
        g.drawImage(shade, x - span - displacement * lx, y - span - displacement * ly, 2 * span, 2 * span);
      }
      g.globalAlpha = 1;
      if (r < 2.5) {
        g.fillStyle = tint(p.rgb, 0.47 + 0.62 * energy, 0.03 + power * spec * 0.84);
        g.beginPath();
        g.arc(x, y, r, 0, tau);
        g.fill();
        if (r > 1.3) {
          g.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.55 * energy) + ')';
          g.beginPath();
          g.arc(x + 0.43 * lx * r, y + 0.43 * ly * r, r * 0.31, 0, tau);
          g.fill();
        }
      } else {
        const turn = ((Math.round((local * 24) / tau) % 24) + 24) % 24,
          level = Math.round(energy * 6);
        const key = p.color + '/' + turn + '/' + level;
        let tile = cache.get(key);
        if (!tile) {
          tile = jewel(background, p.rgb, (turn * tau) / 24, level / 6);
          if (cache.size >= 384) cache.delete(cache.keys().next().value!);
          cache.set(key, tile);
        }
        g.save();
        g.translate(x, y);
        g.rotate(p.phase);
        g.drawImage(tile, -r, -r, r * 2, r * 2);
        g.restore();
      }
      if (power > 0.15 && spec > 0.78 && r > 1.6) {
        const reach = Math.min(50, r * 3.1);
        g.globalAlpha = power * (spec - 0.78) * 4.3;
        g.drawImage(shine, x + lx * r * 0.55 - reach, y + ly * r * 0.55 - reach, reach * 2, reach * 2);
      }
    }
    if (!view.hideWarnings && flagged.length) {
      g.globalAlpha = 1;
      g.strokeStyle = '#ff5b00';
      for (const p of flagged) {
        const radius = (p.holeD ?? p.d) * scale / 2;
        g.lineWidth = Math.max(1.5, radius * 0.58);
        g.beginPath();
        g.arc(X + p.x * scale, Y + p.y * scale, radius + g.lineWidth / 2, 0, tau);
        g.stroke();
      }
    }
    g.restore();
    return omitted;
  };
  return Object.assign(render, { misses });
}
