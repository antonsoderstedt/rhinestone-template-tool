import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { drapePoints, type TriangleSurface } from '../studio2/fabricSurface';
import { sleeveOffset } from '../studio2/fabricZones';

type Kind = 'tee' | 'hoodie';

// Match the mesh pose in fabric3D.clothMesh, including the sleeve seams.
// Only the in-memory material descriptors are replaced so the test needs
// neither a browser nor an image decoder for the hoodie's textures.
async function garment(kind: Kind) {
  const file = readFileSync('public/models/' + kind + '-real.glb');
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));
  gltf.materials = gltf.materials.map(() => ({}));
  file.fill(32, 20, 20 + jsonLength);
  file.write(JSON.stringify(gltf), 20, jsonLength);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '');
  const pose = new T.Matrix4().makeRotationY(((kind === 'tee' ? 28 : 19) * Math.PI) / 180);
  if (kind === 'tee') pose.premultiply(new T.Matrix4().makeRotationZ(-0.046));
  scene.applyMatrix4(pose);
  scene.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(scene, true);
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const all: TriangleSurface[] = [],
    sleeves: TriangleSurface[] = [];
  // Work in a reference frame of 1000 x 1000 mm for all sizes. XY scaling
  // commutes with orthographic projection and leaves depth ordering intact.
  const transform = new T.Matrix4()
    .makeScale((kind === 'tee' ? 810 : 700) / size.x, 1000 / size.y, 1000 / size.y)
    .multiply(new T.Matrix4().makeTranslation(-center.x, -bounds.max.y, -center.z));
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(transform, mesh.matrixWorld));
    const surface = { positions: geo.attributes.position.array, indices: geo.index?.array };
    all.push(surface);
    if (['Object_18', 'Object_20', 'Male_Hoodie_body_shape_03_001'].includes(mesh.name)) sleeves.push(surface);
  });
  return { all, sleeves };
}

describe('sleeve placement in the 3D preview', () => {
  it('leaves other zones and jeans untouched', () => {
    for (const zone of [undefined, 'mid', 'arm', 'armLeft', 'neck', 'topR']) {
      expect(sleeveOffset('tee', zone, 870, 742)).toEqual({ x: 0, y: 0 });
    }
    expect(sleeveOffset('jeans', 'armR', 1110, 1050)).toEqual({ x: 0, y: 0 });
  });

  it.each(['tee', 'hoodie'] as const)('projects both %s sleeves onto the GLB in XS through XXL', async (kind) => {
    const { all, sleeves } = await garment(kind);
    // Flat photo dimensions and placement fractions from wear.js.
    const hood = kind === 'hoodie';
    const models = hood
      ? [
          [1060, 780],
          [1210, 830],
        ]
      : [
          [870, 742],
          [1060, 800],
          [750, 600],
        ];
    const [x, y, w, h] = hood ? [0.318, 0.415, 0.072, 0.172] : [0.347, 0.374, 0.097, 0.106];
    const grid: { x: number; y: number }[] = [];
    for (const [mw, mh] of models) {
      const crop = mw === 750;
      for (const scale of [0.87, 0.935, 1, 1.07, 1.15, 1.23]) {
        const width = mw * scale,
          fullHeight = mh * (1 + (scale - 1) * 0.52);
        const height = fullHeight * (crop ? 0.74 : 1);
        for (const sign of [-1, 1]) {
          const zone = sign < 0 ? 'armL' : 'armR';
          const move = (u: number, v: number) => {
            const flat = { x: sign * x * width + u, y: y * fullHeight + v };
            const delta = sleeveOffset(kind, zone, width, height, crop, flat);
            return { x: flat.x + delta.x, y: flat.y + delta.y };
          };
          const a = move(0, 0), b = move(12, 16);
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(20, 7);
          // Both the full zone and the audit's 21 × 21 grid with a 2 mm inset.
          for (const inset of [0, 2])
            for (let i = -10; i <= 10; i++)
              for (let j = -10; j <= 10; j++) {
                const point = move(i * (w * width - 2 * inset) / 20, j * (h * fullHeight - 2 * inset) / 20);
                grid.push({ x: (1000 * point.x) / width, y: (-1000 * point.y) / height });
              }
        }
      }
    }
    for (const side of [1, -1] as const) {
      const points = grid.map(({ x, y }) => ({ x: side * x, y }));
      const hits = drapePoints(points, all, side);
      // Check the actual frontmost triangle. Merely having a sleeve
      // somewhere behind a visible body triangle is insufficient.
      expect(hits.filter((hit) => hit && side * hit.nz > 0 && sleeves.includes(all[hit.surface])))
        .toHaveLength(grid.length);
    }
  });
});
