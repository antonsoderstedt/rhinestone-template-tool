/** @vitest-environment jsdom */
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Crystal, { type DraftChange } from '../app/studio3/crystal/Crystal';
import ManualReview from '../app/studio3/crystal/ManualReview';
import AlphabetPanel from '../app/studio3/alphabets/AlphabetPanel';
import { initialDesign } from '../app/studio3/alphabets/data';
import { editLetters, planLetters, placeLetters } from '../app/studio3/alphabets/build';
import { createProject, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

const p = createProject();
const ctx = { p, id: 'l1', scene: assemble(p) };
const apply = vi.fn();
const update = vi.fn();
const noop = () => {};
function Panel() {
  const [text, write] = useState('');
  const [draft, setDraft] = useState<DraftChange>();
  return (
    <Crystal
      {...ctx}
      text={text}
      write={write}
      draft={draft}
      onThinking={noop}
      apply={apply}
      update={(next) => {
        update(next);
        setDraft(next);
      }}
      navigate={noop}
      undo={noop}
      canUndo={false}
      status={{ text: true, image: false }}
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
function command(prompt: string, useModel: boolean) {
  fireEvent.change(screen.getByLabelText('Vad vill du göra?'), { target: { value: prompt } });
  click(useModel ? 'Tolka med lokal AI' : 'Visa förslag');
}
it.each([true, false])(
  'clarifies distance and protects colour in both command paths, model button = %s',
  async (model) => {
    render(<Panel />);
    command('Kan du lyfta upp ordet en liten bit?', model);
    expect(screen.getByRole('button', { name: '2 mm' })).toBeTruthy();
    click('5 mm');
    await waitFor(() =>
      expect(update.mock.calls.at(-1)?.[0]?.proposal.p.layers[0].y).toBe(ctx.p.layers[0].y - 5)
    );
    click('Avbryt');
    command('Gör samma nyans som ett hallon på båda hjärtana', model);
    await waitFor(() => expect(update.mock.calls.at(-1)?.[0]?.proposal.p.layers[0].color).toBe('#d51b59'));
    expect(update.mock.calls.at(-1)?.[0]?.proposal.scene.dots.length).toBe(ctx.scene.dots.length);
    expect(apply).not.toHaveBeenCalled();
  }
);
it('asks for both direction and distance when neither is known', async () => {
  render(<Panel />);
  command('Flytta en liten bit', true);
  click('vänster');
  fireEvent.change(screen.getByLabelText('Eget mått (mm)'), { target: { value: '7,5' } });
  click('Prova måttet');
  await waitFor(() =>
    expect(update.mock.calls.at(-1)?.[0]?.proposal.p.layers[0].x).toBe(ctx.p.layers[0].x - 7.5)
  );
  expect(apply).not.toHaveBeenCalled();
});
it('retains the name, chosen source and width while asking for a custom colour', async () => {
  render(<Panel />);
  command('Skriv ”Habibi” med Svala i plommonfärg 160 mm SS6', true);
  fireEvent.change(screen.getByLabelText('Nyans'), { target: { value: '#50244d' } });
  click('Prova färgen');
  await waitFor(() =>
    expect(update.mock.calls.at(-1)?.[0]?.proposal.p.layers.at(-1).letterDesign).toMatchObject({
      source: 'original:script',
      word: 'Habibi',
      color: '#50244d',
      widthOverride: 160,
      ss: 'SS6',
    })
  );
  expect(apply).not.toHaveBeenCalled();
});
it('gives direct minimum-width and manual family choices for Svala', async () => {
  render(<Panel />);
  command('Skriv ”Habibi” med Svala i guld 20 mm SS6', true);
  expect(await screen.findByRole('button', { name: /Prova [\d,]+ mm/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Välj strasstypsnitt själv' })).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
});
it('counts both pockets in the manual editable lettering panel and requires a budget decision', async () => {
  const jeans: Project = {
    ...createProject(),
    layers: [],
    garment: { ...p.garment, model: 'jeans', size: 'XL', side: 'back' },
  };
  const design = editLetters(initialDesign, {
    word: 'Habibi',
    source: 'original:signature',
    ss: 'SS6',
    widthOverride: 100,
    budget: 100,
  });
  const initial = await placeLetters(jeans, undefined, design, await planLetters(design), 'pR');
  const paired = {
    ...initial.project,
    layers: initial.project.layers.map((layer) => ({ ...layer, pair: true })),
  };
  const change = vi.fn(() => true);
  render(<AlphabetPanel id={initial.id} p={paired} change={change} zone="pL" />);
  expect(await screen.findByText('Spegelpar · 95 stenar per ord, 190 totalt.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Uppdatera texten' }).hasAttribute('disabled')).toBe(true);
  click('Tillåt alla 190 stenar');
  click('Uppdatera texten');
  await waitFor(() => expect(change).toHaveBeenCalledOnce());
  const edited = (change.mock.calls[0] as unknown as [Project])[0];
  expect(edited.layers[0].x).toBeGreaterThan(0);
  expect(edited.layers[0].letterDesign?.budget).toEqual(190);
  expect(assemble(edited).dots).toHaveLength(190);
});
it('shows a manual two-side review, cancellation and one explicit size choice', async () => {
  render(<ManualReview {...ctx} locate={noop} review={noop} apply={apply} />);
  click('Granska designen');
  expect(screen.getByText(/^Fram ·/)).toBeTruthy();
  click('Jämför fem varianter');
  await screen.findByText('Tät fyllning');
  click('Avbryt');
  expect(apply).not.toHaveBeenCalled();
  click('SS6 och SS10');
  await screen.findByText('SS10');
  fireEvent.click(screen.getByText('SS10'));
  click('Använd på lagret');
  expect(apply).toHaveBeenCalledOnce();
});
