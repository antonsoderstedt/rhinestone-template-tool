import { useMemo, useState } from 'react';
import { sizes } from '../../../studio2/atelierRecipes';
import type { Recipe } from './ideas';
import type { Picture } from './pictures';
import { planDots } from './patterns';
import { Apply, Result, type Actions } from './Preview';
import c from './ideas.module.css';

type Pattern = NonNullable<Picture['pattern']>;
export default function PatternConversion({
  picture,
  pattern,
  available,
  ...actions
}: Actions & { picture: Picture; pattern: Pattern }) {
  const [ss, setSs] = useState<Recipe['ss']>('SS6');
  const [scale, setScale] = useState('');
  const measured = picture.correction?.measure?.width;
  const { plans, error } = useMemo(() => {
    try {
      return { plans: planDots(pattern, picture.name, ss, measured) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Välj mindre stenar för att behålla alla prickar.' };
    }
  }, [pattern, picture.name, ss, measured]);
  const sizeControl = (
    <label>
      Stenstorlek
      <select value={ss} onChange={(e) => setSs(e.target.value as Recipe['ss'])}>
        {Object.keys(sizes).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </label>
  );
  if (!plans)
    return (
      <>
        {sizeControl}
        <p role="alert" className={c.alert}>
          {error}
        </p>
      </>
    );
  const plan =
    plans.find((p) => p.id === scale) ??
    plans.find((p) => p.id === 'measured') ??
    plans.find((p) => p.id === 'faithful') ??
    plans.find((p) => p.id === 'exact') ??
    plans[0];
  const { item, id, maxMove } = plan;
  const { width, height } = item;
  const overflow = available && (width > available.width || height > available.height);
  const sheet = Math.max(width, height) > 274.001;
  const mm = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
  return (
    <>
      <div
        className={c.options}
        style={{ gridTemplateColumns: 'repeat(' + (plans.length > 3 ? 2 : plans.length) + ',minmax(0,1fr))' }}
      >
        {plans.map((p) => (
          <button
            className={c.size}
            key={p.id}
            type="button"
            aria-pressed={id === p.id}
            onClick={() => setScale(p.id)}
          >
            <strong>{p.label}</strong>
            <small>
              {Math.round(p.item.width)} × {Math.round(p.item.height)} mm
            </small>
          </button>
        ))}
      </div>
      {measured && !plans.some((p) => p.id === 'measured') && (
        <small className={c.alert}>
          Den uppmätta bredden ger för täta hål eller ett för stort motiv. Välj en annan storlek eller mindre
          stenar.
        </small>
      )}
      <small>
        {id === 'measured'
          ? 'Prickarna följer dina mått för hela bildytan. Storleken nedan gäller enbart stenarna.'
          : id === 'compact'
            ? 'Varje prick flyttas högst ' + mm(Math.ceil(maxMove * 100) / 100) + ' mm för att minska motivet.'
            : id === 'faithful'
              ? 'Närmast bildens typiska prickstorlek. Alla mittpunkter behåller sina inbördes lägen.'
              : id === 'light'
                ? 'Samma prickar i samma mönster. Större avstånd gör motivet luftigare.'
                : 'Minsta storlek som behåller prickarnas inbördes lägen och säkra mellanrum.'}
      </small>
      <Result item={{ ...item, name: 'En sten per prick' }} original={picture.preview} />
      <div className={c.cols}>
        {sizeControl}
        <small>
          Sten Ø {mm(item.displayDiameter)} mm
          <br />
          Skärhål Ø {mm(item.dots[0].d)} mm
        </small>
      </div>
      {(sheet || overflow) && (
        <div className={c.alert}>
          {overflow && (
            <span>
              Motivet ryms inte på vald yta ({available.label}, {Math.round(available.width)} ×{' '}
              {Math.round(available.height)} mm).{' '}
              {actions.pairing
                ? 'Prova ett större plagg.'
                : 'Välj Lägg till på plagget för att se om motivet får plats på en större yta.'}
            </span>
          )}
          {sheet && <span>Du kan behöva dela upp motivet på flera ark.</span>}
        </div>
      )}
      <Apply items={[item]} {...actions} />
    </>
  );
}
