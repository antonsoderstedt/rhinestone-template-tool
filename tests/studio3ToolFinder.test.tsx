/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ToolFinder from '../app/studio3/ToolFinder';

afterEach(cleanup);
function show() {
  const go = vi.fn();
  const close = vi.fn();
  render(<ToolFinder go={go} close={close} />);
  const field = screen.getByRole('searchbox');
  const search = (q: string) => fireEvent.change(field, { target: { value: q } });
  const list = within(screen.getByRole('list'));
  const enter = () => fireEvent.keyDown(field, { key: 'Enter' });
  return { field, go, close, search, list, enter };
}

it('opens the best manual or AI workflow for new and old Swedish tool names', () => {
  const { search, go, enter } = show();
  const examples: Record<string, string> = {
    säkerhetskopia: 'projects',
    placering: 'garment',
    'mina plagg': 'garment',
    'Zara': 'garment',
    'egen bild': 'reference',
    'Hur gör jag min bild till strass?': 'reference',
    prickmönster: 'reference',
    'generera AI bild': 'image',
    Strassmotiv: 'motif',
    motivbibliotek: 'library',
    strasstext: 'text',
    grekiska: 'alphabets',
    'Dagg grekiska': 'alphabets',
    Ελληνικά: 'alphabets',
    українська: 'alphabets',
    русский: 'alphabets',
    Greek: 'alphabets',
    Cyrillic: 'alphabets',
    former: 'shapes',
    'FOLJ SOM': 'draw',
    söm: 'draw',
    'skydda sömmar': 'fabric',
    ellips: 'draw',
    strössel: 'draw',
    'Håll isär': 'draw',
    stenpensel: 'draw',
    'egna monster': 'patterns',
    radial: 'patterns',
    lasso: 'stones',
    stenfärg: 'stones',
    spegelvänd: 'layers',
    svetsa: 'arrange',
    allover: 'fabric',
    'All-over': 'fabric',
    mask: 'fabric',
    pinterest: 'inspiration',
    förhandsvisning: 'preview',
    '3D': 'rotate',
    skärark: 'review',
    SVG: 'review',
    vinyleffekt: 'patterns',
    strasskontur: 'layers',
    stenbudget: 'stones',
    budget: 'review',
  };
  for (const [name, dest] of Object.entries(examples)) {
    search(name);
    go.mockClear();
    enter();
    expect(go.mock.calls, name).toEqual([[dest]]);
  }
});

it('keeps shortcuts inside the finder, respects IME composition, and lets users choose another result', async () => {
  const { field, go, search, list, close } = show();
  await waitFor(() => expect(document.activeElement).toBe(field));
  search('bild');
  fireEvent.keyDown(window, { key: 'Enter' });
  fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
  expect(go).not.toHaveBeenCalled();
  const [first, second] = list.getAllByRole('button');
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'ArrowUp' });
  expect(document.activeElement).toBe(field);
  fireEvent.keyDown(first, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(second);
  fireEvent.click(list.getByRole('button', { name: /Skapa en fri AI-bild/ }));
  expect(go).toHaveBeenCalledWith('image');
  fireEvent.click(screen.getByRole('button', { name: 'Tillbaka till design' }));
  expect(close).toHaveBeenCalledTimes(1);
});

it('explains a missing search and restores every action without opening a tool', () => {
  const { search, field, list, go, enter } = show();
  const total = list.getAllByRole('button').length;
  expect(total).toBeGreaterThan(30);
  search('zqx123');
  enter();
  expect(list.queryAllByRole('button')).toHaveLength(0);
  expect(screen.getByRole('status').textContent).toBe('0 träffar');
  fireEvent.click(screen.getByRole('button', { name: 'Visa alla verktyg' }));
  expect(document.activeElement).toBe(field);
  expect(list.getAllByRole('button')).toHaveLength(total);
  expect(go).not.toHaveBeenCalled();
});
