/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Conversion from '../app/studio3/ideas/Conversion';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

const widthPx = 220,
  heightPx = 240;
const rgba = new Uint8ClampedArray(widthPx * heightPx * 4).fill(255);
for (let y = 70; y < 210; y++)
  for (let x = 12; x < 170; x++) {
    if (y === 81 || (y > 95 && y !== 146)) rgba.set([25, 25, 25, 255], (x + y * widthPx) * 4);
  }
const picture = {
  image: { widthPx, heightPx, rgba },
  name: 'Illustration',
  preview: 'data:image/png;base64,AAAA',
  reference: 'data:image/png;base64,BBBB',
  settings: { ss: 'SS6' as const, width: 160 },
};
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

it('compares the measured holes, protects the budget and applies only the chosen portrait layer', () => {
  const apply = vi.fn();
  render(<Conversion picture={picture} generated={false} onApply={apply} />);
  fireEvent.click(screen.getByLabelText('Porträtt · linjer och skuggor'));
  const density = screen.getByRole('slider', { name: /Täthet i skuggor/ });
  fireEvent.change(density, { target: { value: '35' } });
  click('Jämför tre förslag');
  expect(screen.getAllByText(/Linjer \d+ %/)).toHaveLength(3);
  expect(screen.getAllByText(/Fria glipor \d+ %/)).toHaveLength(3);
  fireEvent.change(screen.getByLabelText(/Stengräns per motiv/), { target: { value: '120' } });
  expect(screen.getByText(/hela gränsen på 120/)).toBeDefined();
  // All samples on this thin line now survive at 120. Reduce the stock
  // further so the risk map still exercises an actual missing detail.
  expect(screen.queryByRole('button', { name: 'Visa var detaljer kan försvinna' })).toBeNull();
  fireEvent.change(screen.getByLabelText(/Stengräns per motiv/), { target: { value: '40' } });
  click('Visa var detaljer kan försvinna');
  expect(screen.getByText(/Kartan visar ett urval/)).toBeDefined();
  expect(screen.getByLabelText('Markera en detalj i bilden').querySelectorAll('i').length).toBeGreaterThan(0);
  click('Dölj riskmarkeringar');
  expect(screen.queryByText(/Kartan visar ett urval/)).toBeNull();
  fireEvent.change(screen.getByLabelText(/Stengräns per motiv/), { target: { value: '120' } });
  expect(apply).not.toHaveBeenCalled();
  click('Lägg till på plagget');
  const [items, action] = apply.mock.calls[0];
  expect(action).toBe('add');
  expect(items).toHaveLength(1);
  expect(items[0].dots).toHaveLength(120);
  expect(collisions(items[0].dots, 0.508)).toEqual([]);
  for (const key of ['quality', 'image', 'study', 'rgba', 'focus']) expect(items[0]).not.toHaveProperty(key);
  expect(fetch).not.toHaveBeenCalled();
});

it('registers the cropped risk marks on the full source and keeps reflow independent of map metadata', () => {
  const stage = vi.fn();
  render(<Conversion picture={picture} generated onApply={vi.fn()} onStage={stage} />);
  fireEvent.click(screen.getByLabelText('Porträtt · linjer och skuggor'));
  fireEvent.click(screen.getByLabelText(/Beskär tomma kanter/));
  fireEvent.change(screen.getByLabelText(/Stengräns per motiv/), { target: { value: '40' } });
  click('Visa var detaljer kan försvinna');
  const marks = screen.getByLabelText('Markera en detalj i bilden').querySelectorAll('i');
  expect(marks.length).toBeGreaterThan(0);
  for (const marker of marks) {
    expect(parseFloat(marker.style.top)).toBeGreaterThan(33);
    expect(parseFloat(marker.style.top)).toBeLessThan(88);
    expect(parseFloat(marker.style.left)).toBeLessThan(78);
  }
  click('Prova utan stengräns');
  click('Kombinera med en annan bild');
  const [item, reflow] = stage.mock.calls[0];
  expect(reflow.sample(160)).toEqual(item);
  expect(reflow.sample(120).width).toBeLessThan(item.width);
  expect(item).not.toHaveProperty('quality');
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  ['localhost', '3031', true],
  ['127.0.0.1', '3033', true],
  ['example.org', '3031', false],
  ['localhost', '3042', false],
])('limits automatic focus to the local studio on %s port %s', async (hostname, port, online) => {
  vi.stubGlobal('location', { hostname, port });
  const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ areas: [] }) });
  vi.stubGlobal('fetch', request);
  render(<Conversion picture={picture} generated={false} onApply={vi.fn()} />);
  fireEvent.click(screen.getByText('Prioritera ögon och små detaljer'));
  click('Hitta ögon och mun');
  await screen.findByText(/Inget tydligt ögonpar|Förslag från bildens kontraster/);
  if (online)
    expect(request).toHaveBeenCalledWith(
      '/_atelier/landmarks',
      expect.objectContaining({
        method: 'POST',
        mode: 'same-origin',
        credentials: 'omit',
        redirect: 'error',
        body: JSON.stringify({ reference: picture.reference }),
      }),
    );
  else expect(request).not.toHaveBeenCalled();
});

