import { describe, expect, it } from 'vitest';
import { inFocus, portrait } from '../src/lib/rhinestone-engine/studio3/portrait';
import { portraitStudy } from '../src/lib/rhinestone-engine/studio3/portraitStudy';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';
import { getRecommendedHoleDiameter } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { rasterItem, rasterVariant } from '../app/studio3/ideas/ideas';
import { libraryLayer } from '../app/studio3/apply';
import { add, createProject } from '../app/studio3/project';
import { exportTrial } from '../app/studio3/export';

// The black mask and collar compete with two eyes for the same stock. The white
// seam crosses the collar. Measure the pupils independently of the probe score.
function drawing(invert = false) {
  const widthPx = 600, heightPx = 360;
  const rgba = new Uint8ClampedArray(4 * widthPx * heightPx);
  for (let y = 0; y < heightPx; y++) for (let x = 0; x < widthPx; x++) {
    const dx = Math.min(Math.abs(x - 175), Math.abs(x - 425));
    const curved = y - 0.0016 * dx * dx;
    const eye = dx < 73 && Math.abs(curved - 164) < 1.7;
    const brow = dx < 110 && Math.abs(curved - 124) < 2.5;
    const pupil = Math.hypot(dx, y - 184) < 5;
    const mask = y < 114 && Math.hypot((x - 300) / 290, (y - 160) / 150) < 1;
    const stitches = y === 300 || (x % 42 === 5 && Math.abs(y - 300) < 11);
    const collar = x > 35 && x < 565 && y > 245 && y < 350 && !stitches;
    const gray = eye || brow || pupil || mask || collar ? 20 : 245;
    const v = invert ? 255 - gray : gray;
    rgba.set([v, v, v, 255], 4 * (x + widthPx * y));
  }
  return { widthPx, heightPx, rgba };
}
const image = drawing();
const options = (width: number, ss: 'SS6' | 'SS10' = 'SS6') => ({
  width, ss, d: getRecommendedHoleDiameter(ss), threshold: 165, invert: false, gap: 0.513,
});
describe('Portraits with limited stock', () => {
  it.each([[210, 'SS6'], [275, 'SS6'], [275, 'SS10']] as const)(
    'centres both pupils, follows the lids and preserves the open seam at %i mm and %s',
    (width, ss) => {
      const cfg = options(width, ss);
      const dots = portrait(image, cfg);
      const study = portraitStudy(image, cfg);
      const mm = width / image.widthPx;
      const limited = study.limit(dots, 300);
      expect(limited).toEqual(study.limit(dots, 300));
      for (const result of [limited, study.shade(dots, 55, 300)]) {
        expect(result).toHaveLength(300);
        expect(result.every((p) => dots.includes(p))).toBe(true);
        expect(collisions(result.map(p => ({ ...p, x: +p.x.toFixed(3), y: +p.y.toFixed(3) })), cfg.gap)).toEqual([]);
        for (const eye of [175.5, 425.5]) {
          const centre = result.filter(p => Math.hypot(p.x - eye * mm, p.y - 184.5 * mm) <= cfg.d / 2);
          expect(centre).toHaveLength(1);
          for (const dx of [-55, -30, 0, 30, 55]) {
            const x = (eye + dx) * mm, y = (164.5 + 0.0016 * dx * dx) * mm;
            expect(result.some(p => Math.hypot(p.x - x, p.y - y) <= cfg.d)).toBe(true);
          }
        }
        expect(result.filter(p => p.y < 100 * mm).length).toBeGreaterThan(20);
        expect(result.filter(p => p.y > 245 * mm).length).toBeGreaterThan(20);
        expect(result.some(p => Math.abs(p.y - 300.5 * mm) < cfg.d / 2)).toBe(false);
        expect(study.inspect(result).lines!.percent).toBeGreaterThan(90);
      }
    }
  );
  it('keeps exact quotas, reversible polarity and valid spacing with a selected eye', () => {
    const cfg = { ...options(210), focus: [{ x: 0.3, y: 0.45, rx: 0.15, ry: 0.16 }] };
    const source = portrait(image, cfg);
    const study = portraitStudy(image, cfg);
    const inverse = portraitStudy(drawing(true), { ...cfg, threshold: 90, invert: true });
    const focused = (p: { x: number; y: number }) => inFocus(cfg.focus, p.x / cfg.width, p.y / (cfg.width * 0.6));
    const near = source.filter(focused).length;
    const far = source.length - near;
    expect(near).toBeGreaterThan(1);
    for (const budget of [1, 2, 40, 113, 300, 900, source.length - 1, source.length, 40000]) {
      const selected = study.limit(source, budget);
      expect(selected).toHaveLength(Math.min(budget, source.length));
      expect(selected.filter(focused)).toHaveLength(
        Math.min(near, Math.max(budget - far, Math.ceil((budget * 3 * near) / (3 * near + far))))
      );
      expect(inverse.limit(source, budget)).toEqual(selected);
      expect(collisions(selected, cfg.gap)).toEqual([]);
    }
    expect(study.limit(source, source.length)).toEqual(source);
    expect(() => study.limit(source, 0)).toThrow();
    expect(() => study.limit(source, 300.5)).toThrow();
    expect(() => study.limit(source, 40001)).toThrow();
    expect(() => study.limit([source[0], source[0]], 1)).toThrow();
    for (const invalid of [0, -1, 120.5, 40001, NaN])
      expect(() => rasterItem(image, 'Test', 210, 'SS6', 165, false, 'detail', invalid)).toThrow(/stengränsen/);
    const unrestricted = study.shade(source, 45, 40000);
    expect(unrestricted.length).toBeLessThan(source.length - 1);
    expect(study.shade(source, 45, source.length - 1)).toEqual(unrestricted);
  });

  it('matches the preview and direct import through the physical SVG cut sheet', () => {
    const config = options(210);
    const name = 'Ögon';
    const preview = rasterVariant({
      ...config, image, name, ss: 'SS6', contour: 'detail', budget: 300, colors: 1,
      study: portraitStudy(image, config),
    });
    expect(preview.fullCount).toBeGreaterThan(1000);
    expect(preview.quality!.lines!.percent).toBeGreaterThan(90);
    expect(preview.quality!.open!.percent).toBeGreaterThan(98);
    const item = rasterItem(image, name, 210, 'SS6', 165, false, 'detail', 300);
    expect(item).toEqual(preview.item);
    const project = add(
      { ...createProject(), garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#363348' }, layers: [] },
      [{ ...libraryLayer(item), x: 0, y: 250, side: 'back' }]
    );
    const sheets = exportTrial(project).filter(f => f.name.includes('strass/'));
    expect(sheets).toHaveLength(1);
    const svg = sheets[0].data;
    expect(svg).toMatch(/width="[\d.]+mm"/);
    expect(svg).toMatch(/height="[\d.]+mm"/);
    expect(svg).not.toMatch(/<(?:path|rect|image|use)\b/);
    expect(svg.match(/<circle\b/g)).toHaveLength(300);
    expect(svg.match(/\br="1\.270*"/g)).toHaveLength(300);
  });
});
