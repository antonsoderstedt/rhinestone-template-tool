import { Lasso, PenLine, SlidersHorizontal } from 'lucide-react';
import { holes } from '../../project';
import { destinations, type Settings } from './brief';
import styles from './Composer.module.css';

type Props = {
  settings: Settings;
  zone?: string;
  set: (s: Settings) => void;
  trace: (mode: 'sketch' | 'lasso') => void;
  disabled: boolean;
  picture: boolean;
};
export default function Options({ settings: s, set, trace, disabled, zone, picture }: Props) {
  function patch(value: Partial<Settings>) {
    set({ ...s, ...value });
  }
  return (
    <details className={styles.fold}>
      <summary>
        <SlidersHorizontal size={15} />
        Placering, stenar och material
      </summary>
      <fieldset disabled={disabled} className={styles.options}>
        <label>
          Placering på plagget
          <select value={s.target} onChange={(e) => patch({ target: e.target.value as Settings['target'] })}>
            {Object.entries(destinations).map(([id, name]) => (
              <option key={id} value={id} disabled={id === 'zone' && !zone}>
                {id === 'zone' && zone ? zone : name}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.row}>
          <label>
            Sida
            <select value={s.side} onChange={(e) => patch({ side: e.target.value as Settings['side'] })}>
              <option value="current">Aktuell sida</option>
              <option value="front">Fram</option>
              <option value="back">Bak</option>
              <option value="both">Fram och bak</option>
            </select>
          </label>
          <label>
            Del av plagget
            <select value={s.hand} onChange={(e) => patch({ hand: e.target.value as Settings['hand'] })}>
              <option value="both">Båda</option>
              <option value="left">Vänster i bild</option>
              <option value="right">Höger i bild</option>
            </select>
          </label>
        </div>
        <div className={styles.row}>
          <button onClick={() => trace('lasso')}>
            <Lasso size={15} />
            Ringa in yta
          </button>
          <button onClick={() => trace('sketch')}>
            <PenLine size={15} />
            Rita linje
          </button>
        </div>
        <p>
          Rita med musen på plagget. En linje styr slingans väg. Du kan också välja ett befintligt penseldrag
          och sedan Längs min linje.
        </p>
        <label>
          Material
          <select
            value={s.material}
            onChange={(e) => patch({ material: e.target.value as Settings['material'] })}
          >
            <option value="stone">Strass</option>
            <option value="hybrid">HTV med strass</option>
            <option value="vinyl">Bara HTV</option>
          </select>
        </label>
        {s.material !== 'stone' && (
          <>
            <label>
              Vinylfärg
              <input type="color" value={s.foil} onChange={(e) => patch({ foil: e.target.value })} />
            </label>
            <p>
              Välj slutna former för vinyl.{' '}
              {s.material === 'hybrid' ? 'Den första slutna formen får en mindre vinyldel.' : ''}
            </p>
          </>
        )}
        <div className={styles.row}>
          <label>
            Ytbredd (mm)
            <input
              type="number"
              placeholder="Auto"
              min={12}
              max={1200}
              value={s.width ?? ''}
              onChange={(e) => patch({ width: e.target.value === '' ? undefined : Number(e.target.value) })}
            />
          </label>
          {s.material !== 'vinyl' && (
            <label>
              Max stenar
              <input
                type="number"
                min={1}
                max={12000}
                value={s.budget || ''}
                onChange={(e) => patch({ budget: Number(e.target.value) })}
              />
            </label>
          )}
        </div>
        {s.material !== 'vinyl' && (
          <>
            <label className={styles.check}>
              <input type="checkbox" checked={s.total} onChange={(e) => patch({ total: e.target.checked })} />
              Räkna även befintliga stenar på båda sidor
            </label>
            <div>
              <strong>Stenstorlek</strong>
              <div className={styles.sizes}>
                {Object.keys(holes).map((ss) => (
                  <button
                    key={ss}
                    aria-pressed={s.sizes.includes(ss)}
                    onClick={() =>
                      patch({
                        sizes: s.sizes.includes(ss)
                          ? s.sizes.length > 1
                            ? s.sizes.filter((x) => x !== ss)
                            : [ss]
                          : [...s.sizes, ss],
                      })
                    }
                  >
                    {ss}
                  </button>
                ))}
              </div>
              <p>Markera flera för en blandning.</p>
            </div>
            {!picture && (
              <>
                <label>
                  Täthet · {Math.round(s.density * 100)} %
                  <input
                    type="range"
                    min=".35"
                    max="1.8"
                    step=".05"
                    value={s.density}
                    onChange={(e) => patch({ density: +e.target.value })}
                  />
                </label>
                <label>
                  Toning för slingor och fält
                  <select
                    value={s.fade}
                    onChange={(e) => patch({ fade: e.target.value as Settings['fade'] })}
                  >
                    <option value="none">Jämn täthet</option>
                    <option value="up">Glesare uppåt</option>
                    <option value="down">Glesare nedåt</option>
                    <option value="radial">Glesare utåt</option>
                  </select>
                </label>
              </>
            )}
          </>
        )}
        <label className={styles.check}>
          <input type="checkbox" checked={s.asym} onChange={(e) => patch({ asym: e.target.checked })} />
          Variera mönstret på höger sida
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={s.protect} onChange={(e) => patch({ protect: e.target.checked })} />
          Skydda sömmar och fickor
        </label>
        <p>Skyddet utgår från uppskattade plaggmått. Fickor du valt som placering får dekoreras.</p>
      </fieldset>
    </details>
  );
}
