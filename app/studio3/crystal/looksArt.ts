import {
  bounds,
  brushes,
  crystal,
  layerBase,
  motif,
  rose,
  shape,
  shapes,
  type Layer,
  type Point,
  type Project,
  type Recipe,
} from '../project';
import { ground, type Zone } from '../preview/ground';
import { dotBounds } from '../scene';
import type { Context } from './propose';

const gold = '#f8ce77',
  ice = '#79d5ff',
  opal = '#b9a5ff';
export const looks = {
  legs: [
    { title: 'Y2K · Stjärnfall', colors: [crystal, rose, gold], bends: 5, brush: 'double', gem: 'spark' },
    { title: 'Hjärtkedja', colors: [rose, crystal, '#fd4176'], bends: 6, brush: 'mixed', gem: 'heart' },
    { title: 'Månsken', colors: [ice, opal, crystal], bends: 3, brush: 'double', gem: 'moon' },
    { title: 'Vildros', colors: [gold, '#8ee2ce', rose], bends: 4, brush: 'smooth', gem: 'flower' },
    { title: 'Elektrisk puls', colors: [opal, crystal, '#dcfc61'], bends: 7, brush: 'mixed', gem: 'bolt' },
  ],
  hoodie: [
    { title: 'Kromvingar', colors: [crystal, opal, ice] },
    { title: 'Eldlinjer', colors: ['#ff674f', gold, crystal] },
    { title: 'Saturnus', colors: [ice, crystal, '#ba88ff'] },
    { title: 'Rosett och pärlor', colors: [rose, crystal, '#ff537f'] },
    { title: 'Nattblom', colors: [gold, '#82eed7', rose] },
  ],
} as const;

type Gem = keyof typeof shapes;
type Brush = keyof typeof brushes;
function stroke(name: string, path: Point[], style: Brush, options: Partial<Layer>) {
  const { x, y, w } = bounds(path);
  return layerBase('stroke', name, { x, y, width: w, rings: [path], style, ...options });
}
function gem(kind: Gem, width: number, options: Partial<Layer>) {
  // A broader four-point glint keeps its tips even with a dense stone fill.
  const outline =
    kind === 'spark'
      ? [
          [0, -12],
          [3, -3],
          [10, 0],
          [3, 3],
          [0, 12],
          [-3, 3],
          [-10, 0],
          [-3, -3],
        ].map(([x, y]) => ({ x, y }))
      : shape(kind);
  return layerBase('shape', shapes[kind], {
    width,
    rings: [outline],
    style: width < 27 || kind === 'moon' ? 'contour' : 'hex',
    ...options,
  });
}
function curve(n: number, fn: (t: number) => Point) {
  return Array.from({ length: n + 1 }, (_, i) => fn(i / n));
}

// Seek a continuous run on both legs without changing existing artwork.
// The automatic all-over fill adapts to obstacles and is guarded separately.
function freeRun(ctx: Context, left: Zone, right: Zone) {
  const top = left[2] - left[4] / 2,
    bottom = top + left[4];
  const occupied: [number, number][] = [];
  function mark(b: ReturnType<typeof bounds>) {
    if ([left, right].some((z) => Math.abs(z[1] - b.x) < (z[3] + b.w) / 2 + 6))
      occupied.push([b.y - b.h / 2 - 9, b.y + b.h / 2 + 9]);
  }
  for (const e of ctx.scene.entries) {
    if (e.layer.kind === 'fabric') continue;
    if (e.dots.length) mark(dotBounds(e.dots));
    for (const piece of e.vinyl) mark(bounds(piece.rings.flat()));
  }
  let start = top,
    height = 0,
    cursor = top;
  occupied.push([bottom, bottom]);
  for (const [a, b] of occupied.sort((x, y) => x[0] - y[0])) {
    if (a > bottom) break;
    if (a - cursor > height) {
      height = a - cursor;
      start = cursor;
    }
    cursor = Math.max(b, cursor);
  }
  if (height < left[4] * 0.48)
    throw Error('Byxbenen behöver en sammanhängande fri yta. Flytta ett motiv eller prova andra sidan.');
  return { start, height };
}

