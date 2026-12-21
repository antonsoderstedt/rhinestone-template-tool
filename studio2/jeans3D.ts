import * as THREE from 'three';

type Fit = { width: number; height: number; flare: boolean; color: string };
type Vertex = { p: THREE.Vector3; n: THREE.Vector3; u: number; v: number; light: number };
type Path = (t: number) => Vertex;
type Panel = (u: number, v: number) => Vertex;
const { cos, sin, PI } = Math;
const { lerp, smoothstep } = THREE.MathUtils;
const bell = (x: number) => Math.exp(-x * x);

// Cubic interpolation through measurements at 10% intervals down the garment.
function fitAt(values: number[], v: number) {
  const i = Math.min(9, Math.floor(v * 10)),
    t = v * 10 - i;
  const a = values[i],
    b = values[i + 1];
  const m = (b - values[Math.max(0, i - 1)]) / 2;
  const n = (values[Math.min(10, i + 2)] - a) / 2;
  return lerp(a, b, t * t * (3 - 2 * t)) + t * (1 - t) * (m * (1 - t) - n * t);
}

function texture(width: number, height: number, paint: (x: number, y: number) => number[]) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels.set(paint(x, y), (x + y * width) * 4);
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function denimMaterial(color: THREE.Color) {
  // 3:1 warp-faced twill. Each new row offsets the exposed weft by one yarn.
  // 64 x 64 yarns per 43 mm repeat. The height field also drives the bump map.
  let state = 3911;
  const noise = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const streaks = Array.from({ length: 64 }, () => noise() * 0.14);
  const map = texture(256, 256, (x, y) => {
    const warp = Math.floor(x / 4),
      weft = Math.floor(y / 4);
    const diagonal = (warp - weft) & 3;
    const ridge = cos((((diagonal ? x : y) + 0.5) * PI) / 2);
    const thread = diagonal ? 0.72 + streaks[warp] : 0.95;
    const l = 255 * (thread - 0.13 * ridge + (noise() - 0.5) * 0.19);
    return [l, l, l, 255];
  });
  map.name = 'Denim · 3/1';
  return new THREE.MeshStandardMaterial({
    color,
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.17,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
}

// Batch all pieces sharing a finish instead of allocating a mesh per stitch.
class Panels {
  positions: number[] = [];
  uv: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  grid(cols: number, rows: number, sample: Panel, flip = false) {
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const { p, u, v, light } = sample(col / cols, row / rows);
        const d = this.positions.length / 3;
        this.positions.push(p.x, p.y, p.z);
        this.uv.push(u, v);
        this.colors.push(light, light, light);
        if (!row || !col) continue;
        const a = d - cols - 2,
          b = a + 1,
          c = d - 1;
        if (flip) this.indices.push(a, c, b, b, c, d);
        else this.indices.push(a, b, c, b, d, c);
      }
    }
  }

  // A ribbon with constant physical width and stitch pitch even around curves.
  trim(path: Path, count: number, width: number, lift: number, shift = 0) {
    const points = Array.from({ length: count + 1 }, (_, i) => path(i / count));
    let length = 0;
    this.grid(1, count, (u, v) => {
      const i = Math.round(v * count);
      const { p, n } = points[i];
      const prev = points[Math.max(0, i - 1)].p,
        next = points[Math.min(count, i + 1)].p;
      if (!u) length += p.distanceTo(prev);
      const across = next.clone().sub(prev).cross(n).normalize();
      const pos = p
        .clone()
        .addScaledVector(across, shift + (u - 0.5) * width)
        .addScaledVector(n, lift);
      return { p: pos, n, u, v: length / 3.8, light: 1 };
    });
  }

  attach(group: THREE.Group, name: string, material: THREE.MeshStandardMaterial, ignoreStones = false) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.userData.ignoreStones = ignoreStones;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function raised(vertex: Vertex, distance: number, brightness = 1) {
  vertex.p.addScaledVector(vertex.n, distance);
  vertex.light *= brightness;
  return vertex;
}

/** Four panels share a centre seam above the fork, two inside seams below it.
 * The waist and both cuffs stay open. All positions are in world mm, including
 * the trims, so cloth displacement and stone projection use the same surface.
 */
export function makeJeans3D({ width, height, flare, color }: Fit): THREE.Group {
  const group = new THREE.Group();
  group.name = flare ? 'Jeans · utsvängda' : 'Jeans · raka';
  const cloth = new Panels(),
    pockets = new Panels(),
    bands = new Panels();
  const crease = new Panels(),
    thread = new Panels(),
    metal = new Panels();
  const dye = new THREE.Color(color);
  const denim = denimMaterial(dye);
  const half = width * 0.21,
    scale = width / 1110;
  const fork = flare ? 0.225 : 0.25; // both are exact rows of the 160-row panels
  const outer = flare
    ? [0.81, 0.954, 1, 0.959, 0.874, 0.807, 0.792, 0.823, 0.881, 0.952, 1.019]
    : [0.783, 0.923, 0.997, 0.983, 0.957, 0.934, 0.921, 0.923, 0.935, 0.95, 0.956];
  const inner = flare
    ? [0, 0, 0, 0.069, 0.153, 0.227, 0.246, 0.214, 0.17, 0.108, 0.062]
    : [0, 0, 0, 0.047, 0.087, 0.116, 0.143, 0.152, 0.146, 0.132, 0.117];
  const depth = flare
    ? [0.46, 0.556, 0.537, 0.418, 0.36, 0.303, 0.277, 0.29, 0.32, 0.353, 0.38]
    : [0.45, 0.542, 0.574, 0.443, 0.386, 0.35, 0.32, 0.313, 0.311, 0.319, 0.328];
  const stance = [-7, -9, -10, -5, 6, 12, 14, 8, 0, -6, -8];

  // Both angular coordinates are monotone in X. At the crotch the inner
  // point of each half-ellipse joins the opposite face without a flat cap.
  function panel(side: number, face: number): Panel {
    return (u, v) => {
      const a = (u * PI) / 2,
        round = sin(a),
        cross = sin(2 * a);
      const split = smoothstep(v, fork - 0.121, fork);
      const blend = 1 - Math.sqrt(1 - split);
      const gap = smoothstep(v, fork, fork + 0.037) * fitAt(inner, v);
      const reach = fitAt(outer, v);
      const x = lerp(gap, reach, lerp(round, round * round, blend));
      const z = lerp(cos(a), cross, blend);
      const nx = lerp(round, -cos(2 * a), blend);
      const n = new THREE.Vector3(side * nx, 0, face * z).normalize();
      const hip = 1 - smoothstep(v, fork - 0.11, fork + 0.07);
      const waist = 0.009 * (face === 1 ? 1 : 0.35) * (1 - round * round) * (1 - smoothstep(v, 0, 0.13));
      const hem = 0.004 * cross * cross * smoothstep(v, 0.914, 1);
      const seat = 1 + hip * (face === 1 ? -0.105 : 0.092);
      const p = new THREE.Vector3(
        side * x * half,
        -(v + waist - hem) * height,
        fitAt(stance, v) * scale + face * z * half * fitAt(depth, v) * seat
      );

      // Short diagonal tension lines at the fly, compression at the knee,
      // then longer unequal folds gathering softly against each shoe.
      const phase = side * 0.57 + face * 0.37;
      const pinch = v - fork + 0.095 * u + 0.01 * sin(7 * u + phase);
      const knee = v - 0.573 + side * 0.044 * (u - 0.5) + 0.011 * sin(8 * u + phase);
      const cuff = v - 0.944 + side * 0.04 * (u - 0.5);
      const fall = 29 * u + phase + 1.55 * sin(v * 8 + u * 3);
      const fold =
        3.9 * bell(pinch / 0.046) * sin(143 * pinch) +
        (face === 1 ? 2.3 : 4.7) * bell(knee / 0.053) * sin(121 * knee) +
        5.2 * bell(cuff / 0.055) * sin(93 * cuff + sin(9 * u)) +
        (1.4 + (flare ? 6.8 : 3.7) * smoothstep(v, 0.58, 1)) * sin(fall) +
        1.4 * cos(15 * u - 11 * v) +
        0.36 * sin(v * 183 + phase);
      const relief = cross * smoothstep(v, 0.027, 0.125) * fold * scale;
      p.addScaledVector(n, relief);

      const fade =
        bell((u - 0.55) / 0.29) *
        (0.28 * bell((v - 0.365) / 0.163) + 0.15 * bell((v - 0.72) / 0.188)) *
        (face === 1 ? 1 : 0.65);
      const wear = 0.14 * bell((u - 0.97) / 0.025) + 0.21 * bell((v - 0.985) / 0.008);
      const shade = 0.29 * bell(u / 0.24) * smoothstep(v, 0.115, fork);
      const light = 1.12 + fade + wear - shade + 0.023 * relief + 0.034 * sin(fall * 2.2);
      return { p, n, u: (side * face * u * half * 1.37) / 43, v: (-v * height) / 43, light };
    };
  }

  // Domed tack button and burr rivets with a recessed centre and rolled lip.
  function stud({ p, n }: Vertex, radius: number) {
    const x = new THREE.Vector3(0, 1, 0).cross(n).normalize();
    const y = n.clone().cross(x);
    const profile = [
      [0.008, 0.29],
      [0.5, 0.27],
      [0.68, 0.2],
      [0.77, 0.3],
      [0.91, 0.31],
      [1, 0.21],
      [0.94, -0.09],
    ];
    metal.grid(
      radius > 5 ? 32 : 14,
      profile.length - 1,
      (u, v) => {
        const [r, h] = profile[Math.round(v * (profile.length - 1))];
        const pos = p
          .clone()
          .addScaledVector(n, radius * h)
          .addScaledVector(x, radius * r * cos(u * PI * 2))
          .addScaledVector(y, radius * r * sin(u * PI * 2));
        return { p: pos, n, u, v, light: 1 - 0.61 * bell((r - 0.68) / 0.08) };
      },
      true
    );
  }

  const seam = (path: Path, segments: number, shift = 0) => thread.trim(path, segments, 1.08, 0.85, shift);
  const edge = (path: Path, segments: number) => crease.trim(path, segments, 2.1, 0.48);
  const waistHeight = 0.043,
    cuffHeight = 0.018;
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      const surface = panel(side, face);
      const flip = side === face;
      cloth.grid(32, 160, surface, flip);
      // The waistband and hems wrap all the way around, including the roll
      // back to the inside. Raised edges catch highlights when seen in profile.
      for (const top of [true, false]) {
        const band: Panel = (u, v) => {
          const q = surface(u, top ? v * waistHeight : 1 - (1 - v) * cuffHeight);
          return raised(q, 1.9 + 0.52 * cos(PI * v * 2), 0.89 + 0.16 * cos(PI * 4 * v));
        };
        bands.grid(40, top ? 8 : 4, band, flip);
        for (const end of [0, 1]) {
          bands.grid(40, 1, (u, v) => raised(band(u, end), -v * 2.55, 0.66), end === 0 ? !flip : flip);
          if (top === (end === 1)) edge((t) => band(t, end), 40);
          seam((t) => band(t, lerp(0.5, end, top ? 0.81 : 0.63)), 40);
        }
      }
      seam((t) => surface(0.974, lerp(waistHeight, 1 - cuffHeight, t)), 128);
      seam((t) => surface(0.985, lerp(waistHeight, 1 - cuffHeight, t)), 128);
      edge((t) => surface(1, lerp(waistHeight, 1 - cuffHeight, t)), 128);
      seam((t) => surface(0.021, lerp(fork, 1 - cuffHeight, t)), 120);
      if (side === 1) {
        edge((t) => surface(0, lerp(waistHeight, fork, t)), 48);
        seam((t) => surface(0.012, lerp(waistHeight, fork - 0.015, t)), 48);
      }

      // Coordinates for worn graphics are in the frontal projection, not in
      // circumferential UVs. Invert the hip section to match the wear.js zones.
      function atX(x: number, v: number) {
        let a = 0,
          b = 1;
        for (let i = 0; i < 12; i++) {
          const m = (a + b) / 2;
          if (Math.abs(surface(m, v).p.x) < x * width) a = m;
          else b = m;
        }
        return surface((a + b) / 2, v);
      }
      if (face === -1) {
        const center = flare ? 0.09 : 0.095,
          top = flare ? 0.085 : 0.115;
        const pocket: Panel = (u, v) => {
          const lateral = u - 0.5;
          const x = center + lateral * (flare ? 0.101 : 0.122) * (1 - 0.077 * v) - 0.004 * v;
          const y = top - lateral * 0.013 + v * ((flare ? 0.115 : 0.136) - Math.abs(lateral) * 0.05);
          const q = atX(x, y);
          const lift = 2.6 + 2.4 * sin(PI * u) * (1 - v) + 1.15 * bell((v - 0.045) / 0.036);
          return raised(q, lift, 0.955 + 0.16 * bell((v - 0.075) / 0.045));
        };
        pockets.grid(22, 20, pocket, flip);
        for (const end of [0, 1]) {
          const across: Path = (t) => pocket(t, end);
          const down: Path = (t) => pocket(end, t);
          for (const path of [across, down]) {
            pockets.grid(24, 1, (u, v) => raised(path(u), -v * 6.3, 0.46));
            edge(path, 24);
          }
          for (const d of [0.023, 0.055]) {
            const inset = lerp(end, 1 - end, d);
            seam((t) => pocket(lerp(d, 1 - d, t), inset), 24);
            seam((t) => pocket(inset, lerp(d, 1 - d, t)), 24);
          }
        }
        const yoke: Path = (t) => surface(t, lerp(top - 0.009, waistHeight + 0.016, sin((t * PI) / 2)));
        edge(yoke, 38);
        seam(yoke, 38, 2.2);
        seam(yoke, 38, 5.2);
      } else {
        // Five-pocket cut: scoop leading to the outseam and the small watch pocket.
        const scoop: Path = (t) =>
          surface(
            lerp(0.286, 1, 1 - cos((t * PI) / 2)),
            waistHeight + (flare ? 0.058 : 0.084) * sin((t * PI) / 2)
          );
        edge(scoop, 40);
        seam(scoop, 40, -2.4 * side);
        seam(scoop, 40, -5.7 * side);
        stud(scoop(0.05), 3.4);
        stud(scoop(0.9), 3.5);
        if (side === -1) {
          const watch: Panel = (u, v) =>
            raised(surface(lerp(0.483, 0.771, u), 0.063 + v * (flare ? 0.031 : 0.049) + 0.006 * u), 1.8, 0.91);
          pockets.grid(12, 6, watch, flip);
          edge((t) => watch(t, 0), 16);
          seam((t) => watch(t, 0.095), 16);
          seam((t) => watch(t, 0.21), 16);
          for (const end of [0.035, 0.965]) seam((t) => watch(end, t), 10);
        } else {
          const fly: Path = (t) => surface(0.095 * (1 - t ** 9), lerp(waistHeight, fork - 0.051, t));
          edge(fly, 36);
          seam(fly, 36, 2.1);
          seam(fly, 36, 5.4);
          stud(raised(surface(0, waistHeight * 0.49), 2.7), 9.2);
        }
      }

      for (const center of face === 1 ? [0.209, 0.825] : [0.155, 0.718]) {
        const loop: Panel = (u, v) => {
          const q = surface(center + 0.046 * (u - 0.5) + side * 0.006 * v, 0.002 + 0.059 * v);
          return raised(q, 3.36 + 2.6 * sin(PI * v) - 1.65 * smoothstep(v, 0.82, 1), 1.03);
        };
        bands.grid(3, 10, loop, flip);
        for (const end of [0, 1]) {
          bands.grid(10, 1, (u, v) => raised(loop(end, u), -v * 4.5, 0.56));
          seam((t) => loop(0.12 + end * 0.76, t), 10);
          seam((t) => loop(t, 0.04 + end * 0.92), 4);
        }
      }
    }

  const neutral = Math.abs(dye.r - dye.b) < 0.015 && Math.abs(dye.g - dye.b) < 0.015;
  const topstitch = new THREE.MeshStandardMaterial({
    color: neutral ? dye.clone().lerp(new THREE.Color('#a59888'), 0.24) : '#c49057',
    roughness: 0.84,
    side: THREE.DoubleSide,
    alphaTest: 0.34,
    map: texture(8, 32, (x, y) => {
      const l = 242 - 10 * (x - 3.5) ** 2 - 0.28 * (y - 15.5) ** 2;
      return [l, l, l, y < 3 || y > 28 ? 0 : 255];
    }),
  });
  cloth.attach(group, 'Denim', denim);
  pockets.attach(group, 'Fickor', denim);
  bands.attach(group, 'Linning, hällor och benslut', denim);
  crease.attach(
    group,
    'Sömskuggor',
    new THREE.MeshStandardMaterial({
      color: dye.clone().multiplyScalar(0.44),
      roughness: 1,
      side: THREE.DoubleSide,
    }),
    true
  );
  thread.attach(group, 'Stickningar', topstitch, true);
  metal.attach(
    group,
    'Knapp och nitar',
    new THREE.MeshStandardMaterial({
      color: neutral ? '#bbb9b6' : '#c89b70',
      vertexColors: true,
      metalness: 0.76,
      roughness: 0.34,
      side: THREE.DoubleSide,
    }),
    true
  );
  return group;
}
