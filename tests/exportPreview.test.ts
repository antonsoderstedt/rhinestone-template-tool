import { describe, expect, it } from 'vitest';
import { previewSvgOf } from '../app/components/exportPreview';

const SVG = '<svg><rect stroke="#ccc" stroke-width="0.1"/><circle r="1.7" fill="none" stroke="#000000" stroke-width="0.05"/><path stroke-width="3"/></svg>';

describe('the export preview', () => {
  it('makes the hairlines about a pixel wide for a big design, so the stones can be seen', () => {
    const out = previewSvgOf(SVG, 330, 66);
    // 330 mm in about 220 pixels: 1.5 mm a pixel, a line of 1.8 mm
    expect(out).toContain('stroke-width="1.8"');
    expect(out).not.toContain('stroke-width="0.05"');
    expect(out).not.toContain('stroke-width="0.1"');
  });

  it('leaves a line that is already thick enough, and the rest of the file, alone', () => {
    const out = previewSvgOf(SVG, 330, 66);
    expect(out).toContain('stroke-width="3"');
    expect(out).toContain('<circle r="1.7" fill="none" stroke="#000000"');
  });

  it('does not change a small design more than it needs, and does nothing when the size is not known', () => {
    expect(previewSvgOf(SVG, 20, 10)).toContain('stroke-width="0.109"');
    expect(previewSvgOf(SVG, null, null)).toBe(SVG);
    expect(previewSvgOf(SVG, 0, 0)).toBe(SVG);
  });
});
