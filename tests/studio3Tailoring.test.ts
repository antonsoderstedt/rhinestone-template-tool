import { describe, expect, it } from 'vitest';
import { tailoredPanel } from '../app/studio3/preview/tailoring';
import { patternSurface } from '../studio2/patternSurface';
import { models, photographic, sizeFor } from '../studio2/wardrobe';
import { ground } from '../app/studio3/preview/ground';
import { drapePoints } from '../studio2/fabricSurface';

describe('Sewn wardrobe geometry', () => {
  for (const style of new Set(
    Object.keys(models)
      .filter((id) => !photographic(id))
      .map((id) => models[id][7])
  )) {
    it('retains the ' + style + ' flat template and mounts both print planes', () => {
      const model = Object.keys(models).find((id) => models[id][7] === style)!;
      for (const side of [1, -1] as const) {
        const g = {
          model,
          tone: models[model][4],
          size: sizeFor(model),
          side: side === 1 ? ('front' as const) : ('back' as const),
        };
        const { w, h, zones } = ground(g);
        const flat = patternSurface(style, side, w, h);
        const shaped = tailoredPanel(style, side, w, h);
        expect(shaped.indices.length).toBe(flat.indices.length * 4);
        expect(shaped.indices.every((i) => i >= 0 && i < shaped.positions.length / 3)).toBe(true);
        expect(
          shaped.positions.every((x, i) =>
            i % 3 === 2
              ? x * side >= 0 && x * side < Math.min(w, h)
              : Number.isFinite(x) && (i >= flat.positions.length || x === flat.positions[i])
          )
        ).toBe(true);
        const pts = Object.entries(zones)
          .filter(([k]) => k !== 'free')
          .map(([, [, x, y]]) => ({ x: x * side, y: -y }));
        const hits = drapePoints(pts, [{ ...shaped, face: side }], side);
        expect(hits.length).toBeGreaterThan(0);
        expect(hits.every((hit) => hit && hit.z * side > 0)).toBe(true);
      }
    });
  }
});

import * as T from 'three';
import { clothFinish } from '../app/studio3/preview/surfaceFinish';
import { fabrics, lighting } from '../app/studio3/preview/finishes';

it('keeps the cap crown closed at both side seams and meets the peak', () => {
  for (const side of [1, -1] as const) {
    const cloth = tailoredPanel('cap', side, 211, 182);
    const { positions: p } = cloth;
    for (const [x, y] of [
      [0.165, 0.04],
      [0.296, 0.114],
      [0.387, 0.202],
      [0.456, 0.321],
      [0.5, 0.612],
    ]) {
      const index = p.findIndex(
        (v, i) => i % 3 === 0 && Math.abs(v - x * 211) < 0.001 && Math.abs(p[i + 1] + y * 182) < 0.001
      );
      expect(index).toBeGreaterThanOrEqual(0);
      expect(Math.abs(p[index + 2])).toBeLessThan(0.2);
    }
  }
});

it('uses denim washes only on simulated denim and resets them on a fabric change', () => {
  for (const simulated of [true, false]) {
    const group = new T.Group();
    const cloth = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial());
    group.add(cloth);
    const finish = clothFinish(group, simulated);
    finish.bind();
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <opaque_fragment>',
    } as Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0];
    cloth.material.onBeforeCompile(shader, {} as T.WebGLRenderer);
    finish.set('denim');
    expect(shader.uniforms.denimWash.value).toBe(simulated);
    finish.set('satin');
    expect(shader.uniforms.denimWash.value).toBe(false);
    finish.set('denim');
    expect(shader.uniforms.denimWash.value).toBe(simulated);
    cloth.material.dispose();
    cloth.geometry.dispose();
  }
});

it('changes the textile finish without touching crystals, vinyl or geometry', () => {
  const group = new T.Group();
  const geo = new T.PlaneGeometry(12, 12);
  const cloth = new T.Mesh(geo, new T.MeshStandardMaterial());
  const metal = new T.Mesh(geo, new T.MeshStandardMaterial({ roughness: 0.2 }));
  metal.userData.ignoreStones = true;
  group.add(cloth, metal);
  const finish = clothFinish(group);
  const gem = new T.Mesh(geo, new T.MeshStandardMaterial({ roughness: 0.1 }));
  group.add(gem);
  const before = Array.from(geo.getAttribute('position').array);
  const motion = cloth.material.onBeforeCompile;
  finish.bind();
  expect(cloth.material.onBeforeCompile).not.toBe(motion);
  for (const material of Object.keys(fabrics) as (keyof typeof fabrics)[]) {
    finish.set(material);
    expect(cloth.material.roughness).toBe(fabrics[material].roughness);
    expect(metal.material.roughness).toBe(0.2);
    expect(gem.material.roughness).toBe(0.1);
    expect(Array.from(geo.getAttribute('position').array)).toEqual(before);
  }
  expect(new Set(Object.values(lighting).map((l) => l.centre)).size).toBe(4);
  group.clear();
  geo.dispose();
  for (const m of [cloth, metal, gem]) m.material.dispose();
});