it('compares within both measured edges, and asks before applying an inherited stone budget', () => {
  const apply = vi.fn();
  render(
    <Conversion
      picture={{ ...picture, settings: { ss: 'SS6', budget: 40 } }}
      generated={false}
      onApply={apply}
      available={{ width: 200, height: 165, label: 'Bakstycke' }}
    />,
  );
  click('Jämför bredder');
  const choices = screen.getAllByRole('button', { name: /Välj bildbredd/ });
  expect(choices).toHaveLength(3);
  for (const option of choices) {
    const width = Number(option.getAttribute('aria-label')!.split(' ')[2]);
    expect((width * 240) / 220).toBeLessThanOrEqual(165);
    expect(option.textContent).toContain('Kantavstånd minst');
    expect(option.textContent).toContain('SS6');
    expect(option.textContent).toContain('Linjer utan sten');
  }
  fireEvent.click(choices[0]);
  expect(screen.queryByRole('button', { name: 'Lägg till på plagget' })).toBeNull();
  click('Godkänn urvalet av 40 stenar');
  click('Lägg till på plagget');
  expect(apply.mock.calls[0][0][0].dots).toHaveLength(40);
  expect(fetch).not.toHaveBeenCalled();
});
it('explains a placement that is too small for a 40 mm image', () => {
  render(
    <Conversion
      picture={picture}
      generated={false}
      onApply={vi.fn()}
      available={{ width: 80, height: 18, label: 'Söm' }}
    />,
  );
  expect(screen.getByText(/Ingen bredd ryms/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Jämför bredder' })).toBeNull();
});

it.each(['Fylld', 'Kontur'])(
  'checks the actual hole field for %s before offering a smaller width',
  (mode) => {
    const apply = vi.fn();
    const pixels = new Uint8ClampedArray(200 * 100 * 4);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    render(
      <Conversion
        picture={{
          ...picture,
          image: { widthPx: 200, heightPx: 100, rgba: pixels },
          settings: { ss: 'SS6', width: 100 },
        }}
        generated={false}
        onApply={apply}
        available={{ label: 'Ficka', width: 100, height: 50 }}
      />,
    );
    click(mode);
    expect(screen.queryByRole('button', { name: 'Lägg till på plagget' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Fortsätt utanför vald yta' })).toBeTruthy();
    click('Anpassa till placeringen');
    click('Lägg till på plagget');
    const item = apply.mock.calls[0][0][0];
    expect(item.height).toBeLessThanOrEqual(50);
    expect(item.width).toBeLessThanOrEqual(100);
  },
);

it('asks before carrying an inherited limit into a resizable pair, even below the limit', () => {
  const stage = vi.fn();
  render(
    <Conversion
      picture={{ ...picture, settings: { ...picture.settings, budget: 3000 } }}
      generated
      onApply={vi.fn()}
      onStage={stage}
    />,
  );
  expect(screen.queryByRole('button', { name: 'Kombinera med en annan bild' })).toBeNull();
  click(/Använd stengränsen på/);
  click('Kombinera med en annan bild');
  expect(stage).toHaveBeenCalledTimes(1);
});