export function legArt(ctx: Context, index: number, [color, accent, highlight]: string[]) {
  const { garment } = ctx.p;
  const { lineL, lineR } = ground(garment).zones;
  if (!lineL || !lineR) throw Error('Kontrollera att båda byxbenen ryms i plaggets kontur.');
  const { start, height } = freeRun(ctx, lineL, lineR);
  const { bends, brush, gem: kind, title } = looks.legs[index];
  const step = height / bends;
  const width = Math.min(lineL[3], lineR[3], step * 1.16);
  if (width < 44) throw Error('Byxbenen är för smala för mönstret. Kontrollera plaggets mått.');
  const pair = { side: garment.side, pair: true };
  const point = (t: number) => {
    const a = t * Math.PI,
      wave = Math.sin(a);
    const turn = kind === 'bolt' ? (2 / Math.PI) * Math.asin(wave) : wave;
    const amplitude = kind === 'spark' ? 0.24 + 0.055 * Math.sin((t * Math.PI) / bends) : 0.285;
    return { x: lineL[1] - amplitude * width * turn, y: start + step * t };
  };
  const layers = [
    stroke(
      title,
      curve(bends * 28, (t) => point(t * bends)),
      brush,
      { ...pair, ss: 'SS10', color, accent }
    ),
  ];
  for (let i = 0; i < bends; i++) {
    const dir = i % 2 ? -1 : 1;
    const x = lineL[1] + dir * width * 0.16,
      y = start + step * (i + 0.5);
    const size = width * (i % 2 ? 0.31 : 0.4);
    layers.push(
      gem(kind === 'spark' && i % 2 ? 'star' : kind, size, {
        ...pair,
        x,
        y,
        color: i % 2 ? accent : highlight,
        rotation: dir * (kind === 'bolt' ? 8 : 15),
      })
    );
    // Each short, tapering stroke follows the outside of one bend. Keep the
    // extra track apart even at the steepest part of the main curve.
    const echo = curve(20, (t) => {
      const p = point(i + 0.14 + t * 0.72);
      return { x: p.x - dir * (9 + width * 0.055 * Math.sin(t * Math.PI)), y: p.y };
    });
    layers.push(
      stroke('Glitterspår ' + (i + 1), echo, kind === 'bolt' ? 'raw' : 'fade', {
        ...pair,
        color: i % 2 ? highlight : accent,
      })
    );
    if (width >= 68 && kind !== 'bolt')
      layers.push(
        gem(kind === 'flower' ? 'diamond' : 'spark', width * 0.135, {
          ...pair,
          x: x + dir * width * 0.16,
          y: y - step * (kind === 'moon' ? 0.4 : 0.3),
          color,
        })
      );
    if (kind === 'spark' && width >= 78) {
      const flourish = curve(24, (t) => {
        const p = point(i + 0.06 + 0.61 * t);
        return { x: p.x + dir * (9 + width * 0.028 * t), y: p.y };
      });
      layers.push(
        stroke('Ljusbåge ' + (i + 1), flourish, 'fade', { ...pair, color: i % 2 ? accent : highlight })
      );
    }
  }
  return layers;
}

