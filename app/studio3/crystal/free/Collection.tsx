'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Layers } from 'lucide-react';
import type { Side } from '../../export';
import { nice } from '../../project';
import { download } from '../../storage';
import type { Plan } from './brief';
import { clothingSizes, garments, makeSeries, type GarmentId } from './series';
import c from './Collection.module.css';

type Props = { plan: Plan; disabled: boolean; side?: Side };
type Notice = {
  source: Plan;
  side: Side;
  signal: AbortSignal;
  text: string;
  busy?: boolean;
  error?: boolean;
  omissions?: string[];
};
const choices = Object.keys(garments) as GarmentId[];

export default function Collection({
  plan,
  disabled,
  side = plan.settings.side === 'back' ? 'back' : 'front',
}: Props) {
  const [models, select] = useState<GarmentId[]>(['jeans', 'hoodie', 'tote']);
  const [size, resize] = useState('M');
  const [notice, notify] = useState<Notice>();
  const active =
    notice?.source === plan && notice.side === side && !notice.signal.aborted ? notice : undefined;
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), [plan, side, disabled]);

  async function save() {
    if (disabled || active?.busy || !models.length) return;
    const controller = new AbortController();
    running.current = controller;
    const current = { source: plan, side, signal: controller.signal };
    try {
      const result = await makeSeries(plan, { models, side, size }, controller.signal, (label) =>
        notify({ ...current, busy: true, text: 'Kontrollerar ' + label + ' …' })
      );
      controller.signal.throwIfAborted();
      download(result.data, 'application/zip', 'Crystal-kollektion.zip');
      const stones = result.stones ? ' · ' + nice(result.stones, 0) + ' stenar totalt' : '';
      notify({
        ...current,
        text: result.projects + ' projekt i zip-filen' + stones + '.',
        omissions: result.omissions,
      });
    } catch (reason) {
      if (!controller.signal.aborted) {
        const text = reason instanceof Error ? reason.message : 'Kunde inte skapa kollektionen.';
        notify({ ...current, error: true, text });
      }
    } finally {
      if (running.current === controller) running.current = null;
    }
  }

  return (
    <details
      className={c.panel}
      onToggle={(e) => {
        if (!e.currentTarget.open && running.current) {
          running.current.abort();
          notify(undefined);
        }
      }}
    >
      <summary>
        <Layers size={15} aria-hidden />
        Skapa matchande plagg
        <ChevronDown size={15} aria-hidden />
      </summary>
      <div className={c.body}>
        <p>
          Skissen anpassas till {side === 'back' ? 'baksidan' : 'framsidan'} på varje nytt plagg. Placering
          och bredd räknas om utan din markering eller hjälplinje.
          {plan.accents &&
            ' Separata färger för vänster och höger följer med till jeans. Övriga plagg får grundpaletten.'}
        </p>
        <fieldset disabled={disabled || active?.busy} onChange={() => notify(undefined)}>
          <legend>Välj plagg</legend>
          <div className={c.grid}>
            {choices.map((id) => (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={models.includes(id)}
                  onChange={(e) =>
                    select(
                      e.target.checked ? [...models, id] : models.filter((candidate) => candidate !== id)
                    )
                  }
                />
                {garments[id]}
              </label>
            ))}
          </div>
          {models.some((id) => id !== 'cap' && id !== 'tote') && (
            <label className={c.size}>
              Klädstorlek
              <select value={size} onChange={(e) => resize(e.target.value)}>
                {clothingSizes.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          )}
        </fieldset>
        <small>
          Ett redigerbart projekt per plagg. Mät före skärning.
          {plan.settings.material !== 'vinyl' &&
            ' Högst ' + nice(plan.settings.budget, 0) + ' stenar per plagg.'}
        </small>
        {active?.busy ? (
          <button
            type="button"
            onClick={() => {
              running.current?.abort();
              notify(undefined);
            }}
          >
            Avbryt kollektion
          </button>
        ) : (
          <button type="button" disabled={disabled || !models.length} onClick={save}>
            <Download size={15} aria-hidden />
            Hämta kollektion (zip)
          </button>
        )}
        {active && <p role={active.error ? 'alert' : 'status'}>{active.text}</p>}
        {!!active?.omissions?.length && (
          <p role="alert">
            Dessa delar fick inte plats. Granska projekten före skärning. {active.omissions.join('. ')}
          </p>
        )}
      </div>
    </details>
  );
}
