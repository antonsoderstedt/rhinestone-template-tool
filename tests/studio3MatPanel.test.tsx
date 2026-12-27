/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import Review from '../app/studio3/production/Production';

vi.mock('../app/studio3/preview/GroundArt', () => ({ default: () => null }));

it('lets an operator recover from a blocked attachment, inspect each transfer and request multiple copies without changing the project', () => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  const p = createProject();
  const original = structuredClone(p),
    change = vi.fn();
  render(<Review p={p} scene={assemble(p)} change={change} />);
  const button = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
  const zip = () => button(/Hämta provmallar/);
  const toggle = (name: string) => fireEvent.click(screen.getByLabelText(name));
  fireEvent.click(button(/^Skärark$/));
  expect(zip().disabled).toBe(false);
  toggle('Packa hela grupper');
  expect(zip().disabled).toBe(true);
  toggle('Packa fria spegelkopior var för sig');
  expect(zip().disabled).toBe(false);
  fireEvent.click(button(/^Del 2 ·/));
  expect(button(/^Del 2 ·/).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText(/^Fäst lager ihop/));
  const slot = screen.getByLabelText('Fäst Bak · Fjäril');
  fireEvent.change(slot, { target: { value: '1' } });
  expect(zip().disabled).toBe(true);
  fireEvent.change(slot, { target: { value: '0' } });
  expect(zip().disabled).toBe(false);
  fireEvent.click(screen.getByText(/^Antal och kopior/));
  const copies = screen.getByLabelText('Antal plagg i serien');
  fireEvent.change(copies, { target: { value: '3' } });
  fireEvent.blur(copies);
  toggle('Extra skärfiler per plagg');
  toggle('Återanvänd flockmallarna');
  expect(zip().textContent).toContain('3 plagg');
  expect(screen.getByText(/^Antal och kopior/).textContent).toContain('6 skärfiler');
  fireEvent.click(button(/^Återställ ark$/));
  expect(screen.queryByText(/^Fäst lager ihop/)).toBeNull();
  expect(change).not.toHaveBeenCalled();
  expect(p).toEqual(original);
  cleanup();
  vi.unstubAllGlobals();
});
