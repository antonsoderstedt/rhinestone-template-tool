/** @vitest-environment jsdom */
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import type { DraftChange } from '../app/studio3/crystal/Crystal';
import { lastDrawing, proposeDrawing } from '../app/studio3/crystal/free/session';
import { resumeSketch } from '../app/studio3/crystal/journal';
import Composer from '../app/studio3/crystal/free/Composer';

const source = createProject();
const p = { ...source, layers: [], garment: { ...source.garment, tone: '#22212c' } };
const original = JSON.stringify(p);
const ctx = { p, id: '', scene: assemble(p) };
const apply = vi.fn();
const update = vi.fn();
const note = vi.fn();
const noop = () => {};
function Panel() {
  const [draft, setDraft] = useState<DraftChange>();
  return (
    <>
      <button onClick={() => draft && setDraft({ ...draft, viewing: 'front' })}>Vänd till fram</button>
      <Composer
        start={{ project: p, prompt: '', auto: false }}
        ctx={ctx}
        status={{ text: false, image: false, vision: false }}
        draft={draft}
        update={(next) => {
          update(next);
          setDraft(next);
        }}
        apply={apply}
        onNote={note}
        onClose={noop}
        onThinking={noop}
      />
    </>
  );
}
const byName = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(byName(name));
const mid = () => update.mock.calls.at(-1)![0] as DraftChange;
const prompt = 'En svart slinga på båda byxbenen';
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(<Panel />);
  fireEvent.change(screen.getByLabelText('Vad ska jag skapa?'), { target: { value: prompt } });
  click('Skapa mönster');
});
afterEach(() => {
  cleanup();
  expect(fetch).not.toHaveBeenCalled();
  expect(JSON.stringify(p)).toBe(original);
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it('låter mig jämföra en korrigering utan att ändra projektet eller tappa en oskickad instruktion', async () => {
  await screen.findByText('Svag kontrast mot tyget');
  const first = mid().proposal!;
  const pending = 'Lägg till en måne';
  const refs = screen.getByText('Referensbilder och stil');
  fireEvent.change(screen.getByLabelText('Vad vill du ändra?'), { target: { value: pending } });
  click('Prova tydligare kontrast');
  const second = mid().proposal!;
  expect(first.p.layers.at(-1)?.color).not.toBe(second.p.layers.at(-1)?.color);
  expect(second.scene.dots.length).toBe(first.scene.dots.length);
  expect(screen.queryByText('Svag kontrast mot tyget')).toBeNull();
  click('Jämför med föregående steg');
  expect(mid().proposal).toBe(first);
  expect(screen.queryByRole('button', { name: 'Använd förslag' })).toBeNull();
  click('Visa senaste förslaget');
  expect(mid().proposal).toBe(second);
  expect(screen.getByText('Referensbilder och stil')).toBe(refs);
  expect((screen.getByLabelText('Vad vill du ändra?') as HTMLTextAreaElement).value).toBe(pending);
  expect(apply).not.toHaveBeenCalled();
  expect(note).toHaveBeenCalledTimes(2);
  click('Använd förslag');
  expect(apply).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledWith(second);
});
it('återtar det förra steget och döljer granskning av ett dolt eller inaktuellt förslag', async () => {
  await screen.findByText('Svag kontrast mot tyget');
  const first = mid().proposal!;
  click('Prova tydligare kontrast');
  click('Jämför med föregående steg');
  click('Återta föregående steg');
  await waitFor(() => expect(mid().proposal?.p).toEqual(first.p));
  expect(screen.queryByRole('button', { name: 'Jämför med föregående steg' })).toBeNull();
  expect(screen.getByText('Svag kontrast mot tyget')).toBeDefined();
  click('Original');
  expect(screen.queryByRole('button', { name: 'Visuell granskning' })).toBeNull();
  click('Förslag');
  expect(byName('Visuell granskning')).toBeDefined();
  fireEvent.change(screen.getByLabelText('Max stenar'), { target: { value: '600' } });
  expect(screen.queryByRole('button', { name: 'Visuell granskning' })).toBeNull();
  expect(screen.queryByText('Svag kontrast mot tyget')).toBeNull();
  expect(apply).not.toHaveBeenCalled();
});
it('visar rätt sida i båda stegen även efter att ett senare förslag har ångrats', async () => {
  await screen.findByText('Svag kontrast mot tyget');
  expect(mid().viewing).toBe('back');
  fireEvent.change(screen.getByLabelText('Sida'), { target: { value: 'front' } });
  click('Uppdatera förslag');
  await waitFor(() => expect(mid().viewing).toBe('front'));
  click('Prova tydligare kontrast');
  click('Ångra steg');
  click('Jämför med föregående steg');
  expect(mid().viewing).toBe('back');
  click('Visa senaste förslaget');
  expect(mid().viewing).toBe('front');
  expect(apply).not.toHaveBeenCalled();
});
it.each([true, false])(
  'behåller framsidan vid godkännande av ett dubbelsidigt förslag, jämförelse %s',
  async (compare) => {
    await screen.findByText('Svag kontrast mot tyget');
    const first = mid().proposal!;
    fireEvent.change(screen.getByLabelText('Sida'), { target: { value: 'both' } });
    click('Uppdatera förslag');
    await screen.findByRole('button', { name: 'Jämför med föregående steg' });
    const both = mid().proposal!;
    click('Vänd till fram');
    if (compare) {
      click('Jämför med föregående steg');
      expect(mid().viewing).toBe('back');
      click('Visa senaste förslaget');
      expect(mid().viewing).toBe('front');
    }
    expect(apply).not.toHaveBeenCalled();
    click('Använd förslag');
    expect(apply).toHaveBeenCalledOnce();
    const [accepted, preview] = apply.mock.calls[0];
    expect(preview).toBe(both);
    expect(accepted.p.garment.side).toBe('front');
    expect(accepted.p.layers).toBe(both.p.layers);
    expect(accepted.id).toBe(both.p.layers.find((l) => l.side === 'front')?.id);
    expect(accepted.scene).toEqual(assemble(accepted.p));
    expect(lastDrawing(both.p)).toBeUndefined();
    expect(lastDrawing(accepted.p)?.source.p.garment.side).toBe('front');
    const saved = resumeSketch(structuredClone(note.mock.calls.at(-1)![0].applied), accepted.p)!;
    expect(proposeDrawing(saved.source, saved.steps[0]).q.p).toEqual(first.p);
    expect(proposeDrawing(saved.source, saved.steps[1]).q.p.layers).toEqual(accepted.p.layers);
  }
);
it('skriver ingen godkänd skiss om projektet avvisar ändringen', async () => {
  await screen.findByText('Svag kontrast mot tyget');
  const project = mid().proposal!.p;
  apply.mockReturnValueOnce(false);
  click('Använd förslag');
  expect(lastDrawing(project)).toBeUndefined();
  expect(note.mock.calls.some(([n]) => n.applied)).toBe(false);
});
