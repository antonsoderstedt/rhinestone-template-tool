import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeJeans3D } from '../studio2/jeans3D';
import { drapePoints } from '../studio2/fabricSurface';

const fits = [
  { width: 1110, height: 1050, color: '#365776', flare: false },
  { width: 1130, height: 1100, color: '#29272a', flare: true },
];
type Mesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
function surface(mesh: Mesh) {
  const { attributes, index } = mesh.geometry;
  return { positions: attributes.position.array, indices: index!.array };
}

// Weld duplicate UV vertices and count triangle uses per physical edge.
// Only the waistband and both cuffs may have open edges.
function topology(mesh: Mesh, height: number) {
  const { positions: p, indices } = surface(mesh);
  const count = p.length / 3;
  const weld = new Map<string, number>();
  const ids = Array.from({ length: count }, (_, i) => {
    const key = [0, 1, 2].map((j) => Math.round(p[3 * i + j] * 1000)).join('/');
    if (!weld.has(key)) weld.set(key, i);
    return weld.get(key)!;
  });
  const edges = new Map<number, number>();
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = ids[indices[i + j]],
        b = ids[indices[i + ((j + 1) % 3)]];
      const key = Math.min(a, b) * count + Math.max(a, b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  const openings = new Set<string>();
  for (const [key, uses] of edges) {
    if (uses === 2) continue;
    if (uses !== 1) throw Error('Non-manifold denim seam');
    const j = (key % count) * 3;
    const y = -p[j + 1] / height;
    openings.add(y < 0.02 ? 'waist' : y < 0.98 ? 'tear' : p[j] < 0 ? 'left' : 'right');
  }
  return { euler: weld.size - edges.size + indices.length / 3, openings };
}

describe.each(fits)('procedural jeans, flare = $flare', (fit) => {
  const { width, height, flare } = fit;
  const model = makeJeans3D(fit);
  const body = model.getObjectByName('Denim') as Mesh;
  const pocket = model.getObjectByName('Fickor') as Mesh;

  it('joins the hips and fork to two open legs in world millimetres', () => {
    expect(topology(body, height)).toEqual({ euler: -1, openings: new Set(['waist', 'left', 'right']) });
    const bounds = new THREE.Box3().setFromObject(model);
    expect(bounds.max.y).toBeCloseTo(0, 3);
    expect(bounds.min.y).toBeCloseTo(-height, 3);
    expect((bounds.max.x - bounds.min.x) / width).toBeCloseTo(0.42, 1);
    expect(Math.abs(bounds.max.x + bounds.min.x)).toBeLessThan(2);
    const [seat, crotch, gap] = drapePoints(
      [0.13, 0.2, 0.64].map((v) => ({ x: 0, y: -height * v })),
      [surface(body)],
      1
    );
    expect(seat?.z).toBeGreaterThan(70);
    expect(crotch).toBeDefined();
    expect(gap).toBeUndefined();
    const legWidth = (v: number) => {
      const { positions } = surface(body);
      const x: number[] = [];
      for (let j = 0; j < positions.length; j += 3) {
        if (positions[j] > 0 && Math.abs(positions[j + 1] + height * v) < 1) x.push(positions[j]);
      }
      return Math.max(...x) - Math.min(...x);
    };
    const ratio = legWidth(1) / legWidth(0.6);
    if (flare) expect(ratio).toBeGreaterThan(1.55);
    else expect(ratio).toBeGreaterThan(0.95);
    expect(ratio).toBeLessThan(flare ? 1.9 : 1.16);
  });

  it('projects both sides of the wear.js zones and lands back designs on raised pocket fabric', () => {
    const zone = (x: number, y: number, w: number, h: number) =>
      [-1, 1].flatMap((sign) =>
        [-0.5, 0, 0.5].flatMap((i) =>
          [-0.5, 0, 0.5].map((j) => ({ x: sign * (x + i * w) * width, y: -(y + j * h) * height }))
        )
      );
    const rear = flare ? zone(0.09, 0.133, 0.073, 0.066) : zone(0.095, 0.174, 0.092, 0.079);
    const points = [
      ...rear,
      ...zone(0.105, flare ? 0.107 : 0.135, 0.075, 0.028),
      ...zone(0.106, 0.355, flare ? 0.089 : 0.125, 0.2),
      ...zone(0.11, 0.69, flare ? 0.09 : 0.125, 0.33),
      ...zone(0.115, 0.913, flare ? 0.15 : 0.145, 0.089),
      ...zone(0.11, 0.6, flare ? 0.072 : 0.11, 0.645),
      ...zone(0.074, 0.039, 0.061, 0.016),
      ...zone(0.107, 0.495, flare ? 0.058 : 0.087, 0.917),
    ];
    const front = drapePoints(points, [surface(body)], 1);
    const back = drapePoints(points, [surface(body)], -1);
    expect(points.every((_, i) => (front[i]?.z ?? 0) > 0 && (back[i]?.z ?? 0) < 0)).toBe(true);
    const raised = drapePoints(rear, [surface(pocket)], -1);
    expect(rear.every((_, i) => (raised[i]?.z ?? 0) < back[i]!.z - 1)).toBe(true);
    expect(pocket.userData.ignoreStones).toBe(false);
  });

  it('batches finite indexed surfaces, local twill and projection-exempt trims', () => {
    expect(model.children.length).toBeLessThanOrEqual(10);
    let triangles = 0;
    for (const mesh of model.children as Mesh[]) {
      mesh.updateMatrix();
      expect(mesh.matrix.equals(new THREE.Matrix4())).toBe(true);
      const g = mesh.geometry;
      triangles += g.index!.count / 3;
      for (const attr of ['position', 'normal', 'uv']) {
        expect(g.attributes[attr].array.every(Number.isFinite)).toBe(true);
      }
      expect(g.index!.array.every((i) => i < g.attributes.position.count)).toBe(true);
      if (mesh.material.metalness > 0 || mesh.name === 'Stickningar')
        expect(mesh.userData.ignoreStones).toBe(true);
    }
    expect(triangles).toBeLessThan(65000);
    expect(body.material.map).toBeInstanceOf(THREE.DataTexture);
    expect(body.material.bumpMap).toBe(body.material.map);
    expect(body.material.color.getHexString()).toBe(fit.color.slice(1));
  });
});
