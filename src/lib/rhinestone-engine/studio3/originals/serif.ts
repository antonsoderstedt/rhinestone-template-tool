import type { Point } from '../spacing';

// Draw in stone intervals above a common baseline. Each run owns its endpoints.
// At joins (e.g. the point of a V) use the stones from the first stroke.
function pen(pitch: number) {
  if (!Number.isFinite(pitch) || pitch <= 0) throw new RangeError('Kontrollera stenavståndet.');
  const dots: Point[] = [];
  function stone(x: number, y: number) {
    const p = { x: x * pitch, y: -y * pitch };
    if (dots.every(q => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= pitch * pitch * (1 - 1e-12)))
      dots.push(p);
  }
  function line(x: number, y: number, ...rest: number[]) {
    stone(x, y);
    for (let k = 0; k < rest.length; k += 2) {
      const u = rest[k], v = rest[k + 1];
      const n = Math.max(1, Math.floor(Math.hypot(u - x, v - y) + 1e-9));
      for (let i = 1; i <= n; i++) stone(x + (u - x) * i / n, y + (v - y) * i / n);
      x = u;
      y = v;
    }
  }

  // A tight turn can have enough arc length for a stone but too little space
  // across the chord. Choose the count for the whole turn before placing it.
  function turn(at: (t: number) => Point) {
    const steps = 48;
    const samples = [at(0)];
    const length = [0];
    for (let i = 1; i <= steps; i++) {
      const p = at(i / steps), q = samples[i - 1];
      samples.push(p);
      length.push(length[i - 1] + Math.hypot(p.x - q.x, p.y - q.y));
    }
    const total = length[steps];
    for (let n = Math.max(1, Math.floor(total)); n > 0; n--) {
      const run = [samples[0]];
      let j = 1;
      for (let i = 1; i <= n; i++) {
        const distance = total * i / n;
        while (j < steps && length[j] < distance) j++;
        const t = (distance - length[j - 1]) / (length[j] - length[j - 1]);
        const p = i === n ? samples[steps] : at((j - 1 + t) / steps);
        const q = run[i - 1];
        if (n > 1 && Math.hypot(q.x - p.x, q.y - p.y) < 1 - 1e-10) break;
        run.push(p);
      }
      if (run.length !== n + 1) continue;
      for (const p of run) stone(p.x, p.y);
      return;
    }
  }
  function arc(l: number, b: number, r: number, t: number, from: number, to: number) {
    // Always put a stone at each vertical extremum (baseline / letter height).
    const stop = Math.floor((from + 90) / 180) * 180 + 90;
    if (stop < to) {
      arc(l, b, r, t, from, stop);
      arc(l, b, r, t, stop, to);
      return;
    }
    turn(f => {
      const angle = (from + f * (to - from)) * Math.PI / 180;
      return {
        x: (r + l + (r - l) * Math.cos(angle)) / 2,
        y: (t + b + (t - b) * Math.sin(angle)) / 2,
      };
    });
  }
  function oval(l: number, b: number, r: number, t: number) {
    arc(l, b, r, t, 90, 270);
    arc(l, b, r, t, -90, 90);
  }
  function curve(x: number, y: number, a: number, b: number, c: number, d: number, u: number, v: number) {
    turn(t => {
      const s = 1 - t;
      return {
        x: s ** 3 * x + 3 * t * s * (s * a + t * c) + t ** 3 * u,
        y: s ** 3 * y + 3 * t * s * (s * b + t * d) + t ** 3 * v,
      };
    });
  }
  return { dots, stone, line, arc, oval, curve };
}