// Work in a common mm drawing frame fitted to each side's calibrated zones.
// A zip front has two chest panels and no central print area.
export function hoodieArt(p: Project, index: number, [color, accent, highlight]: string[]) {
  const layers: Layer[] = [];
  for (const side of ['back', 'front'] as const) {
    const back = side === 'back';
    const { zones, face } = ground({ ...p.garment, side });
    const { mid, topL, armL, cuffL } = zones;
    const zip = p.garment.model === 'zip' && !back;
    const body = zip ? topL : mid;
    if (!body || !armL || !cuffL)
      throw Error('Kontrollera plaggets kontur på båda sidor. Det behövs plats på kroppen och ärmarna.');
    const scale = Math.min(body[3] / (zip ? 134 : 320), body[4] / (back ? 290 : zip ? 110 : 154));
    if (scale < 0.5 || armL[3] < 32)
      throw Error('Kontrollera hoodiens mått. Ytan är för liten för förslaget.');
    const pos = (x: number, y: number) => ({ x: face.x + x * scale, y: body[2] + y * scale });
    function emblem(
      kind: Recipe['kind'],
      x: number,
      y: number,
      w: number,
      recipe: Partial<Recipe>,
      pair = false,
      rotation = 0
    ) {
      layers.push(
        motif(
          { kind, width: w * scale, detail: 3, budget: 1200, ...recipe },
          { ...pos(x, y), side, pair, rotation, color, accent }
        )
      );
    }
    function jewel(kind: Gem, x: number, y: number, w: number, hue: string, pair = false, rotation = 0) {
      layers.push(gem(kind, w * scale, { ...pos(x, y), color: hue, side, pair, rotation }));
    }
    function line(
      name: string,
      fn: (t: number) => [number, number],
      hue: string,
      style: Brush,
      pair = false
    ) {
      layers.push(
        stroke(
          name,
          curve(40, (t) => pos(...fn(t))),
          style,
          { color: hue, accent, side, pair }
        )
      );
    }
    switch (index) {
      case 0:
        emblem(
          'butterfly',
          back ? 0 : -98,
          0,
          back ? 218 : 112,
          { style: 'y2k', wing: 'sharp', fill: 'fade' },
          !back,
          back ? 0 : -13
        );
        jewel('spark', -151, back ? -78 : -80, 41, highlight, true, 15);
        jewel('spark', back ? -128 : -51, back ? 89 : 77, 25, accent, true);
        if (back) {
          line('Vingspets', (t) => [-115 - 48 * Math.sin(t * 2.1), 65 - 105 * t], accent, 'double', true);
          jewel('diamond', 0, 113, 28, highlight);
        }
        break;
      case 1:
        if (back) {
          emblem('flame', 0, 13, 179, { style: 'tribal', fill: 'fade', seed: 8 });
          jewel('bolt', -139, -42, 53, highlight, true, -6);
        } else {
          emblem('flame', -105, -14, 94, { style: 'tribal', fill: 'solid', seed: 8 }, zip, 12);
          if (!zip) jewel('bolt', 100, -25, 64, highlight, false, 8);
        }
        for (let i = 0; i < 3; i++) {
          line(
            'Fartstreck ' + (i + 1),
            (t) =>
              back
                ? [-170 + i * 18 + 24 * t, 123 - t * (110 - i * 15)]
                : [-168 + (132 - i * 19) * t, 93 - i * 14 - t * 12],
            i === 1 ? accent : color,
            'double',
            true
          );
        }
        break;
      case 2:
        emblem('orbit', back ? 0 : -86, back ? 5 : -8, back ? 214 : 128, {
          style: 'gothic',
          fill: 'fade',
          seed: 9,
        });
        jewel('moon', back ? -135 : 90, back ? -91 : 0, back ? 52 : 68, highlight, false, -20);
        jewel('spark', back ? 136 : 146, back ? 35 : -49, 42, accent);
        jewel('star', back ? 99 : 66, back ? 94 : 65, 26, color);
        line(
          'Kometbana',
          (t) =>
            back
              ? [-157 + 188 * t, 22 + 104 * Math.sin(t * 1.66)]
              : [-165 + 124 * t, 16 + 75 * Math.sin(t * 1.7)],
          accent,
          'mixed'
        );
        break;
      case 3:
        emblem(
          'bow',
          back ? 0 : -93,
          back ? -37 : -27,
          back ? 179 : 108,
          { style: 'coquette', seed: 3 },
          !back
        );
        jewel('heart', back ? 0 : -93, back ? 92 : 71, back ? 57 : 39, highlight, !back);
        for (let i = 0; i < 2; i++) {
          line(
            'Pärlrad ' + (i + 1),
            (t) =>
              back
                ? [-161 + 119 * t, -40 + 113 * Math.sin(t * 1.6) + 24 * i]
                : [-169 + 52 * t, -13 + 75 * Math.sin(t * 1.6) + 19 * i],
            i ? color : accent,
            'smooth',
            true
          );
        }
        break;
      case 4:
        if (back) {
          emblem('flower', -87, 48, 142, { style: 'coquette', seed: 4, fill: 'fade' });
          emblem('flower', 41, -32, 104, { style: 'gothic', seed: 6 });
          jewel('flower', 139, -104, 56, highlight);
          line('Stjälk', (t) => [-46 + 208 * t, 132 - 184 * t * t], accent, 'double');
        } else {
          emblem('flower', -103, -12, 114, { style: 'coquette', fill: 'fade' }, zip);
          if (!zip) {
            jewel('flower', 56, 6, 74, highlight);
            jewel('flower', 135, -61, 41, color);
          }
          line('Stjälk', (t) => [-164 + 118 * t, 62 + 21 * Math.sin(t * Math.PI)], accent, 'double', zip);
        }
        jewel('diamond', back ? -82 : -50, -84, 23, accent, !back);
        break;
    }
    const pair = { side, pair: true };
    // Each sleeve follows its diagonal from the upper arm to the cuff.
    const width = Math.min(armL[3], (cuffL[2] - armL[2]) * 0.32);
    const arm = (t: number, offset = 0) => ({
      x: armL[1] + t * (cuffL[1] - armL[1]) + offset * width,
      y: armL[2] + t * (cuffL[2] - armL[2]),
    });
    function charm(kind: Gem, t: number, offset: number, fraction: number, hue: string, rotation = 0) {
      layers.push(gem(kind, width * fraction, { ...pair, ...arm(t, offset), color: hue, rotation }));
    }
    if (index === 0 || index === 4) {
      const wings = index === 0,
        bends = wings ? 3 : 2;
      const vine = curve(64, (t) => arm(t * 0.88, 0.26 * Math.sin(t * bends * Math.PI)));
      layers.push(
        stroke(wings ? 'Stjärnsvans' : 'Blomranka', vine, wings ? 'mixed' : 'double', {
          ...pair,
          color,
          accent,
        })
      );
      for (let i = 0; i < bends; i++)
        charm(
          wings ? 'spark' : 'flower',
          ((i + 0.5) * 0.88) / bends,
          i % 2 ? 0.22 : -0.22,
          wings ? 0.42 - i * 0.06 : 0.52,
          i % 2 ? accent : highlight
        );
      charm(wings ? 'diamond' : 'flower', 1, 0, 0.39, color);
    } else if (index === 1) {
      for (let i = 0; i < 3; i++) {
        const stripe = [arm(-0.12 + i * 0.09, (i - 1) * 0.24), arm(0.76 - i * 0.09, (i - 1) * 0.24)];
        layers.push(
          stroke('Ärmrand ' + (i + 1), stripe, i === 1 ? 'double' : 'line', {
            ...pair,
            color: [color, accent, highlight][i],
          })
        );
      }
      charm('bolt', 0.92, 0, 0.57, color, -6);
    } else if (index === 2) {
      charm('moon', 0.03, 0, 0.87, highlight, -15);
      charm('star', 0.34, 0.23, 0.52, accent);
      charm('spark', 0.58, -0.18, 0.41, color);
      charm('star', 0.76, 0.08, 0.34, accent);
    } else {
      charm('heart', 0.02, 0, 0.81, color, -10);
      charm('heart', 0.3, 0, 0.53, highlight, -10);
      for (const s of [0.69, 0.79]) {
        const strand = curve(24, (t) => arm(s + 0.039 * Math.sin(t * Math.PI), 0.88 * (t - 0.5)));
        layers.push(stroke('Pärlarmband', strand, 'smooth', { ...pair, color: accent }));
      }
    }
  }
  return layers;
}
