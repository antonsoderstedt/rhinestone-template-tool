import { useDeferredValue, useMemo, useState } from 'react';
import Image from 'next/image';
import { sizes } from '../../../studio2/atelierRecipes';
import { rasterItem, type Recipe, type ImageSettings } from './ideas';
import type { Picture } from './pictures';
import PatternConversion from './PatternConversion';
import { Apply, Result, type Actions } from './Preview';
import { assess, recommend } from './recommend';
import c from './ideas.module.css';

const modes = {
  detail: ['Detaljer', 'Följ även små linjer och ljusa mellanrum. Passar ansikten och tunna sömmar.'],
  fill: ['Fylld', 'Täck färgytor med täta rader. Passar kraftiga silhuetter.'],
  contour: ['Kontur', 'Följ linjer runt former och öppningar. Passar enkla teckningar.'],
};
const thresholds = (invert: boolean) =>
  invert ? 'Höj värdet för att bara ta med de ljusaste partierna.' : 'Höj värdet för att få med ljusare linjer.';
type Props = Actions & { picture: Picture & { settings?: ImageSettings }; generated: boolean; source?: Picture };
export default function Conversion(props: Props) {
  const { picture } = props;
  const [keep, setKeep] = useState(!!picture.pattern);
  return (
    <>
      {picture.pattern && (
        <div className={c.cols}>
          <button type="button" className={c.chip} aria-pressed={keep} onClick={() => setKeep(true)}>
            Befintliga prickar
          </button>
          <button type="button" className={c.chip} aria-pressed={!keep} onClick={() => setKeep(false)}>
            Tolka om bilden
          </button>
        </div>
      )}
      {keep && picture.pattern ? (
        <PatternConversion pattern={picture.pattern} {...props} />
      ) : (
        <RasterConversion {...props} />
      )}
    </>
  );
}
function RasterConversion({ picture, generated, source, available, ...actions }: Props) {
  const [threshold, setThreshold] = useState(165);
  const [invert, setInvert] = useState(!!picture.pattern?.inverted);
  const [mode, setMode] = useState<keyof typeof modes>('detail');
  const [budget, setBudget] = useState(picture.settings?.budget);
  const [ss, setSs] = useState<Recipe['ss']>(picture.settings?.ss ?? 'SS6');
  const level = useDeferredValue(threshold);
  const info = useMemo(() => assess(picture.image, level, invert), [picture, level, invert]);
  const rec = recommend(info, ss, available);
  const [value, setWidth] = useState(String(picture.settings?.width ?? rec.suggested));
  const { item, error } = useMemo(() => {
    try {
      const item = rasterItem(
        picture.image,
        picture.name,
        Number(value),
        ss,
        level,
        invert,
        mode === 'detail' ? 'detail' : mode === 'contour',
        budget,
      );
      return { item: { ...item, ss } };
    } catch (e) {
      return {
        error:
          e instanceof Error && !e.message.startsWith('createRaster')
            ? e.message
            : 'Välj större stenar eller minska bredden.',
      };
    }
  }, [picture, value, ss, level, invert, mode, budget]);
  const overflow =
    available && item && ((item.width ?? 0) > available.width || (item.height ?? 0) > available.height);
  const sheet = item && Math.max(item.width ?? 0, item.height ?? 0) > 274;
  const fits = rec.fit !== undefined && rec.fit >= 40;
  function dimensions(mm: number) {
    return mm + ' × ' + Math.round(mm / info.aspect) + ' mm';
  }
  const sizesToTry = [
    ...(fits && available ? [{ label: available.label, mm: rec.fit! }] : []),
    { label: 'Ett ark', mm: rec.sheet },
    { label: 'Större motiv', mm: rec.large },
  ].filter(({ mm }) => mm >= 40);
  return (
    <>
      {generated && (
        <div className={source ? c.cols : c.stack}>
          {source && (
            <div className={c.stack}>
              <small>Din referens</small>
              <Image
                alt="Referensbild"
                className={c.art}
                unoptimized
                src={source.preview}
                width={150}
                height={124}
              />
            </div>
          )}
          <div className={c.stack}>
            <small>Ny AI-bild</small>
            <Image
              unoptimized
              className={c.art}
              alt="Ny AI-bild"
              src={picture.preview}
              width={150}
              height={124}
            />
          </div>
        </div>
      )}
      <div className={c.stack}>
        <div className={c.options}>
          {(Object.keys(modes) as (keyof typeof modes)[]).map((m) => (
            <button key={m} className={c.chip} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
              {modes[m][0]}
            </button>
          ))}
        </div>
        <small>{modes[mode][1]}</small>
      </div>
      <div className={c.stack}>
        <div className={c.row}>
          <strong>Lokal bildanalys</strong>
          <button type="button" className={c.link} onClick={() => setWidth(String(rec.suggested))}>
            Använd {rec.suggested} mm
          </button>
        </div>
        {rec.fine && (
          <small>Tunna linjer kan försvinna. Välj Detaljer och SS6 eller jämför ett större motiv.</small>
        )}
        <div
          className={c.options}
          style={{ gridTemplateColumns: 'repeat(' + sizesToTry.length + ',minmax(0,1fr))' }}
        >
          {sizesToTry.map(({ label, mm }) => (
            <button
              className={c.size}
              key={label}
              type="button"
              aria-pressed={Number(value) === mm}
              onClick={() => setWidth(String(mm))}
            >
              <strong>{label}</strong>
              <small>{dimensions(mm)}</small>
            </button>
          ))}
        </div>
      </div>
      <div className={c.cols}>
        <label>
          Bildbredd (mm)
          <input
            type="number"
            value={value}
            min={40}
            max={rec.maxWidth}
            onChange={(e) => setWidth(e.target.value)}
          />
        </label>
        <label>
          Stenstorlek
          <select value={ss} onChange={(e) => setSs(e.target.value as Recipe['ss'])}>
            {Object.keys(sizes).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      </div>
      <div className={c.stack}>
        <label>
          Tröskelvärde · {threshold}
          <input
            type="range"
            min={1}
            max={254}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </label>
        <small>{thresholds(invert)}</small>
        <label className={c.check}>
          <input type="checkbox" checked={invert} onChange={() => setInvert(!invert)} />
          Invertera · välj ljusa partier
        </label>
      </div>
      {budget && (
        <button className={c.chip} type="button" onClick={() => setBudget(undefined)}>
          Ta bort gränsen på {budget.toLocaleString('sv-SE')} stenar
        </button>
      )}
      {level !== threshold ? (
        <small role="status">Uppdaterar…</small>
      ) : item ? (
        <>
          <Result item={{ ...item, name: 'Strassförslag' }} original={picture.preview} />
          {overflow && (
            <div className={c.alert}>
              Motivet ryms inte på vald yta ({available.label}, {Math.round(available.width)} ×{' '}
              {Math.round(available.height)} mm).
              {fits && (
                <button className={c.secondary} type="button" onClick={() => setWidth(String(rec.fit))}>
                  Anpassa till placeringen
                </button>
              )}
            </div>
          )}
          <small>
            {sheet ? 'Kan behöva delas upp på flera ark. ' : ''}Måtten visar stenarnas yta. Du får ett eget
            strasslager.
          </small>
          <Apply {...actions} items={[item]} />
        </>
      ) : (
        <p role="alert" className={c.alert}>
          {error}
        </p>
      )}
    </>
  );
}
