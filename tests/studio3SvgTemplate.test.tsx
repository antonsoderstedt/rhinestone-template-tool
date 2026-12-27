/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import IdeasPanel from '../app/studio3/ideas/IdeasPanel';
import SvgTemplate from '../app/studio3/ideas/SvgTemplate';
import { svgLimit } from '../app/studio3/ideas/svgHoles';
import { workshopKey } from '../app/studio3/production/local';
import { emptyWorkshop } from '../app/studio3/production/materials';

const file = (xml: string) => new File([xml], 'Prov.svg', { type: 'image/svg+xml' });
const documentSvg = (r = 1.27, x = 30, page = 'width="100mm" height="60mm"') =>
  '<svg ' +
  page +
  ' viewBox="0 0 100 60"><circle cx="10" cy="10" r="' +
  r +
  '" fill="blue"/><circle cx="' +
  x +
  '" cy="10" r="' +
  r +
  '"/></svg>';
const apply = vi.fn(),
  close = vi.fn();
const panel = (v: File) => <SvgTemplate file={v} onClose={close} selected="Äldre lager" onApply={apply} />;
const add = () => screen.queryByRole('button', { name: 'Lägg till på plagget' });
const measure = (target: Element, value: string) => fireEvent.change(target, { target: { value } });

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', vi.fn());
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('compares the file to the local workshop and inserts the exact source only on request', async () => {
  localStorage.setItem(
    workshopKey,
    JSON.stringify({ ...emptyWorkshop(), samples: { SS6: { diameter: 2.64 } } })
  );
  render(panel(file(documentSvg())));
  await screen.findByText(/Sida med marginaler · 100 × 60 mm/);
  screen.getByText(/Hålfält · 22,54 × 2,54 mm/);
  screen.getByText(/Ditt sparade prov för SS6 är 2,64 mm/);
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(add()!);
  expect(apply.mock.calls[0][0][0].dots[0]).toMatchObject({ d: 2.54, color: '#0000ff' });
  fireEvent.click(screen.getByText('Ersätt Äldre lager'));
  expect(apply.mock.calls[1][1]).toBe('replace');
  fireEvent.click(screen.getByText('Ta bort SVG'));
  expect(close).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
});

it('waits for known dimensions, rechecks edits and never applies a stale scale', async () => {
  render(panel(file(documentSvg(1.27, 30, ''))));
  const field = await screen.findByLabelText('Hålfältets bredd (mm)');
  expect(add()).toBeNull();
  measure(field, '22,54');
  expect(add()).toBeNull();
  fireEvent.click(screen.getByLabelText(/Jag har kontrollerat/));
  expect(add()).not.toBeNull();
  measure(field, '0');
  expect(add()).toBeNull();
  measure(screen.getByLabelText('Skala'), 'page');
  measure(screen.getByLabelText('Sidans bredd (mm)'), '100');
  screen.getByText('Hålfält · 22,54 × 2,54 mm');
  expect(add()).toBeNull();
  fireEvent.click(screen.getByLabelText(/Jag har kontrollerat/));
  fireEvent.click(add()!);
  expect(apply.mock.calls[0][0][0].dots[1].x).toBeCloseTo(21.27);
});

it('resets the old result on file change and blocks unknown sizes, duplicates and invalid markup', async () => {
  const ui = render(panel(file(documentSvg(2.65))));
  await screen.findByText(/Välj stenstorlek för alla hål först/);
  expect(add()).toBeNull();
  measure(screen.getByLabelText(/Ø 5,3 mm/), 'SS20');
  fireEvent.click(add()!);
  expect(apply.mock.calls[0][0][0].dots[0]).toMatchObject({ ss: 'SS20', d: 5.3 });
  ui.rerender(panel(file(documentSvg(3.5))));
  await screen.findByText(/Ingen stenstorlek/);
  expect(add()).toBeNull();
  ui.rerender(panel(file(documentSvg(1.27, 13))));
  expect(add()).toBeNull();
  await screen.findByText(/2 hål sitter för tätt/);
  expect(add()).toBeNull();
  ui.rerender(panel(file(documentSvg(1.27, 10))));
  await screen.findByText(/dubbletter/);
  expect(add()).toBeNull();
  ui.rerender(panel(file('<svg><script>alert(2)</script></svg>')));
  await screen.findByText(/aktivt innehåll/);
  expect(apply).toHaveBeenCalledOnce();
});

it('explains incompatible declared SS values and requires a compatible choice', async () => {
  const xml = documentSvg().replaceAll(
    '<circle',
    '<circle data-hole-diameter-mm="2.54" data-stone-size="SS10"'
  );
  render(panel(file(xml)));
  await screen.findByText(/passar inte SS10/);
  expect(add()).toBeNull();
  const choice = screen.getByLabelText(/Ø 2,54 mm/);
  expect(screen.getByRole('option', { name: 'SS10' }).hasAttribute('disabled')).toBe(true);
  measure(choice, 'SS6');
  fireEvent.click(add()!);
  expect(apply.mock.calls[0][0][0].dots[0]).toMatchObject({ ss: 'SS6', d: 2.54 });
});

it('ignores a slow earlier read after a replacement of the same name', async () => {
  const old = file('');
  let finish!: (svg: string) => void;
  vi.spyOn(old, 'text').mockImplementation(
    () =>
      new Promise<string>((resolve) => {
        finish = resolve;
      })
  );
  const ui = render(panel(old));
  ui.rerender(panel(file(documentSvg(1.27, 10))));
  await screen.findByText(/dubbletter/);
  await act(async () => finish(documentSvg()));
  expect(add()).toBeNull();
  screen.getByText(/dubbletter/);
});

it('exposes a separate SVG action for an existing picture and requires checking omitted marks', async () => {
  vi.mocked(fetch).mockRejectedValue(new Error('offline'));
  render(<IdeasPanel mode="ideas" initialMode="reference" onApply={apply} />);
  const input = screen.getByLabelText('Välj SVG med hål');
  const pick = vi.spyOn(input, 'click');
  fireEvent.click(screen.getByRole('button', { name: 'Färdig hålmall (SVG)' }));
  expect(pick).toHaveBeenCalledOnce();
  const xml = documentSvg().replace('</svg>', '<rect width="2" height="2"/><text>Prov</text></svg>');
  fireEvent.change(input, { target: { files: [file(xml)] } });
  await screen.findByText(/2 andra objekt/);
  expect(add()).toBeNull();
  fireEvent.click(screen.getByLabelText(/Jag har kontrollerat/));
  fireEvent.click(add()!);
  expect(apply).toHaveBeenCalledOnce();
  expect(apply.mock.calls[0][0][0].dots).toHaveLength(2);
  // Only the normal service status probe runs when opening the panel.
  expect(fetch).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText('Ta bort SVG'));
  screen.getByLabelText('Välj SVG med hål');
});

it('rejects oversized files before reading and lets the user recover from local file errors', async () => {
  const big = file(''),
    lost = file('');
  Object.defineProperty(big, 'size', { value: svgLimit + 1 });
  const read = vi.spyOn(big, 'text');
  vi.spyOn(lost, 'text').mockRejectedValue(new Error('offline'));
  const ui = render(panel(big));
  await screen.findByText(/12 MB/);
  expect(read).not.toHaveBeenCalled();
  ui.rerender(panel(lost));
  await screen.findByText(/Kunde inte läsa filen/);
  expect(add()).toBeNull();
  ui.rerender(panel(file(documentSvg())));
  await screen.findByText(/Hålfält · 22,54 × 2,54 mm/);
  expect(add()).not.toBeNull();
});
