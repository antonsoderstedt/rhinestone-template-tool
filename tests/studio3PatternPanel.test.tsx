/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PatternPanel from '../app/studio3/pattern/PatternPanel';
import { createProject, parseProject, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { createDesign } from '../app/studio3/crystal/free/compose';
import { defaults, manualDrawing } from '../app/studio3/crystal/free/brief';

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string) => fireEvent.click(button(name));
const set = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const empty: Project = { ...createProject(), layers: [] };
beforeEach(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
  });
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('creates, saves and restores a local favourite, then applies one mixed-size pattern', () => {
  const change = vi.fn<(p: Project) => boolean>(() => true);
  render(<PatternPanel p={empty} id="" change={change} />);
  set('Antal ringar', '5');
  click('SS8');
  fireEvent.click(screen.getByText('Mina mönster · 0'));
  set('Namn på favorit', 'Fem ringar');
  click('Spara favorit');
  click('Spiral');
  click('Fem ringar');
  expect((screen.getByLabelText('Antal ringar') as HTMLInputElement).value).toBe('5');
  expect(change).not.toHaveBeenCalled();
  click('Lägg till mönster');
  const p = parseProject(JSON.stringify(change.mock.calls[0][0]));
  expect(p.layers[0].pattern).toMatchObject({ sizes: ['SS6', 'SS8'], part: { kind: 'radial', turns: 5 } });
  expect(assemble(p).errors).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

it('edits a Crystal recipe after reopening, without any network or model', () => {
  const q = createDesign(
    { p: empty, scene: assemble(empty), id: '' },
    {
      drawing: manualDrawing('en slinga', []),
      settings: { ...defaults, hand: 'left' },
      seed: 83,
    }
  );
  const p = parseProject(JSON.stringify(q.p));
  const change = vi.fn<(p: Project) => boolean>(() => true);
  render(<PatternPanel p={p} id={q.id} change={change} />);
  click('Ändra valt mönster');
  expect(button('Uppdatera mönster').disabled).toBe(true);
  set('Antal rader', '3');
  set('Radavstånd (mm)', '1.5');
  expect(button('Uppdatera mönster').disabled).toBe(true);
  expect(change).not.toHaveBeenCalled();
  set('Radavstånd (mm)', '6');
  click('Uppdatera mönster');
  expect(change.mock.calls[0][0].layers[0].pattern?.layout).toMatchObject({ rows: 3, rowStep: 6 });
  expect(fetch).not.toHaveBeenCalled();
});

it('supports keyboard control points and cancels a trace without changing the project', () => {
  const change = vi.fn(),
    onTrace = vi.fn(),
    clearTrace = vi.fn();
  const props = { p: empty, id: '', change, onTrace, clearTrace };
  const app = render(<PatternPanel {...props} />);
  click('Fri kurva');
  const point = screen.getByLabelText('Kontrollpunkt 2');
  fireEvent.keyDown(point, { key: 'ArrowRight' });
  expect(point.getAttribute('cx')).toBe('91');
  click('Rita linje');
  expect(onTrace).toHaveBeenCalledWith('sketch');
  app.rerender(<PatternPanel {...props} tracing traceMode="sketch" />);
  click('Rensa markering');
  expect(clearTrace).toHaveBeenCalled();
  app.rerender(<PatternPanel {...props} />);
  click('Ringa in');
  app.rerender(<PatternPanel {...props} tracing traceMode="lasso" />);
  app.rerender(<PatternPanel {...props} />);
  expect((screen.getByLabelText('Placering på tyget') as HTMLSelectElement).value).toBe('auto');
  expect(button('Lägg till mönster').disabled).toBe(false);
  expect(change).not.toHaveBeenCalled();
});