// Silke. Close-set downstrokes, fine returning strokes, pointed feet.
// The smaller holes allow an extra row in the ascenders and lowercase bodies.
export function serif(character: string, pitch: number, ss = 'SS10'): Point[] {
  const { dots, stone, line, arc, oval, curve } = pen(pitch);
  const fine = ss === 'SS6' || ss === 'SS8';
  const h = fine ? 12 : 11;
  const x = fine ? 8 : 7;
  const w = ss === 'SS6' ? 9 : 8;
  const a = fine ? 6.5 : 6;
  const m = 6;
  function shaft(l: number, bottom: number, top: number) {
    line(l, bottom, l, top);
    line(l + 1, bottom, l + 1, top);
  }
  function foot(l: number, y: number, heavy = true) {
    stone(l - 1.08, y);
    stone(l + (heavy ? 2 : 1.08), y);
  }
  function post(l: number, bottom: number, top: number) {
    shaft(l, bottom, top);
    foot(l, bottom);
    foot(l, top);
  }
  function bowl(l: number, bottom: number, r: number, top: number) {
    oval(l, bottom, r, top);
    shade(l, bottom, r, top, true);
    shade(l, bottom, r, top, false);
  }
  function shade(l: number, bottom: number, r: number, top: number, left: boolean) {
    const angle = left ? 180 : 0;
    arc(l + 1.12, bottom + 0.8, r - 1.12, top - 0.8, angle - 47, angle + 47);
  }
  function loop(r: number, bottom: number, top: number) {
    const centre = Math.round(r * 0.54);
    line(1, top, centre, top);
    line(1, bottom, centre, bottom);
    arc(2 * centre - r, bottom, r, top, -90, 90);
    shade(2 * centre - r, bottom, r, top, false);
  }
  function spine(width: number, height: number) {
    const mid = height / 2;
    arc(0.45, mid, width - 0.2, height, 0, 90);
    curve(width / 2, height, -0.1, height, -1, mid + 1, width / 2, mid);
    curve(width / 2, mid, width + 1, mid - 1, width + 0.1, 0, width / 2, 0);
    arc(0, 0, width, mid, 180, 270);
    curve(0.55, mid + 1, width * 0.22, mid - 0.4, width * 0.68, mid - 1, width - 1, mid - 2.2);
    line(width - 0.2, height, width - 0.2, height - 2);
    line(0, 0, 0, 2);
  }
  function shoulder(left: number, right: number) {
    const mid = (left + 1 + right + 1) / 2;
    curve(left + 1, x - 2, left + 1.75, x - 1, mid - 1, x, mid, x);
    curve(mid, x, mid + 1, x, right + 1, x - 0.8, right + 1, x - 2);
    shaft(right, 0, x - 2);
    foot(right, 0);
  }
  function diagonal(l: number, top: number, r: number, bottom: number) {
    line(l, top, r, bottom);
    const offset = Math.hypot(1, (r - l) / (top - bottom));
    line(l + offset, top, r + offset, bottom);
  }
  function vee(l: number, r: number, height: number) {
    const centre = (l + r) / 2;
    diagonal(l, height, centre - 0.42, 0);
    line(centre + 0.42, 0, r, height);
    foot(l, height);
    foot(r, height, false);
  }
  function openRound(r: number, height: number) {
    arc(0, 0, r, height, 90, 270);
    arc(0, 0, r, height, 28, 90);
    arc(0, 0, r, height, -90, -32);
    shade(0, 0, r, height, true);
    line(r - 0.5, height, r - 0.5, height - 2);
  }
  switch (character) {
    case 'A': {
      const peak = w / 2;
      line(0, 0, peak, h);
      diagonal(peak, h, w - 0.45, 0);
      line(peak * 4 / h, 4, w - peak * 4 / h, 4);
      foot(0, 0, false);
      foot(w - 0.45, 0);
      break;
    }
    case 'B':
      post(0, 0, h);
      loop(w - 1, m, h);
      loop(w, 0, m);
      break;
    case 'C': case 'G':
      openRound(w + 1, h);
      if (character === 'G') {
        shaft(w - 0.45, 2, 5);
        line(w - 2.55, 5, w + 1.65, 5);
      }
      break;
    case 'D':
      post(0, 0, h);
      loop(w + 0.5, 0, h);
      break;
    case 'E': case 'F':
      post(0, 0, h);
      line(1, h, w - 1, h, w - 1, h - 2);
      line(1, m, w - 2, m);
      line(w - 2, m - 1, w - 2, m + 1);
      if (character === 'E') line(1, 0, w - 0.5, 0, w, 2);
      break;
    case 'H':
      post(0, 0, h);
      post(w - 1, 0, h);
      line(1, m, w - 1, m);
      break;
    case 'I': post(0, 0, h); break;
    case 'J':
      shaft(a - 1, 3, h);
      foot(a - 1, h);
      arc(0, 0, a, 6, 180, 360);
      line(0, 3, 1.1, 3.5);
      break;
    case 'K': case 'k': {
      const t = character === 'k' ? x : h, r = character === 'k' ? a : w;
      post(0, 0, h);
      line(1, t * 0.4, r, t);
      foot(r, t, false);
      diagonal(3.1, t * 0.6, r - 0.6, 0);
      foot(r - 0.6, 0);
      break;
    }
    case 'L':
      post(0, 0, h);
      line(1, 0, w - 1, 0, w - 0.4, 2.15);
      break;
    case 'M':
      line(0, 0, 0, h);
      foot(0, 0, false);
      stone(-1.25, h);
      diagonal(0, h, w * 0.63, 0);
      line(w * 0.63 + 0.6, 0, w + 3, h);
      post(w + 3, 0, h);
      break;
    case 'N':
      line(0, 0, 0, h);
      foot(0, 0, false);
      stone(-1.25, h);
      diagonal(0, h, w - 1, 0);
      line(w, 0, w, h);
      foot(w, h, false);
      break;
    case 'O': case 'Q':
      bowl(0, 0, w + 1, h);
      if (character === 'Q') curve(w / 2, 2, w - 0.5, 2, w, -2.5, w + 2, -1.4);
      break;
    case 'P': case 'R':
      post(0, 0, h);
      loop(w - 0.5, 5, h);
      if (character === 'R') {
        curve(3, 5, w - 0.35, 5, w - 2.9, -0.65, w + 0.7, 0);
        curve(4, 5, w + 0.6, 5, w - 1.4, 0.4, w + 1.55, 0.85);
      }
      break;
    case 'S': spine(w - 0.5, h); break;
    case 'T':
      shaft(0, 0, h);
      foot(0, 0);
      line(-4, h - 2, -4, h, 5, h, 5, h - 2);
      break;
    case 'U':
      shaft(0, 4, h);
      foot(0, h);
      arc(0, 0, w, 8, 180, 360);
      line(w, 4, w, h);
      foot(w, h, false);
      break;
    case 'V': vee(0, w + 1, h); break;
    case 'W': vee(0, w, h); vee(w - 2.2, 2 * w - 2.25, h); break;
    case 'X': case 'x': {
      const t = character === 'x' ? x : h, r = character === 'x' ? a : w;
      diagonal(0, t, r - 1, 0);
      line(0, 0, r, t);
      foot(0, t);
      foot(0, 0, false);
      foot(r, t, false);
      foot(r - 1, 0);
      break;
    }
    case 'Y':
      diagonal(0, h, w / 2, 5);
      line(w + 1, h, w / 2 + 1, 5);
      shaft(w / 2, 0, 5);
      foot(0, h);
      foot(w + 1, h, false);
      foot(w / 2, 0);
      break;
    case 'Z': case 'z': {
      const t = character === 'z' ? x : h, r = character === 'z' ? a : w;
      line(0, t - 2, 0, t, r, t, 0, 0, r, 0, r, 2);
      line(r - 1.3, t, -0.15, 1.5);
      break;
    }
    case 'a':
      arc(0, 0, a - 1, x * 0.59, 90, 325);
      line(a * 0.4, x * 0.59, a - 0.7, x * 0.59);
      shade(0, 0, a - 1, x * 0.59, true);
      arc(0.35, x - 4, a, x, 0, 180);
      shaft(a - 1, 1, x - 2);
      line(a - 1, 0, a + 1.15, 0);
      break;
    case 'b': case 'd': case 'p': case 'q': {
      const left = character === 'b' || character === 'p';
      const tall = character === 'b' || character === 'd';
      const l = left ? 0 : a;
      shaft(l, tall ? 0 : -3, tall ? h : x);
      stone(l - 1.2, tall ? h : x);
      if (!tall) foot(l, -3);
      else if (!left) stone(l + 2.15, 0);
      oval(0.35, 0, a + 0.65, x);
      shade(0.35, 0, a + 0.65, x, !left);
      break;
    }
    case 'c': openRound(a, x); break;
    case 'e':
      arc(0, 0, a, x, 0, 270);
      arc(0, 0, a, x, -90, -29);
      shade(0, 0, a, x, true);
      line(1, x / 2, a, x / 2);
      break;
    case 'f':
      shaft(0, 0, h - 2);
      foot(0, 0);
      arc(0, h - 4, 4, h, 0, 180);
      line(-1.25, x, 3.25, x);
      break;
    case 'g':
      bowl(0, 2, a, x);
      line(a - 1, x - 1, a + 1.2, x);
      curve(1.5, 2.4, -1, 0, 0.4, 0, a - 2, 0);
      arc(-0.4, -3.6, a + 0.5, 0, 125, 450);
      break;
    case 'h': case 'm': case 'n': {
      const t = character === 'h' ? h : x;
      const r = character === 'm' ? a - 1 : a;
      shaft(0, 0, t);
      foot(0, 0);
      stone(-1.2, t);
      shoulder(0, r);
      if (character === 'm') shoulder(r, 2 * r);
      break;
    }
    case 'i': case 'j': case 'l': {
      const t = character === 'l' ? h : x;
      shaft(0, character === 'j' ? -1 : 0, t);
      stone(-1.2, t);
      if (character === 'j') arc(-3, -3, 1, 1, 180, 360);
      else foot(0, 0);
      if (character !== 'l') {
        stone(0, h - 1);
        stone(1, h - 1);
      }
      break;
    }
    case 'o': bowl(0, 0, a + 0.5, x); break;
    case 'r':
      shaft(0, 0, x);
      foot(0, 0);
      stone(-1.2, x);
      arc(1, x - 4, 5.2, x, 0, 180);
      stone(4, x - 2);
      break;
    case 's': spine(a - 0.5, x); break;
    case 't':
      shaft(0, 2, x + 2);
      arc(0, 0, 4, 4, 180, 360);
      line(-1.2, x, 3.2, x);
      break;
    case 'u':
      shaft(0, 2, x);
      stone(-1.2, x);
      arc(0, 0, a, 4, 180, 360);
      shaft(a, 0, x);
      stone(a - 1.2, x);
      stone(a + 2.25, 0);
      break;
    case 'v': vee(0, a + 1, x); break;
    case 'w': vee(0, a, x); vee(a - 1.4, 2 * a - 1, x); break;
    case 'y':
      diagonal(0, x, a / 2, 0);
      line(a + 1, x, a / 2 + 1, 0);
      foot(0, x);
      foot(a + 1, x, false);
      curve(a / 2 + 1, 0, a / 2, -2.5, 1.5, -4.5, 0, -2.5);
      break;
    case '0': bowl(0, 0, w - 1, h); break;
    case '1':
      post(0, 0, h);
      line(0, h, -2.75, h - 1.5);
      line(-2.2, 0, 3.2, 0);
      break;
    case '2':
      arc(0, h - 6, w - 1, h, 0, 180);
      curve(w - 1, h - 3, w - 1, h - 6, 1.5, 3, 0, 0);
      curve(w - 2.1, h - 1, w - 1, h - 5, 0.5, 4, 0, 0);
      line(0, 0, w - 1, 0, w - 0.5, 2);
      line(1, 1, w - 1, 1);
      break;
    case '3':
      arc(0, m, w - 1, h, -90, 158);
      arc(-0.8, 0, w - 0.3, m, -145, 90);
      shade(0, m, w - 1, h, false);
      shade(-0.8, 0, w - 0.3, m, false);
      line(2.35, m, 4, m);
      break;
    case '4':
      line(a, h, 0, 3, a + 3, 3);
      shaft(a, 0, h);
      foot(a, 0);
      break;
    case '5':
      line(w - 1, h, 1, h, 0.4, m);
      line(1, h - 1, w - 1, h - 1);
      arc(-0.4, 0, w - 1, m + 0.7, -148, 133);
      shade(-0.4, 0, w - 1, m + 0.7, false);
      break;
    case '6': case '9': {
      const six = character === '6';
      bowl(0, six ? 0 : h - 6, w - 1, six ? 6 : h);
      if (six) {
        arc(0, 8 - h, w, h, 58, 180);
        line(0, 3, 0, 5);
      } else {
        arc(-1, 0, w - 1, h + 3, -122, 0);
        line(w - 1, h - 5, w - 1, h - 3);
      }
      break;
    }
    case '7':
      line(0, h - 2, 0, h, w, h, 2, 0);
      line(1, h - 1, w - 2, h - 1, 0.8, 0);
      break;
    case '8':
      bowl(0, 0, w - 1, m);
      bowl(0.5, m, w - 1.5, h);
      break;
  }
  return dots;
}

