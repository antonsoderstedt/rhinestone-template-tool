/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import StudioToolSearch, { toolLink } from '../app/components/StudioToolSearch';
import HtvShell from '../app/htv/HtvShell';
import GarmentShell from '../app/garment/GarmentShell';
import PapercraftShell from '../app/papercraft/PapercraftShell';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('next/navigation', () => {
  const params = new URLSearchParams();
  return { useSearchParams: () => params, usePathname: () => '/' };
});

beforeEach(() => {
  for (const name of ['localStorage', 'sessionStorage']) {
    const items = new Map<string,string>();
    vi.stubGlobal(name, {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
      get length() { return items.size; },
      key: (index: number) => Array.from(items.keys())[index] ?? null,
    });
  }
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

function search(query: string) {
  fireEvent.keyDown(window, { key: '/', metaKey: true });
  const dialog = screen.getByRole('dialog');
  const input = within(dialog).getByRole('searchbox');
  expect(input).toBe(document.activeElement);
  fireEvent.change(input, { target: { value: query } });
  return { dialog, input, first: within(dialog).queryAllByRole('listitem')[0]?.textContent };
}

function jump(query: string) {
  const { input } = search(query);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.queryByRole('dialog')).toBeNull();
  return document.activeElement as HTMLElement;
}

it('only opens selected tools, leaves other shortcuts alone and never triggers their action', () => {
  const action = vi.fn();
  render(<div data-tool-scope="">
    <StudioToolSearch examples="alpha" />
    <input aria-label="name" />
    <details><summary {...toolLink('Mönster', 'Patterns', 'pattern')}>Patterns</summary></details>
    <button type="button" {...toolLink('Projektfil', 'Project file', 'hämta')} onClick={action}>Download</button>
  </div>);
  fireEvent.keyDown(screen.getByLabelText('name'), { key: '/', ctrlKey: true });
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.keyDown(window, { key: '/', ctrlKey: true, isComposing: true });
  expect(screen.queryByRole('dialog')).toBeNull();
  const { input, dialog } = search('zzzz');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByRole('status').textContent).toBe('0 results');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Show all tools' }));
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(document.activeElement?.textContent).toBe('Patterns');
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'hämta' } });
  fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
  expect(dialog.hasAttribute('open')).toBe(true);
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(document.activeElement?.textContent).toBe('Download');
  expect(action).not.toHaveBeenCalled();
  const summary = jump('monster');
  expect(summary.closest('details')?.open).toBe(true);
  fireEvent.keyDown(search('projekt').input, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(action).not.toHaveBeenCalled();
});

it('keeps an unfinished name print through a trip to 3D and opens the correct HTV mobile panel', async () => {
  localStorage.setItem('rt-language', 'sv');
  render(<HtvShell />);
  const name = await screen.findByLabelText('Namn eller kort text');
  fireEvent.change(name, { target: { value: 'Min logga' } });
  jump('3D');
  expect(screen.queryByLabelText('Namn eller kort text')).toBeNull();
  jump('arbetsyta');
  expect(screen.getByDisplayValue('Min logga')).toBeTruthy();
  const save = jump('spara designfil');
  expect(save.closest('details')?.open).toBe(true);
  expect(save.closest('aside')?.parentElement?.classList.contains('max-lg:hidden')).toBe(false);
  const layers = jump('lager');
  expect(layers.dataset.toolSv).toBe('Hantera lager');
  expect(layers.closest('aside')?.dataset.toolPanel).toBe('inspect');
  expect(layers.closest('aside')?.parentElement?.classList.contains('max-lg:hidden')).toBe(false);
  expect(save.closest('aside')?.parentElement?.classList.contains('max-lg:hidden')).toBe(true);
});

it('keeps garment measurements and only navigates to seam and photo controls', async () => {
  render(<GarmentShell />);
  await screen.findByRole('button', { name: 'Find tools' });
  const width = jump('egna matt');
  expect(width.tagName).toBe('INPUT');
  fireEvent.change(width, { target: { value: '127' } });
  expect(jump('flytta skarvarna').getAttribute('type')).toBe('range');
  expect(jump('plaggfoto').getAttribute('type')).toBe('file');
  expect((width as HTMLInputElement).value).toBe('127');
});

it('opens the relevant Papercraft sections on a phone and navigates to a view without replacing the project', async () => {
  render(<PapercraftShell />);
  const name = await screen.findByLabelText('Project name');
  fireEvent.change(name, { target: { value: 'My box' } });
  const folds = jump('limflik');
  expect(folds.closest('aside')?.dataset.toolPanel).toBe('settings');
  expect(folds.closest('aside')?.parentElement?.classList.contains('max-lg:hidden')).toBe(false);
  const shape = jump('importera svg');
  expect(shape.closest('aside')?.dataset.toolPanel).toBe('model');
  expect(shape.closest('details')?.open).toBe(true);
  expect(shape.closest('aside')?.parentElement?.classList.contains('max-lg:hidden')).toBe(false);
  expect(jump('skapa en modell').closest('details')?.open).toBe(true);
  jump('Sidor');
  expect(screen.getByRole('button', { name: 'Pages' }).getAttribute('aria-pressed')).toBe('true');
  jump('3D-modell');
  expect(screen.getByRole('button', { name: '3D model' }).getAttribute('aria-pressed')).toBe('true');
  jump('pages');
  expect(screen.getByRole('button', { name: 'Pages' }).getAttribute('aria-pressed')).toBe('true');
  expect((name as HTMLInputElement).value).toBe('My box');
});
