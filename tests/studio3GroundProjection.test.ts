import { describe, expect, it, vi } from 'vitest';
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
  ...await original<typeof T>(),
  WebGLRenderer: class {
    domElement = new EventTarget();
    debug = {};
    setSize(width: number, height: number) { Object.assign(this.domElement, { width, height }); }
    render = gpu.capture;
    getContext() { return { isContextLost: () => false }; }
    dispose = gpu.dispose;
    forceContextLoss = gpu.release;
  },
}));

function sample(model: string, side: Garment['side']): Materials {
  const garment = { side, model, tone: '#234166', size: 'M' };
  const [, x, y] = Object.values(ground(garment).zones)[0];
  const dot = { x, y, d: 3.2, color: '#aa00ee' };
  return {
    box: frame(garment), outside: 0, region: null, fallback: false,
    cloth: {} as HTMLCanvasElement, foil: {} as HTMLCanvasElement,
    print: { garment, dots: [dot, { ...dot, x: x + 6 }], vinyl: [{ color: '#ffffff', path: 'M1 1h2v3Z' }] },
    flat: { draw: vi.fn(), missing: 1, misses: [1], dispose: vi.fn() },
  };
}

describe('Studio 3 one-sided 3D projection', () => {
  it('projects the worn side once for crystals and vinyl, retaining original dots and mount omissions', () => {
    const target = {
      width: 780, height: 520,
      getContext: () => ({ drawImage: vi.fn(), fillRect: vi.fn(), createRadialGradient: () => ({ addColorStop: vi.fn() }) }),
    } as unknown as HTMLCanvasElement;
    for (const model of ['jeans', 'hoodie', 'tote']) for (const side of ['front', 'back'] as const) {
      const sampleData = sample(model, side);
      const before = JSON.stringify(sampleData.print);
      const render = spatialView(sampleData, vi.fn());
      try {
        expect(render.missing).toBe(1);
        render.draw(target, { ...initialView, yaw: 0, pitch: 0 });
        const [scene, camera] = gpu.capture.mock.calls.at(-1)!;
        const sign = side === 'front' ? 1 : -1;
        expect(Math.sign(camera.position.z)).toBe(sign);
        const panel = scene.children.find((m): m is T.Mesh => m instanceof T.Mesh)!;
        const pos = panel.geometry.getAttribute('position');
        const uv = panel.geometry.getAttribute('uv');
        const box = sampleData.box;
        for (const i of [0, Math.floor(pos.count / 2), pos.count - 1]) {
          const q = onImage(box, { x: sign * pos.getX(i), y: -pos.getY(i) });
          expect(uv.getX(i)).toBeCloseTo(q.x / box.w, 5);
          expect(uv.getY(i)).toBeCloseTo(1 - q.y / box.h, 5);
        }
        const group = scene.children.find((m): m is T.Group => m instanceof T.Group)!;
        const gem = group.children.find((m): m is T.InstancedMesh => m instanceof T.InstancedMesh)!;
        expect(gem.count).toBe(1);
        const matrix = new T.Matrix4();
        gem.getMatrixAt(0, matrix);
        const { x, y, d } = sampleData.print.dots[0];
        expect(Math.abs(matrix.elements[12] - x * sign)).toBeLessThan(d / 2);
        expect(Math.abs(matrix.elements[13] + y)).toBeLessThan(d / 2);
        expect(JSON.stringify(sampleData.print)).toBe(before);
      } finally { render.dispose(); }
    }
    expect(gpu.dispose).toHaveBeenCalledTimes(6);
    expect(gpu.release).toHaveBeenCalledTimes(6);
  });
});
