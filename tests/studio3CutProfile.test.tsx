/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { add, createProject, layerBase } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { CutProfileProvider, readCut, transferCut } from '../app/studio3/production/CutProfile';
import Review from '../app/studio3/production/Production';
import Results from '../app/studio3/registration/Results';
import { defaultMat } from '../app/studio3/export';

beforeEach(() => {
  for (const key of ['localStorage', 'sessionStorage']) {
    const values = new Map<string, string>();
    vi.stubGlobal(key, {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, v: string) => values.set(key, v),
      clear: () => values.clear(),
    });
  }
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it('shares mat, margin and explicit calibration until the next project, independent of group packing', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const p = add({ ...createProject(), layers: [] }, [
    layerBase('dots', 'En sten', {
      x: -114,
      y: 220,
      dots: [{ x: 0, y: 0, d: 2.54, ss: 'SS6', color: '#ff1111' }],
    }),
  ]);
  const show = (session: number, register: boolean) => (
    <CutProfileProvider session={session}>
      {register ? <Results p={p} /> : <Review p={p} scene={assemble(p)} change={vi.fn()} />}
    </CutProfileProvider>
  );
  const { rerender } = render(show(1, false));
  const choose = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const read = (label: string) => (screen.getByLabelText(label) as HTMLSelectElement).value;
  fireEvent.click(screen.getByRole('button', { name: 'Skärark' }));
  choose('Skäryta för flock', '590');
  choose('Kantmarginal', '8');
  rerender(show(1, true));
  expect(read('Skäryta för flock')).toBe('590');
  expect(read('Kantmarginal')).toBe('8');
  choose('SS6', '2.59');
  rerender(show(1, false));
  expect(screen.getByText(/Provmått · SS6 2,59 mm/)).toBeTruthy();
  rerender(show(2, true));
  expect(read('Skäryta för flock')).toBe('290');
  expect(read('Kantmarginal')).toBe('5');
  expect(read('SS6')).toBe('');
});
it('scopes a combine handoff to the intended tab, key and exact saved revision', () => {
  const settings = { mat: { ...defaultMat, height: 590 as const, pad: 8 as const }, measured: { SS6: 2.59 } };
  const token = transferCut('k', 'rev', settings);
  expect(readCut('k', 'rev', token)).toEqual(settings);
  expect(readCut('k', 'rev2', token)).toBeUndefined();
  expect(readCut('k2', 'rev', token)).toBeUndefined();
  expect(readCut('k', 'rev', 'bad')).toBeUndefined();
  sessionStorage.clear();
  expect(readCut('k', 'rev', token)).toBeUndefined();
});
