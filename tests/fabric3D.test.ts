import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fittingScene } from '../studio2/fabric3D';

// Keep the actual local meshes, instancing, projection and camera. Only
// stand in for the image decoder, GPU and animation clock.
const state = vi.hoisted(() => ({
  scene: undefined as T.Scene | undefined,
  camera: undefined as T.OrthographicCamera | undefined,
  dispose: vi.fn(),
  loss: vi.fn(),
}));
vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof T>();
  return {
    ...actual,
    WebGLRenderer: class {
      debug = {};
      constructor(private opts: { canvas: { width: number; height: number } }) {}
      setSize(width: number, height: number) { Object.assign(this.opts.canvas, { width, height }); }
      render(scene: T.Scene, camera: T.OrthographicCamera) {
        camera.updateMatrixWorld();
        state.scene = scene;
        state.camera = camera;
      }
      getContext() { return { isContextLost: () => false }; }
      setClearColor() {}
      dispose = state.dispose;
      forceContextLoss = state.loss;
    },
  };
});

const view = {
  w: 700, h: 500, zoom: 1, angle: -32, power: 0.78, yaw: 0, pitch: 0,
  centerX: 0, centerY: 371, panX: 0, panY: 0, play: false,
};
function setup() {
  const parse = GLTFLoader.prototype.parseAsync;
  const released = new Map<T.Texture, number>();
  vi.spyOn(GLTFLoader.prototype, 'parseAsync').mockImplementation(function (this: GLTFLoader, ...args) {
    this.register(() => ({
      name: 'LocalImage',
      loadTexture: async () => {
        const texture = new T.Texture();
        texture.addEventListener('dispose', () => released.set(texture, (released.get(texture) || 0) + 1));
        return texture;
      },
    }));
    return parse.call(this, ...args);
  });
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true, arrayBuffer: async () => Uint8Array.from(readFileSync('public' + url)).buffer,
  }));
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1234));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  return released;
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  state.scene = state.camera = undefined;
});

const canvas = () => ({ width: view.w, height: view.h, addEventListener: vi.fn() });
const tee = { kind: 'tee', width: 870, height: 742, color: '#596473', base: '' };
describe('wearable preview on the bundled meshes', () => {
  it.each([1, -1])('pans by the exact screen delta at every rotation, zoom and tilt on side %i', async (side) => {
    setup();
    const ctl = new AbortController();
    const scene = await fittingScene(canvas(), { ...tee, sections: [{ stones: [], side }], side }, ctl.signal, vi.fn());
    const project = () => new T.Vector3(11, -440, 57).project(state.camera!);
    for (const [yaw, pitch, zoom] of [[0, 0, 1], [90, 0, 1], [180, 0, 1], [117, -36, 4], [-110, 48, 9]]) {
      const pose = { ...view, yaw, pitch, zoom };
      scene.draw(pose);
      const old = project();
      scene.draw({ ...pose, panX: 100 / 700, panY: -41 / 500 });
      const delta = project().sub(old);
      expect(delta.x * 350).toBeCloseTo(100, 6);
      expect(-delta.y * 250).toBeCloseTo(-41, 6);
      // Higher-resolution PNG must frame exactly the same shot.
      const small = project();
      scene.draw({ ...pose, panX: 100 / 700, panY: -41 / 500, w: 2800, h: 2000 });
      expect(project().distanceTo(small)).toBeCloseTo(0, 6);
    }
    scene.draw({ ...view, play: true });
    ctl.abort();
    scene.dispose();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(1234);
    expect(state.dispose).toHaveBeenCalledTimes(1);
    expect(state.loss).toHaveBeenCalledTimes(1);
  });

  it('retains the shared normal map on all four hoodie panels until a single disposal on close', async () => {
    const released = setup();
    for (let i = 0; i < 2; i++) {
      const ctl = new AbortController();
      const scene = await fittingScene(canvas(), {
        ...tee, kind: 'hoodie', width: 1060, height: 780, sections: [{ stones: [], side: 1 }], side: 1,
      }, ctl.signal, vi.fn());
      scene.draw(view);
      const panels = state.scene!.children[0].children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[];
      expect(panels).toHaveLength(4);
      const maps = panels.map((m) => m.material.normalMap);
      expect(maps.every((m) => m?.isTexture)).toBe(true);
      expect(new Set(maps).size).toBe(1);
      scene.draw({ ...view, angle: 90, zoom: 4 });
      expect(released.has(maps[0]!)).toBe(false);
      ctl.abort();
      scene.dispose();
      expect(released.get(maps[0]!)).toBe(1);
    }
  });

  it('reports both sides of a wrong-panel placement, while the actual gemstone and guide keep separate sizes', async () => {
    setup();
    const ctl = new AbortController();
    const mark = { x: 0, y: 300, d: 2.8, holeD: 3.43, outside: true, color: '#ffaacc', zone: 'mid' };
    const source = { ...tee, side: 1, sections: [
      { side: 1, stones: [mark, { ...mark, zone: 'armL', x: -40 }] },
      { side: -1, stones: [{ ...mark, zone: 'armR', x: 40 }] },
    ] };
    const scene = await fittingScene(canvas(), source, ctl.signal, vi.fn());
    expect(scene.misses).toEqual([[1], [0]]);
    scene.draw(view);
    const group = state.scene!.children[0];
    const instances = group.children.filter((m) => m instanceof T.InstancedMesh) as T.InstancedMesh[];
    const gem = instances.find((m) => (m.material as T.Material).userData.crystal)!;
    const ring = instances.find((m) => m.geometry instanceof T.RingGeometry)!;
    const matrix = new T.Matrix4();
    expect(gem.count).toBe(1);
    gem.getMatrixAt(0, matrix);
    expect(new T.Vector3().setFromMatrixScale(matrix).x).toBeCloseTo(2.8, 5);
    ring.getMatrixAt(0, matrix);
    expect(new T.Vector3().setFromMatrixScale(matrix).x).toBeCloseTo(3.43, 5);
    scene.draw({ ...view, hideWarnings: true });
    expect(ring.visible).toBe(false);
    expect(gem.visible).toBe(true);
    ctl.abort();
  });
});
