import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getCalibrationSeries } from '../src/lib/rhinestone-engine/index';
import HoleSeriesPicker from '../app/components/HoleSeriesPicker';

describe('the holes of the test sheet, as circles to pick (plan 2.1)', () => {
  const render = (value: string) => renderToStaticMarkup(createElement(HoleSeriesPicker, { stoneSize: 'SS10', value, onPick: () => undefined }));

  it('has one circle for every hole of the sheet, drawn at its true size in millimetres', () => {
    const series = getCalibrationSeries('SS10', 'magic-flock-cricut-maker');
    expect(series.length).toBeGreaterThanOrEqual(4);
    const html = render('3.43');
    expect((html.match(/<button/g) ?? []).length).toBe(series.length);
    for (const d of series) {
      expect(html).toContain(`width="${d}mm"`);
      expect(html).toContain(`>${d}</span>`);
    }
  });

  it('marks the hole that is chosen now, and none when the box holds something else', () => {
    const series = getCalibrationSeries('SS10', 'magic-flock-cricut-maker');
    const html = render(String(series[1]));
    expect((html.match(/aria-pressed="true"/g) ?? [])).toHaveLength(1);
    expect(render('9.99').includes('aria-pressed="true"')).toBe(false);
    expect(render('').includes('aria-pressed="true"')).toBe(false);
  });
});
