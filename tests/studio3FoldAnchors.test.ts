import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { drapeFor } from '../app/studio3/preview/drape';
import { clothField, clothMesh, mountStones, release } from '../studio2/fabric3D';
import { drapePoints } from '../studio2/fabricSurface';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// CPU equivalent of linear filtering on the solver's half float texture.
function sample(data: Uint16Array, p: T.Vector3) {
  const x = (0.5 + p.x / 1060) * 64 - 0.5, y = (-p.y / 780) * 67 - 0.5;
  const col = Math.floor(x), row = Math.floor(y);
  const z = (i: number, j: number) =>
    T.DataUtils.fromHalfFloat(data[(Math.max(0, Math.min(66, j)) * 64 + Math.max(0, Math.min(63, i))) * 4 + 2]);
  const line = (j: number) => T.MathUtils.lerp(z(col, j), z(col + 1, j), x - col);
  return T.MathUtils.lerp(line(row), line(row + 1), y - row);
}

it('keeps the SS6 stone on its hoodie triangle when the fabric folds past its old centre', async () => {
  const parse = GLTFLoader.prototype.parseAsync;
  vi.spyOn(GLTFLoader.prototype, 'parseAsync').mockImplementation(function (this: GLTFLoader, ...args) {
    this.register(() => ({ name: 'LocalImage', loadTexture: async () => new T.Texture() }));
    return parse.call(this, ...args);
  });
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true, arrayBuffer: async () => Uint8Array.from(readFileSync('public' + url)).buffer,
  }));
  const body: T.Group = await clothMesh({
    kind: 'hoodie', width: 1060, height: 780, color: '#111122', base: '', flare: false, pattern: undefined,
  }, new AbortController().signal);
  const fold = drapeFor({ model: 'hoodie', size: 'M', side: 'front', tone: '#111122' })!;
  const field = clothField(1060, 780, 'hoodie', fold);
  try {
    const mark = { x: 125, y: 367, d: 2, color: '#ffffff', outside: true, holeD: 2.5 };
    const projection = mountStones(body, [{ side: 1, stones: [mark] }]);
    expect(projection.missed).toBe(0);
    const instances = body.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh);
    expect(instances).toHaveLength(3);
    const gem = instances.find(o => (o.material as T.Material).userData.crystal)!;
    const mat = gem.material as T.Material;
    field.bind(mat);
    const shader = {
      vertexShader: '#include <project_vertex>', fragmentShader: '', uniforms: {},
    } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
    const data = shader.uniforms.woven.value.image.data as Uint16Array;
    const matrix = new T.Matrix4();
    gem.getMatrixAt(0, matrix);
    const old = new T.Vector3().setFromMatrixPosition(matrix);
    const attributes = ['clothA', 'clothB', 'clothC'].map(name => gem.geometry.getAttribute(name));
    const point = new T.Vector3(mark.x, -mark.y, projection.pivot);
    for (const amount of [0, 0.35, 0.6, 1]) {
      field.setDrape(amount);
      // Compare against an independent ray cast into the displaced mesh.
      const surfaces = body.children.filter(o => !(o instanceof T.InstancedMesh)).map(o => {
        const geo = (o as T.Mesh).geometry;
        const pos = geo.getAttribute('position').clone();
        const p = new T.Vector3();
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i);
          pos.setZ(i, p.z + sample(data, p));
        }
        return { positions: pos.array, indices: geo.index?.array };
      });
      const [hit] = drapePoints([point], surfaces, 1);
      const offset = attributes.every(Boolean)
        ? attributes.reduce((sum, a) => sum + a.getW(0) * sample(data, new T.Vector3().fromBufferAttribute(a, 0)), 0)
        : sample(data, old);
      expect(point.z + offset).toBeCloseTo(hit!.z, 3);
    }
    for (const mesh of instances) {
      for (const attr of ['clothA', 'clothB', 'clothC']) {
        expect(mesh.geometry.getAttribute(attr).array).toEqual(gem.geometry.getAttribute(attr).array);
        expect(shader.vertexShader).toContain(attr);
      }
    }
  } finally {
    release(body);
    field.dispose();
  }
});
