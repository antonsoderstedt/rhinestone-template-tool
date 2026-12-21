import { describe, expect, it, vi } from 'vitest';
import { createFabricPhoto } from '../studio2/fabricPhoto';

// Recording target deliberately independent of the browser and the production scene.
function canvas(width: number, height: number, rgba?: Uint8ClampedArray) {
  const gradient = () => ({ addColorStop: vi.fn() });
  const context = {
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    beginPath: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    drawImage: vi.fn(),
    getImageData: (x: number, y: number, w: number, h: number) => ({
      data: rgba ?? new Uint8ClampedArray(w * h * 4).fill(255),
    }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    arc: vi.fn(),
  };
  const element: HTMLCanvasElement = {
    width,
    height,
    getContext: () => context,
    ownerDocument: { createElement: () => canvas(width, height, rgba).element },
  } as unknown as HTMLCanvasElement;
  return { element, context };
}

const view = { angle: -45, power: 0.8, zoom: 1, centerX: 50, centerY: 25 };
const gem = (x: number, y: number, d = 1) => ({ x, y, d, color: '#eaa5c0' });

describe('still garment photography', () => {
  it('projects in physical mm and uses the same camera for the source and crystal centres', () => {
    const source = canvas(100, 50),
      output = canvas(100, 100);
    const stones = Object.freeze([Object.freeze(gem(56, 28))]);
    const render = createFabricPhoto(source.element, 100, 50, [...stones]);
    expect(render(output.element, view)).toBe(0);
    expect(output.context.drawImage).toHaveBeenCalledWith(source.element, 0, 25, 100, 50);
    expect(output.context.arc).toHaveBeenCalledWith(56, 53, 0.5, 0, Math.PI * 2);
    expect(render(output.element, { ...view, zoom: 2, centerX: 56, centerY: 28 })).toBe(0);
    expect(output.context.drawImage).toHaveBeenCalledWith(source.element, -62, -6, 200, 100);
    expect(output.context.arc).toHaveBeenCalledWith(50, 50, 1, 0, Math.PI * 2);
    expect(source.context.drawImage).not.toHaveBeenCalled();
  });

  it('counts only stones entirely outside the fabric, independently of zoom or light', () => {
    const image = new Uint8ClampedArray(100 * 50 * 4);
    for (let i = 0; i < 5000; i++) if (i % 100 < 50) image[4 * i + 3] = 255;
    const source = canvas(100, 50, image),
      output = canvas(800, 500);
    const render = createFabricPhoto(source.element, 100, 50, [
      gem(2, 2),
      gem(51, 25, 4),
      gem(80, 10),
      gem(-20, 25),
    ]);
    expect(render(output.element, view)).toBe(2);
    expect(render(output.element, { ...view, zoom: 8, power: 0, angle: 170 })).toBe(2);
    expect(image[4 * (25 * 100 + 80) + 3]).toBe(0);
  });

  it('honours transparent outer edges and neck openings, and omits the hole guide from the saved image', () => {
    const image = new Uint8ClampedArray(100 * 50 * 4);
    for (let y = 0; y < 50; y++) for (let x = 10; x < 90; x++) {
      if (y < 15 && x > 40 && x < 60) continue;
      image[4 * (y * 100 + x) + 3] = 255;
    }
    const source = canvas(100, 50, image), output = canvas(100, 50);
    const render = createFabricPhoto(source.element, 100, 50, [
      gem(5, 20), gem(50, 8), { ...gem(50, 25, 2.8), holeD: 3.43, outside: true },
    ]);
    expect(render.misses).toEqual([0, 1]);
    const pan = { ...view, panX: 0.1, panY: -0.2 };
    expect(render(output.element, pan)).toBe(2);
    expect(output.context.arc).toHaveBeenCalledWith(60, 15, 1.4, 0, Math.PI * 2);
    expect(output.context.arc).toHaveBeenLastCalledWith(60, 15, 3.43 / 2 + 0.75, 0, Math.PI * 2);
    expect(output.context.stroke).toHaveBeenCalledTimes(1);
    render(output.element, { ...pan, hideWarnings: true });
    expect(output.context.stroke).toHaveBeenCalledTimes(1);
  });

  it('moves a contact shadow opposite the light while the faceted stone stays centred', () => {
    const source = canvas(100, 50),
      output = canvas(800, 400);
    const render = createFabricPhoto(source.element, 100, 50, [gem(50, 25, 3)]);
    const shadowCentre = (angle: number) => {
      output.context.drawImage.mockClear();
      render(output.element, { ...view, angle });
      expect(output.context.translate).toHaveBeenLastCalledWith(400, 200);
      // Background, light veil, contact shadow, crystal, optional glint.
      const [, left, , width] = output.context.drawImage.mock.calls[2];
      return left + width / 2;
    };
    const rightLight = shadowCentre(0),
      leftLight = shadowCentre(180);
    expect(rightLight).toBeLessThan(400);
    expect(leftLight).toBeGreaterThan(400);
    expect(leftLight + rightLight).toBeCloseTo(800);
  });

  it('ignores malformed stone data and renders an empty stage without changing the source', () => {
    const input = canvas(100, 50);
    const render = createFabricPhoto(input.element, 100, 50, [gem(NaN, 1), gem(1, 2, -1)]);
    expect(render(canvas(100, 50).element, view)).toBe(2);
    expect(input.context.fillRect).not.toHaveBeenCalled();
  });
});
