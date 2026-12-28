/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Conversion from '../app/studio3/ideas/Conversion';
import type { Picture } from '../app/studio3/ideas/pictures';
import { analyzeDotPattern } from '../src/lib/rhinestone-engine/studio3/dotPattern';

function source(count: number): Picture {
  const widthPx = 120,
    heightPx = 100;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  for (let i = 0; i < count; i++) {
    const x = 10 + (i % 5) * 20,
      y = 10 + Math.floor(i / 5) * 20;
    for (let j = -2; j <= 2; j++)
      for (let k = -2; k <= 2; k++)
        if (j * j + k * k <= 4)
          rgba.set(i % 2 ? [190, 12, 19, 255] : [255, 255, 255, 255], 4 * ((y + j) * widthPx + x + k));
  }
  const image = { widthPx, heightPx, rgba };
  const scan = { ...analyzeDotPattern(image), widthPx, heightPx };
  return {
    name: 'Prickbild',
    image,
    scan,
    pattern: scan.pattern ?? undefined,
    preview: 'data:image/png;base64,AAAA',
    reference: '',
  };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const approve = (i: number) => fireEvent.click(screen.getByLabelText(new RegExp('Godkänn grupp ' + i)));
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('can review an inconclusive pattern, confirm groups and change scales with no generator', () => {
  const apply = vi.fn();
  render(<Conversion picture={source(6)} generated={false} onApply={apply} />);
  expect(button('Tolka om bilden').getAttribute('aria-pressed')).toBe('true');
  click('Befintliga prickar');
  expect(screen.getByText('1 · Granska 6 prickar')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Lägg till på plagget' })).toBeNull();
  approve(1);
  approve(2);
  fireEvent.change(screen.getByLabelText('Färg för grupp 2'), { target: { value: '#abc123' } });
  fireEvent.change(screen.getByLabelText('Stenstorlek för grupp 2'), { target: { value: 'SS10' } });
  expect(screen.queryByRole('button', { name: 'Lägg till på plagget' })).toBeNull();
  approve(2);
  const measure = screen.getByLabelText(/Hela bildens bredd/);
  fireEvent.change(measure, { target: { value: '10' } });
  expect(screen.getByText(/Hålen blir för täta/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Lägg till på plagget' })).toBeNull();
  fireEvent.change(measure, { target: { value: '99,5' } });
  click('Tolka om bilden');
  click(/Använd prickbildens bredd/);
  expect((screen.getByLabelText('Bildbredd (mm)') as HTMLInputElement).value).toBe('99.5');
  click('Befintliga prickar');
  click('Lägg till på plagget');
  const item = apply.mock.calls[0][0][0];
  expect(item.dots).toHaveLength(6);
  expect(item.dots[1]).toMatchObject({ color: '#abc123', ss: 'SS10' });
  expect(item.dots[1].x - item.dots[0].x).toBeCloseTo((20 * 99.5) / 120);
  expect(item).not.toHaveProperty('scan');
  expect(fetch).not.toHaveBeenCalled();
});
it('offers manual correction even when there were no original detections', () => {
  const apply = vi.fn();
  render(<Conversion picture={source(0)} generated={false} onApply={apply} />);
  click('Befintliga prickar');
  expect(screen.getByText(/Inga tydliga prickar hittades/)).toBeTruthy();
  click('Rätta prickar');
  const map = button('Lägg till prick i bilden');
  fireEvent.keyDown(map, { key: 'Enter' });
  fireEvent.keyDown(map, { key: 'ArrowRight', shiftKey: true });
  fireEvent.keyDown(map, { key: 'Enter' });
  expect(screen.getByText(/Granska 2 prickar/)).toBeTruthy();
  click('Ta bort prick');
  fireEvent.keyDown(button('Ta bort prick i bilden'), { key: 'Enter' });
  expect(screen.getByText(/Granska 1 prick/)).toBeTruthy();
  click('Ångra senaste rättningen');
  expect(screen.getByText(/Granska 2 prickar/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Lägg till på plagget' })).toBeNull();
  approve(1);
  click('Lägg till på plagget');
  expect(apply.mock.calls[0][0][0].dots).toHaveLength(2);
  expect(fetch).not.toHaveBeenCalled();
});

it('F13 keeps selected SS, colour and point corrections through changing background and the four previews', async () => {
  const apply = vi.fn();
  render(<Conversion picture={source(20)} generated={false} onApply={apply} />);
  fireEvent.change(screen.getByLabelText('Färg för grupp 2'), { target: { value: '#abc123' } });
  fireEvent.change(screen.getByLabelText('Stenstorlek för grupp 2'), { target: { value: 'SS10' } });
  click('Rätta prickar');
  fireEvent.keyDown(button('Lägg till prick i bilden'), { key: 'Enter' });
  expect(screen.getByText(/Granska 21 prickar/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Bakgrund vid nästa/), { target: { value: 'inside' } });
  click('Läs om hela bilden');
  await screen.findByText(/Hela bilden är avläst/);
  expect(screen.getByText(/Granska 21 prickar/)).toBeTruthy();
  expect(screen.getByText(/rosa × 0 bortfall · blå .*0 nya/)).toBeTruthy();
  expect((screen.getByLabelText('Färg för grupp 2') as HTMLInputElement).value).toBe('#abc123');
  expect((screen.getByLabelText('Stenstorlek för grupp 2') as HTMLSelectElement).value).toBe('SS10');
  click('Tolka om bilden');
  click('Jämför tre förslag');
  expect(screen.getByText(/Samma bildutsnitt och skala/)).toBeTruthy();
  click('Granska befintliga prickar');
  expect(screen.getByText(/Granska 21 prickar/)).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
