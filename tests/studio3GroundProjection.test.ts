import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitFor, fromModel, mapPrint } from '../app/studio3/preview/fit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { spatialView } from '../app/studio3/preview/space';
import { type Materials } from '../app/studio3/preview/materials';
import { frame, initialView, onImage } from '../app/studio3/preview/framing';
import { type Garment, ground } from '../app/studio3/preview/ground';

const gpu = vi.hoisted(() => ({
  capture: vi.fn<(scene: T.Scene, camera: T.OrthographicCamera) => void>(),
  dispose: vi.fn(),
  release: vi.fn(),
}));

vi.mock('three', async (original) => ({
  ...(await original<typeof T>()),
  WebGLRenderer: class {
    domElement = new EventTarget();
    debug = {};
    setSize(width: number, height: number) {
      Object.assign(this.domElement, { width, height });
    }
    render = gpu.capture;
    getContext() {
      return { isContextLost: () => false };
    }
    dispose = gpu.dispose;
    forceContextLoss = gpu.release;
  },
}));

function sample(model: string, side: Garment['side']): Materials {
  const garment = { side, model, tone: '#234166', size: 'M' };
  const [, x, y] = Object.values(ground(garment).zones)[0];
  const dot = { x, y, d: 3.2, color: '#aa00ee' };
  return {
    box: frame(garment),
    outside: 0,
    region: null,
    fallback: false,
    cloth: {} as HTMLCanvasElement,
    foil: {} as HTMLCanvasElement,
    print: { garment, dots: [dot, { ...dot, x: x + 6 }], vinyl: [{ color: '#ffffff', path: 'M1 1h2v3Z' }] },
    flat: { draw: vi.fn(), missing: 1, misses: [1], missingRegion: {}, dispose: vi.fn() },
  };
}

function makeTarget() {
  return {
    width: 780,
    height: 520,
    getContext: () => ({
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
    }),
  } as unknown as HTMLCanvasElement;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('Studio 3 two-sided 3D projection', () => {
  it('projects the worn side once for crystals and vinyl, retaining original dots and mount omissions', async () => {
    const parse = GLTFLoader.prototype.parseAsync;
    vi.spyOn(GLTFLoader.prototype, 'parseAsync').mockImplementation(function (this: GLTFLoader, ...args) {
      this.register(() => ({ name: 'LocalImage', loadTexture: async () => new T.Texture() }));
      return parse.call(this, ...args);
    });
    vi.stubGlobal('fetch', async (url: string) => ({
      ok: true,
      arrayBuffer: async () => Uint8Array.from(readFileSync('public' + url)).buffer,
    }));
    const target = makeTarget();
    for (const model of ['jeans', 'hoodie', 'tee', 'tote'])
      for (const side of ['front', 'back'] as const) {
        const sampleData = sample(model, side);
        const before = JSON.stringify(sampleData.print);
        const opposite = sample(model, side === 'front' ? 'back' : 'front');
        const otherBefore = JSON.stringify(opposite.print);
        const render = await spatialView(sampleData, opposite, vi.fn(), new AbortController().signal);
        try {
          expect(render.missing).toBe(2);
          expect(render.missingBySide).toEqual({ front: 1, back: 1 });
          for (const print of [sampleData.print, opposite.print]) {
            const missed = print.dots[1];
            const region = render.missingRegion?.[print.garment.side];
            expect(region?.x).toBeCloseTo(missed.x);
            expect(region?.y).toBeCloseTo(missed.y);
            expect(region?.w).toBeCloseTo(missed.d);
          }
          render.draw(target, { ...initialView, yaw: 0, pitch: 0 });
          const [scene, camera] = gpu.capture.mock.calls.at(-1)!;
          const sign = side === 'front' ? 1 : -1;
          expect(Math.sign(camera.position.z)).toBe(sign);
          const group = scene.children.find((o): o is T.Group => o instanceof T.Group)!;
          const decals = group.children.filter((o): o is T.Group => o instanceof T.Group);
          expect(decals).toHaveLength(2);
          const panel = decals[0].children[0] as T.Mesh;
          const fit = fitFor(sampleData.print.garment);
          const pos = panel.geometry.getAttribute('position');
          const uv = panel.geometry.getAttribute('uv');
          const box = sampleData.box;
          for (const i of [0, Math.floor(pos.count / 2), pos.count - 1]) {
            const q = onImage(box, fromModel({ x: pos.getX(i), y: pos.getY(i), sleeve: false }, fit));
            expect(uv.getX(i)).toBeCloseTo(q.x / box.w, 5);
            expect(uv.getY(i)).toBeCloseTo(1 - q.y / box.h, 5);
          }
          const gem = group.children.find((m): m is T.InstancedMesh => m instanceof T.InstancedMesh)!;
          expect(gem.count).toBe(2);
          const matrix = new T.Matrix4();
          gem.getMatrixAt(0, matrix);
          const { d } = sampleData.print.dots[0];
          const { x, y } = mapPrint(sampleData.print.dots[0], fit);
          expect(Math.abs(matrix.elements[12] - x)).toBeLessThan(d / 2);
          expect(Math.abs(matrix.elements[13] - y)).toBeLessThan(d / 2);
          const first = matrix.elements[14];
          gem.getMatrixAt(1, matrix);
          expect((first - matrix.elements[14]) * sign).toBeGreaterThan(0);
          render.step?.(0.04, 0.8, 0.5);
          render.draw(target, { ...initialView, yaw: 180, pitch: 0 });
          expect(Math.sign(camera.position.z)).toBe(-sign);
          render.reset?.();
          expect(JSON.stringify(sampleData.print)).toBe(before);
          expect(JSON.stringify(opposite.print)).toBe(otherBefore);
        } finally {
          render.dispose();
        }
      }
    expect(gpu.dispose).toHaveBeenCalledTimes(8);
    expect(gpu.release).toHaveBeenCalledTimes(8);
  }, 30000);
  it('keeps custom photo relief, crystals and vinyl together on only the facing side throughout a turn', async () => {
    const front = sample('jeans', 'front');
    const back = sample('jeans', 'back');
    back.print.garment.photo = 'data:image/png;base64,AAAA';
    const target = makeTarget();
    const render = await spatialView(front, back, vi.fn(), new AbortController().signal);
    try {
      for (const [yaw, side] of [
        [0, 1],
        [180, -1],
        [-130, -1],
        [325, 1],
      ]) {
        render.draw(target, { ...initialView, yaw });
        const [scene] = gpu.capture.mock.calls.at(-1)!;
        const group = scene.children.find((o): o is T.Group => o instanceof T.Group)!;
        const visible = group.children.filter((o) => o.visible);
        expect(visible).toHaveLength(1);
        expect(visible[0].userData.face).toBe(side);
        expect(visible[0].children.some((o) => o instanceof T.InstancedMesh && o.count === 1)).toBe(true);
        expect(visible[0].children.some((o) => o instanceof T.Group && o.children.length > 0)).toBe(true);
      }
    } finally {
      render.dispose();
    }
  });
});
