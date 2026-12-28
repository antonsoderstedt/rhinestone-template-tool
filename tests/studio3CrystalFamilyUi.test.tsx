/** @vitest-environment jsdom */
import './studio3FamilyPack';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Crystal, { type DraftChange } from '../app/studio3/crystal/Crystal';
import { familyId, sportExtra } from '../app/studio3/alphabets/families';
import { createProject, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { Names } from '../app/studio3/production/Names';

const project: Project = {
  ...createProject(),
  garment: { ...createProject().garment, model: 'hoodie', side: 'back', size: 'XL' },
  layers: [],
};
const apply = vi.fn();
const navigate = vi.fn();
const update = vi.fn();
function Panel({ local }: { local: boolean }) {
  const [text, write] = useState('');
  const [draft, setDraft] = useState<DraftChange>();
  return (
    <Crystal
      p={project}
      scene={assemble(project)}
      id=""
      text={text}
      write={write}
      draft={draft}
      onThinking={() => {}}
      apply={apply}
      update={(next) => {
        update(next);
        setDraft(next);
      }}
      navigate={navigate}
      undo={() => {}}
      canUndo={false}
      status={{ text: local, image: false }}
    />
  );
}
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
  vi.stubGlobal('requestAnimationFrame', () => 1);
});
afterEach(() => {
  cleanup();
  expect(fetch).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const design = () => update.mock.calls.at(-1)?.[0]?.proposal?.p.layers[0].letterDesign;

it.each([true, false])(
  'keeps literal family edits on the device through preview and apply, local AI = %s',
  async (local) => {
    render(<Panel local={local} />);
    const send = (value: string) => {
      fireEvent.change(screen.getByRole('textbox', { name: /Vad vill du göra|Justera förslaget/ }), {
        target: { value },
      });
      click(local ? 'Tolka med lokal AI' : 'Visa förslag');
    };
    send('Skriv ”Max” med Queen');
    await waitFor(() => expect(design()?.word).toBe('Max'));
    expect(familyId(design())).toBe('queen');
    send('Byt till Simple Sport Narrow SS10, variant Enkelrad');
    await waitFor(() => expect(design()?.word).toBe('MAX'));
    expect(familyId(design())).toBe('sport-line');
    expect(sportExtra(design())).toBe(5);
    send('Byt till kontur');
    await waitFor(() => expect(familyId(design())).toBe('sport-outline'));
    send('Byt till enkelrad');
    await waitFor(() => expect(familyId(design())).toBe('sport-line'));
    send('Lägg till 1 mm mellan bokstäverna');
    await waitFor(() => expect(sportExtra(design())).toBe(6));
    send('Böj texten med −10°');
    await waitFor(() => expect(design()?.bend).toBe(-10));
    expect(project.layers).toHaveLength(0);
    expect(apply).not.toHaveBeenCalled();
    click('Använd förslag');
    expect(apply).toHaveBeenCalledOnce();
    const applied = apply.mock.calls[0][0].p;
    expect(applied.layers).toHaveLength(1);
    expect(applied.layers[0].letterDesign).toMatchObject({ word: 'MAX', bend: -10 });
    expect(applied.layers[0].rotation).toBe(0);
    send('Hur gör jag schabloner?');
    click('Visa strasstypsnitt');
    expect(navigate).toHaveBeenCalledWith('alphabets');
    render(<Names p={applied} />);
    expect(screen.getByText(/^Simple Sport Narrow · Enkelrad ·/)).toBeTruthy();
  }
);