// Eko. Two outlines, two pitches apart on straight strokes. Inner turns have
// their own counts. Openings and the forks of diagonals are drawn separately.
export function double(character: string, pitch: number, ss = 'SS10'): Point[] {
  const { dots, stone, line, arc, oval, curve } = pen(pitch);
  const fine = ss === 'SS6' || ss === 'SS8';
  const h = fine ? 15 : 14;
  const x = ss === 'SS6' ? 11 : 10;
  const w = fine ? 11 : 10;
  const a = ss === 'SS6' ? 9 : 8;
  const m = 7;

  function ring(l: number, b: number, r: number, t: number) {
    oval(l, b, r, t);
    oval(l + 2, b + 2, r - 2, t - 2);
  }
  function counter(r: number, b: number, t: number) {
    const centre = r * 0.54;
    line(centre, b, 2, b, 2, t, centre, t);
    arc(2 * centre - r, b, r, t, -90, 90);
  }
  function open(r: number, t: number, angle = 27) {
    arc(0, 0, r, t, angle, 360 - angle);
    arc(2, 2, r - 2, t - 2, angle, 360 - angle);
    const rad = angle * Math.PI / 180;
    const end = r / 2 + (r / 2 - 1) * Math.cos(rad);
    stone(end, t / 2 + (t / 2 - 1) * Math.sin(rad));
    stone(end, t / 2 - (t / 2 - 1) * Math.sin(rad));
  }
  function snake(r: number, t: number) {
    const mid = t / 2;
    arc(0, mid - 1, r, t, 0, 270);
    arc(2, mid + 1, r - 2, t - 2, 0, 270);
    arc(0, 0, r, mid + 1, -180, 90);
    arc(2, 2, r - 2, mid - 1, -180, 90);
    stone(r - 1, (t + mid - 1) / 2);
    stone(1, (mid + 1) / 2);
  }
  function vee(l: number, r: number, t: number) {
    const centre = (l + r) / 2;
    line(l, t, centre - 1, 0, centre + 1, 0, r, t);
    line(l, t, l + 2.1, t, centre, 3.1, r - 2.1, t, r, t);
  }
  function cross(r: number, t: number) {
    const centre = r / 2;
    line(0, t, centre - 1.25, t / 2, 0, 0, 2.4, 0);
    line(r, t, centre + 1.25, t / 2, r, 0, r - 2.4, 0);
    line(0, t, 2.4, t, centre, t / 2 + 1.85, r - 2.4, t, r, t);
    line(2.4, 0, centre, t / 2 - 1.85, r - 2.4, 0);
  }
  function zigzag(r: number, t: number) {
    line(0, t, r, t, r, t - 2, 2.8, 2, r, 2, r, 0, 0, 0, 0, 2, r - 2.8, t - 2, 0, t - 2, 0, t);
  }
  function shoulder(l: number, r: number) {
    const bottom = x - 4;
    arc(l, x - 8, r, x, 0, 126);
    arc(l + 2, x - 6, r - 2, x - 2, 0, 180);
    line(r, bottom, r, 0, r - 2, 0, r - 2, bottom);
  }
  function fork(r: number, t: number) {
    line(0, h, 2, h, 2, t * 0.48, r - 2.75, t, r, t);
    line(r, t, r * 0.55, t * 0.56, r, 0, r - 2.6, 0, r * 0.4, t * 0.42, 2, t * 0.28);
    line(2, t * 0.28, 2, 0, 0, 0, 0, h);
  }
  switch (character) {
    case 'A': {
      const c = (w + 2) / 2;
      line(0, 0, c - 1, h, c + 1, h, 2 * c, 0);
      line(0, 0, 2.25, 0, 3.65, 4, 2 * c - 3.65, 4, 2 * c - 2.25, 0, 2 * c, 0);
      line(c - 1.8, 6, c, h - 3.4, c + 1.8, 6, c - 1.8, 6);
      break;
    }
    case 'B':
      line(w / 2, h, 0, h, 0, 0, w / 2, 0);
      arc(0.5, m, w - 0.5, h, -52, 90);
      arc(-0.5, 0, w + 0.5, m + 1, -90, 54);
      counter(w - 2.5, m + 1.5, h - 2);
      counter(w - 1.6, 2, m - 0.5);
      break;
    case 'C': open(w + 1, h); break;
    case 'D':
      line(w * 0.4, h, 0, h, 0, 0, w * 0.4, 0);
      arc(-0.2 * w, 0, w, h, -90, 90);
      counter(w - 2, 2, h - 2);
      break;
    case 'E': case 'F':
      line(0, 0, 0, h, w - 1, h, w - 1, h - 2, 2, h - 2, 2, m + 1);
      line(2, m + 1, w - 2, m + 1, w - 2, m - 1, 2, m - 1);
      if (character === 'E') line(2, m - 1, 2, 2, w - 1, 2, w - 1, 0, 0, 0);
      else line(2, m - 1, 2, 0, 0, 0);
      break;
    case 'G':
      arc(0, 0, w + 1, h, 24, 270);
      arc(2, 2, w - 1, h - 2, 24, 270);
      arc(0, 0, w + 1, h, -90, 0);
      arc(2, 2, w - 1, h - 2, -90, -23);
      line(w + 1, m, w / 2 + 0.5, m, w / 2 + 0.5, m - 2, w - 1, m - 2);
      stone(w - 0.35, h * 0.67);
      break;
    case 'H':
      line(0, 0, 0, h, 2, h, 2, m + 1, w - 2, m + 1, w - 2, h, w, h, w, 0);
      line(0, 0, 2, 0, 2, m - 1, w - 2, m - 1, w - 2, 0, w, 0);
      break;
    case 'I':
      line(0, 2, 0, h - 2, -2, h - 2, -2, h, 4, h, 4, h - 2, 2, h - 2);
      line(2, h - 2, 2, 2, 4, 2, 4, 0, -2, 0, -2, 2, 0, 2);
      break;
    case 'J':
      line(a, 4, a, h, 2, h, 2, h - 2, a - 2, h - 2, a - 2, 4);
      arc(0, 0, a, 8, 180, 360);
      arc(2, 2, a - 2, 6, 180, 360);
      stone(1, 4);
      break;
    case 'K': fork(w, h); break;
    case 'L':
      line(0, 0, 0, h, 2, h, 2, 2, w - 1, 2, w - 1, 0, 0, 0);
      break;
    case 'M': {
      const r = w + 3;
      line(0, h, 0, 0, 2, 0, 2, h - 4.5, r / 2 - 1, 3, r / 2 + 1, 3, r - 2, h - 4.5);
      line(r - 2, h - 4.5, r - 2, 0, r, 0, r, h, r - 2.2, h, r / 2, 6, 2.2, h, 0, h);
      break;
    }
    case 'N':
      line(0, 0, 0, h, 2, h, w - 2, 4.5, w - 2, h, w, h, w, 0, w - 2, 0, 2, h - 4.5, 2, 0, 0, 0);
      break;
    case 'O': case 'Q':
      ring(0, 0, w + 1, h);
      if (character === 'Q') line(w - 4.5, 3.5, w, -1.5, w + 1.5, -0.2, w - 3, 4.8, w - 4.5, 3.5);
      break;
    case 'P': case 'R':
      line(2, 5, 2, 0, 0, 0, 0, h, w / 2, h);
      arc(0, 5, w, h, character === 'P' ? -90 : -65, 90);
      counter(w - 2, 7, h - 2);
      if (character === 'P') line(2, 5, w / 2, 5);
      else line(2, 5, 4, 5, w - 2, 0, w + 0.6, 0, w * 0.67, 5.5);
      break;
    case 'S': snake(w, h); break;
    case 'T':
      line(0, 0, 0, h - 2, -4, h - 2, -4, h, 6, h, 6, h - 2, 2, h - 2, 2, 0, 0, 0);
      break;
    case 'U':
      line(0, 5, 0, h, 2, h, 2, 5);
      line(w, 5, w, h, w - 2, h, w - 2, 5);
      arc(0, 0, w, 10, 180, 360);
      arc(2, 2, w - 2, 8, 180, 360);
      break;
    case 'V': vee(0, w + 1, h); break;
    case 'W': case 'w': {
      const t = character === 'w' ? x : h;
      const r = character === 'w' ? 13 : 16;
      const c = r / 2;
      line(0, t, c / 2 - 1, 0, c / 2 + 1, 0, c, t - 4, c * 1.5 - 1, 0, c * 1.5 + 1, 0, r, t);
      line(0, t, 2, t, c / 2 + 0.1, 4, c - 1, t, c + 1, t, c * 1.5 - 0.1, 4, r - 2, t, r, t);
      break;
    }
    case 'X': cross(w + 1, h); break;
    case 'Y':
      line(0, h, 4.5, 6, 4.5, 0, 6.5, 0, 6.5, 6, 11, h);
      line(0, h, 2.5, h, 5.5, 8, 8.5, h, 11, h);
      break;
    case 'Z': zigzag(w, h); break;
    case 'a': case 'b': case 'd': case 'p': case 'q': case 'g': {
      const left = 'bp'.includes(character);
      const tall = 'bd'.includes(character);
      const bottom = 'pq'.includes(character) ? -4 : 0;
      const r = a + 1;
      const edge = left ? 0 : r, inside = left ? 2 : r - 2;
      const top = tall ? h : x;
      line(inside, x - 1, inside, top, edge, top, edge, bottom);
      if (character !== 'g') line(edge, bottom, inside, bottom, inside, 1);
      else {
        arc(0, -4, r, 4, 206, 360);
        arc(2, -2, r - 2, 2, 206, 360);
        line(inside, 0, inside, 1);
      }
      if (left) arc(0.5, 0, r + 0.2, x, -138, 138);
      else arc(-0.2, 0, r - 0.5, x, 42, 318);
      oval(2, 2, r - 2, x - 2);
      break;
    }
    case 'c': open(a + 0.5, x, 32); break;
    case 'e':
      arc(0, 0, a + 1, x, -9, 313);
      arc(2, 2, a - 1, x - 2, 199, 313);
      line(2.2, 4.2, a + 1, 4.2);
      arc(2.2, 4, a - 1.2, x - 2, 0, 180);
      line(2.2, 6, a - 1.2, 6);
      break;
    case 'f':
      line(0, 0, 2, 0, 2, x - 3, 5, x - 3, 5, x - 1, 2, x - 1, 2, h - 4);
      line(0, 0, 0, x - 3, -2, x - 3, -2, x - 1, 0, x - 1, 0, h - 4);
      arc(0, h - 8, 8, h, 90, 180);
      arc(2, h - 6, 6, h - 2, 90, 180);
      line(4, h, 5, h, 5, h - 2, 4, h - 2);
      break;
    case 'h': case 'n': case 'm': {
      const t = character === 'h' ? h : x;
      const right = character === 'm' ? 7 : a;
      line(2, x - 4, 2, 0, 0, 0, 0, t, 2, t, 2, x - 1);
      shoulder(0, right);
      if (character === 'm') shoulder(right - 2, 2 * right - 2);
      break;
    }
    case 'i': case 'j': {
      if (character === 'i') line(0, 0, 2, 0, 2, x, 0, x, 0, 0);
      else {
        line(0, 0, 0, x, 2, x, 2, 0);
        arc(-6, -4, 2, 4, 241, 360);
        arc(-4, -2, 0, 2, 241, 360);
      }
      line(0, x + 2, 0, x + 3, 2, x + 3, 2, x + 2, 0, x + 2);
      break;
    }
    case 'k': fork(a + 0.5, x); break;
    case 'l': line(0, 0, 2, 0, 2, h, 0, h, 0, 0); break;
    case 'o': ring(0, 0, a + 1, x); break;
    case 'r':
      line(0, 0, 0, x, 2, x, 2, x - 1.5);
      line(0, 0, 2, 0, 2, x - 5);
      curve(2, x - 1.5, 2.8, x - 0.8, 3.4, x, 5, x);
      arc(2, x - 8, 8, x - 2, 90, 180);
      line(5, x, 6, x, 6, x - 2, 5, x - 2);
      break;
    case 's': snake(a, x); break;
    case 't':
      line(0, 4, 0, x - 2, -2, x - 2, -2, x, 0, x, 0, h - 1, 2, h - 1);
      line(2, h - 1, 2, x, 5, x, 5, x - 2, 2, x - 2, 2, 4);
      arc(0, 0, 8, 8, 180, 270);
      arc(2, 2, 6, 6, 180, 270);
      line(4, 0, 5, 0, 5, 2, 4, 2);
      break;
    case 'u':
      line(0, 4, 0, x, 2, x, 2, 4);
      line(a - 2, 4, a - 2, x, a, x, a, 0, a - 2, 0, a - 2, 1);
      arc(0, 0, a, 8, 180, 312);
      arc(2, 2, a - 2, 6, 180, 360);
      break;
    case 'v': vee(0, a + 1, x); break;
    case 'x': cross(a + 1, x); break;
    case 'y':
      line(0, x, a / 2, 0, 2.3, -4, 4.6, -4, a + 1, x, a - 1.25, x);
      line(0, x, 2.25, x, a / 2 + 0.85, 3.3, a - 1.25, x);
      break;
    case 'z': zigzag(a, x); break;
    case '0':
      ring(0, 0, w - 1, h);
      line(2.6, h * 0.35, w - 3.6, h * 0.65);
      break;
    case '1':
      line(0, 0, 0, 2, 2.5, 2, 2.5, h - 2.5, 0, h - 4, 0, h - 1.6, 2.5, h);
      line(2.5, h, 4.5, h, 4.5, 2, 7, 2, 7, 0, 0, 0);
      break;
    case '2':
      arc(0, h - 8, w - 1, h, 0, 180);
      arc(2, h - 6, w - 3, h - 2, 0, 180);
      stone(1, h - 4);
      curve(w - 1, h - 4, w - 1, h - 7, w / 2, 4, 3.25, 2);
      curve(w - 3, h - 4, w - 3, h - 6.4, 0, 4.8, 0, 2);
      line(0, 2, 0, 0, w - 1, 0, w - 1, 2, 3.25, 2);
      break;
    case '3':
      arc(0, m - 1, w - 1, h, -45, 169);
      arc(0, 0, w - 1, m + 1, -169, 45);
      arc(2, m + 1, w - 3, h - 2, -90, 169);
      arc(2, 2, w - 3, m - 1, -169, 90);
      stone(1.06, h - 3.4);
      stone(1.06, 3.4);
      line((w - 1) / 2, m + 1, 3, m + 1, 3, m - 1, (w - 1) / 2, m - 1);
      break;
    case '4':
      line(0, 4, 0, 6, w - 4, h, w - 2, h, w - 2, 6, w, 6, w, 4);
      line(0, 4, w - 4, 4, w - 4, 0, w - 2, 0, w - 2, 4, w, 4);
      line(2.6, 6, w - 4, h - 3.7, w - 4, 6, 2.6, 6);
      break;
    case '5':
      line(w - 1, h - 2, w - 1, h, 1, h, 0.3, m - 1, 2.3, m - 1);
      line(w - 1, h - 2, 3, h - 2, 2.6, m + 2);
      arc(0, 0, w - 1, 9, -166, 118);
      arc(2, 2, w - 3, 7, -166, 139);
      break;
    case '6': case '9': {
      arc(0, 0, w - 1, 8, -180, 119);
      arc(0, 8 - h, w - 1, h, 61, 180);
      arc(2, 10 - h, w - 3, h - 2, 61, 150);
      oval(2, 2, w - 3, 6);
      const angle = 61 * Math.PI / 180;
      stone((w - 1) / 2 + (w - 3) / 2 * Math.cos(angle), 4 + (h - 5) * Math.sin(angle));
      if (character === '9') return dots.map(p => ({ x: (w - 1) * pitch - p.x, y: -h * pitch - p.y }));
      break;
    }
    case '7':
      line(0, h, w, h, w, h - 2, 4, 0, 1.5, 0, w - 2.5, h - 2, 0, h - 2, 0, h);
      break;
    case '8':
      arc(0.5, m - 1, w - 1.5, h, -44, 224);
      arc(0, 0, w - 1, m + 1, 138, 402);
      oval(2.5, m + 1, w - 3.5, h - 2);
      oval(2, 2, w - 3, m - 1);
      break;
  }
  return dots;
}
