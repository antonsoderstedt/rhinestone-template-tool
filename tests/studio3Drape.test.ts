import { describe, expect, it, vi } from 'vitest';
import { clothFinish } from '../app/studio3/preview/surfaceFinish';
import { drapeFor, weaveSamples } from '../app/studio3/preview/drape';
import { models, sizeFor } from '../studio2/wardrobe';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { clothField } from '../studio2/fabric3D';
import * as T from 'three';

describe('garment-local fold and textile fields', () => {
  it('discards a late swatch, keeps the chosen surface and releases each bitmap once', async () => {
    const body = new T.Group(),
      mat = new T.MeshStandardMaterial();
    const geo = new T.PlaneGeometry();
    body.add(new T.Mesh(geo, mat));
    const finish = clothFinish(body);
    const first = { close: vi.fn() },
      second = { close: vi.fn() };
    let resume!: (image: typeof first) => void;
    const older = new Promise<typeof first>((resolve) => {
      resume = resolve;
    });
    const decode = vi.fn().mockReturnValueOnce(older).mockResolvedValueOnce(second);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, blob: async () => new Blob() }))
    );
    vi.stubGlobal('createImageBitmap', decode);
    try {
      finish.bind();
      const shader = { vertexShader: '', fragmentShader: '', uniforms: {} } as Parameters<
        typeof mat.onBeforeCompile
      >[0];
      mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
      const signal = new AbortController().signal;
      finish.set('denim');
      const late = finish.prepare('denim', signal);
      await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1));
      finish.set('fleece');
      await finish.prepare('fleece', signal);
      resume(first);
      await late;
      expect(first.close).toHaveBeenCalledOnce();
      expect(shader.uniforms.swatchNormal.value.image).toBe(second);
      expect(shader.uniforms.swatchMm.value.z).toBe(weaveSamples.fleece.gain);
      expect(second.close).not.toHaveBeenCalled();
      finish.dispose();
      expect(second.close).toHaveBeenCalledOnce();
      expect(shader.uniforms.swatchNormal.value).toBeNull();
    } finally {
      finish.dispose();
      mat.dispose();
      geo.dispose();
      vi.unstubAllGlobals();
    }
  });
  it('leaves private photographs, hard accessories and supports untouched', () => {
    const base = { model: 'hoodie', side: 'front' as const, size: 'M', tone: '#111122' };
    expect(drapeFor({ ...base, photo: 'data:...' })).toBeUndefined();
    for (const model of ['cap', 'beanie', 'pouch']) expect(drapeFor({ ...base, model })).toBeUndefined();
    for (const model of ['hoodie', 'tee', 'jeans', 'tote']) {
      const f = drapeFor({ ...base, model })!;
      expect(f(0, 0)).toBe(0);
      expect(f(-0.15, 0.11)).toBe(0);
      expect(f(0.25, 0.73)).not.toBeCloseTo(f(0.1, 0.73), 2);
    }
  });
  it('keeps finite, continuous depth in mm for every simulated size and side', () => {
    for (const model of Object.keys(models)) {
      for (const side of ['front', 'back'] as const) {
        const fn = drapeFor({ model, side, size: sizeFor(model), tone: '#010203' });
        if (!fn) continue;
        let peak = 0,
          gradient = 0;
        for (let i = 0; i < 64; i++)
          for (let j = 0; j < 67; j++) {
            const u = (i + 0.5) / 64 - 0.5,
              v = (j + 0.5) / 67;
            const d = fn(u, v);
            peak = Math.max(peak, Math.abs(d));
            gradient = Math.max(gradient, Math.abs(fn(u + 0.00001, v) - d), Math.abs(fn(u, v + 0.00001) - d));
          }
        expect(peak, model).toBeGreaterThan(1);
        expect(peak, model).toBeLessThan(42);
        expect(gradient, model).toBeLessThan(0.1);
      }
    }
  });
  it('shares a single depth field between layers and resets the air separately', () => {
    const field = clothField(620, 720, 'hoodie', () => 18);
    const mat = new T.MeshStandardMaterial();
    field.bind(mat);
    const shader = { vertexShader: '', fragmentShader: '', uniforms: {} } as Parameters<
      typeof mat.onBeforeCompile
    >[0];
    mat.onBeforeCompile(shader, {} as T.WebGLRenderer);
    const data = shader.uniforms.woven.value.image.data as Uint16Array;
    const depths = () => [...data.subarray(-4)].map((n) => T.DataUtils.fromHalfFloat(n) + 0);
    field.setDrape(0.5);
    expect(depths()).toEqual([0, 0, 9, 9]);
    field.step(0.04, 0.7, 0.6);
    expect(depths()).not.toEqual([0, 0, 9, 9]);
    field.reset();
    expect(depths()).toEqual([0, 0, 9, 9]);
    field.setDrape(0);
    expect(depths()).toEqual([0, 0, 0, 0]);
    field.dispose();
    mat.dispose();
  });
  it('ships a real local, non-colour normal map per fabric', async () => {
    expect(Object.keys(weaveSamples)).toHaveLength(6);
    for (const f of Object.values(weaveSamples)) {
      const meta = await sharp(readFileSync('public/studio3-fabric/' + f.id + '.jpg')).metadata();
      expect([meta.width, meta.format]).toEqual([1024, 'jpeg']);
      expect(Math.abs(meta.height - (meta.width * f.h) / f.w)).toBeLessThan(1.5);
      expect(f.w).toBeGreaterThan(200);
      expect(f.h).toBeGreaterThan(200);
    }
  });
});
