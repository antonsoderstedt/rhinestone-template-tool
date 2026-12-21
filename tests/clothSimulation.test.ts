import { describe, expect, it } from 'vitest';
import { createClothSimulation } from '../studio2/clothSimulation';

const tee = { kind: 'tee', width: 820, height: 680 } as const;
const hoodie = { kind: 'hoodie', width: 1120, height: 730 } as const;
const jeans = { kind: 'jeans', width: 500, height: 1000 } as const;
type Simulation = ReturnType<typeof createClothSimulation>;

function sample(sim: Simulation, x: number, y: number, side = 1) {
  const out = new Float32Array(3);
  sim.sample(x, y, side, out);
  return Array.from(out);
}

function advance(sim: Simulation, frames: number, wind = 0.45, stiffness = 0.6, fps = 60) {
  for (let frame = 0; frame < frames; frame++) sim.step(1 / fps, wind, stiffness);
}

describe('cloth preview, offsets in world millimetres', () => {
  it('keeps a still sheet at equilibrium and rejects invalid physical extents', () => {
    for (const width of [0, -1, NaN, Infinity]) {
      expect(() => createClothSimulation({ ...tee, width })).toThrow(RangeError);
    }
    const sim = createClothSimulation(jeans);
    advance(sim, 60, 0, 0);
    for (const x of [-220, -60, 45, 202]) {
      expect(Math.hypot(...sample(sim, x, 938))).toBeLessThan(0.001);
    }
  });

  it('caps the catch-up interval and waits for a complete fixed time step', () => {
    const sim = createClothSimulation(tee);
    sim.step(1 / 240, 1, 0);
    expect(sample(sim, 80, 612)).toEqual([0, 0, 0]);
    sim.step(1 / 240, 1, 0);
    sim.step(90, 1, 0);
    const expected = createClothSimulation(tee);
    advance(expected, 13, 1, 0, 120);
    expect(sample(sim, 80, 612)).toEqual(sample(expected, 80, 612));
  });

  it.each([tee, hoodie, jeans])('pins the $kind support and moves the hem in a moderate breeze', (spec) => {
    const sim = createClothSimulation(spec);
    const x = spec.width / 4;
    const z: number[] = [];
    for (let frame = 0; frame < 24; frame++) {
      advance(sim, 6);
      z.push(sample(sim, x, spec.height)[2]);
    }
    for (const edge of [-2 * x, -x, 0, x, 2 * x]) {
      expect(sample(sim, edge, 0)).toEqual([0, 0, 0]);
    }
    expect(Math.max(...z) - Math.min(...z)).toBeGreaterThan(12);
    expect(Math.max(...z.map(Math.abs))).toBeLessThan(spec.height * 0.15);
    const front = sample(sim, x, spec.height * 0.7);
    const back = sample(sim, x, spec.height * 0.7, -1);
    expect(front[2]).toBeGreaterThan(back[2]);
    expect(front[2] - back[2]).toBeLessThan(8);
    expect(sample(sim, 2 * x, spec.height / 2)).toEqual(sample(sim, 2 * x, spec.height / 2, -1));
  });

  it('lets the two trouser legs flutter separately below a continuous waistband', () => {
    const sim = createClothSimulation(jeans);
    let divergence = 0;
    for (let frame = 0; frame < 16; frame++) {
      advance(sim, 6);
      const left = sample(sim, -0.01, jeans.height)[2];
      const right = sample(sim, 0.01, jeans.height)[2];
      divergence = Math.max(divergence, Math.abs(left - right));
      expect(Math.abs(sample(sim, -0.01, 180)[2] - sample(sim, 0.01, 180)[2])).toBeLessThan(0.01);
    }
    expect(divergence).toBeGreaterThan(4);
  });

  it('interpolates nearby points continuously and writes only the scratch vector', () => {
    const sim = createClothSimulation(tee);
    advance(sim, 44);
    const out = new Float32Array([0, 0, 0, 123]);
    sim.sample(157.4, 336.1, 1, out);
    const neighbor = sample(sim, 157.42, 336.11);
    for (let axis = 0; axis < 3; axis++) expect(Math.abs(out[axis] - neighbor[axis])).toBeLessThan(0.01);
    expect(out[3]).toBe(123);
    expect(sample(sim, 600, 800)).toEqual(sample(sim, 410, 680));
  });

  it('retains momentum after the wind stops and settles under gravity and damping', () => {
    const sim = createClothSimulation(tee);
    advance(sim, 40);
    const windy = sample(sim, 0, tee.height);
    advance(sim, 1, 0);
    const coasting = sample(sim, 0, tee.height);
    expect(Math.abs(coasting[2])).toBeGreaterThan(4);
    expect(Math.abs(coasting[2] - windy[2])).toBeLessThan(4);
    advance(sim, 210, 0);
    const [x, y, z] = sample(sim, 0, tee.height);
    expect(Math.abs(x)).toBeLessThan(1);
    expect(Math.abs(z)).toBeLessThan(1);
    expect(Math.abs(y)).toBeLessThan(2);
  });

  it('moves soft cloth more than stiff cloth at the same wind setting', () => {
    const amplitude = (stiffness: number) => {
      const sim = createClothSimulation(tee);
      let peak = 0;
      for (let i = 0; i < 80; i++) {
        advance(sim, 1, 0.5, stiffness);
        peak = Math.max(peak, Math.abs(sample(sim, 150, tee.height)[2]));
      }
      return peak;
    };
    expect(amplitude(0)).toBeGreaterThan(amplitude(1) * 1.25);
  });

  it('limits stretch, shear and displacement at maximum wind even across frame stalls', () => {
    const sim = createClothSimulation(jeans);
    let strain = 0;
    let offset = 0;
    for (let i = 0; i < 60; i++) {
      sim.step(i % 12 === 0 ? 20 : 1 / 20, 1, 0);
      for (const x of [-200, -100, 50, 150]) {
        for (let y = 0; y < jeans.height; y += 50) {
          const a = sample(sim, x, y);
          offset = Math.max(offset, Math.hypot(...a));
          for (const dx of [0, 50]) {
            const b = sample(sim, x + dx, y + 50);
            const length = Math.hypot(dx + b[0] - a[0], 50 + b[1] - a[1], b[2] - a[2]);
            strain = Math.max(strain, Math.abs(length / Math.hypot(dx, 50) - 1));
          }
        }
      }
    }
    expect(strain).toBeLessThan(0.08);
    expect(offset).toBeLessThan(jeans.height * 0.3);
  });

  it('replays deterministically across refresh rates, including after resetting partial frames', () => {
    const sim = createClothSimulation(hoodie);
    advance(sim, 30, 0.9, 0.3, 30);
    const end = sample(sim, -180, 640);
    sim.step(1 / 170, 1, 0);
    sim.reset();
    expect(sample(sim, -180, 640)).toEqual([0, 0, 0]);
    advance(sim, 144, 0.9, 0.3, 144);
    expect(sample(sim, -180, 640)).toEqual(end);
    sim.step(NaN, 0, 0);
    sim.step(-1, 0, 0);
    expect(sample(sim, -180, 640)).toEqual(end);
    const other = createClothSimulation(hoodie);
    expect(sample(other, -180, 640)).toEqual([0, 0, 0]);
    advance(other, 60, 0.9, 0.3);
    expect(sample(other, -180, 640)).toEqual(end);
  });
});
