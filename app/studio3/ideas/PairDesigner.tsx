import { useMemo, useState } from 'react';
import Image from 'next/image';
import { ArrowRightLeft, Plus } from 'lucide-react';
import type { IdeaItem } from './ideas';
import type { Picture } from './pictures';
import { compose, resizeOffer, type Layout, type Reflow } from './composition';
import { Result, type Actions } from './Preview';
import c from './ideas.module.css';

export type Staged = { item: IdeaItem; picture: Picture; reflow?: Reflow; layout?: Layout; widthInput?: string };
type Props = Actions & {
  pair: Staged[];
  blend?: (staged: Staged[]) => void;
  cancel: () => void;
  keep: (item: Staged, replaceSlot: 1 | 2) => void;
};
const inputs = (values: (number | undefined)[]) => values.map((n) => String(n ?? ''));
const sheet = { width: 274, height: 274 };
export default function PairDesigner({ pair, blend, onApply, available, cancel, keep }: Props) {
  const [layout, setLayout] = useState<Layout>(pair[0]?.layout ?? 'row');
  const [reverse, setReverse] = useState(false);
  const original = inputs(pair.map((part) => part.reflow?.width));
  const [values, setValues] = useState(() => pair.map((p, i) => p.widthInput ?? original[i]));
  const reviewed = pair.map((part, i) => ({ ...part, layout, widthInput: values[i] }));
  const current = useMemo(() => {
    try {
      const widths = pair.map(({ reflow }, i) => (reflow ? Number(values[i].replace(',', '.')) : undefined));
      const items = pair.map(({ reflow, item }, i) =>
        reflow && widths[i] !== reflow.width ? reflow.sample(widths[i]!) : item,
      );
      const result = compose(items[reverse ? 1 : 0], items[reverse ? 0 : 1], layout);
      return {
        items,
        result,
        fit: available && resizeOffer(items, widths, layout, available),
        page: resizeOffer(items, widths, layout, sheet),
      };
    } catch (e) {
      return {
        error:
          e instanceof Error && !e.message.startsWith('createRaster')
            ? e.message
            : 'Minska bildbredden eller välj ett annat motiv.',
      };
    }
  }, [pair, layout, values, reverse, available]);
  const { items, result, fit, page, error } = current;
  const box = result?.preview;
  const overflow = box && available && (box.width > available.width || box.height > available.height);
  return (
    <>
      <div className={c.row}>
        <strong>Två separata motiv</strong>
        <button type="button" className={c.link} onClick={cancel}>
          Avbryt bildpar
        </button>
      </div>
      <div className={c.cols}>
        <button type="button" className={c.chip} aria-pressed={layout === 'row'} onClick={() => setLayout('row')}>
          Bredvid varandra
        </button>
        <button
          type="button"
          className={c.chip}
          aria-pressed={layout === 'stack'}
          onClick={() => setLayout('stack')}
        >
          Ovanför varandra
        </button>
      </div>
      <div className={c.row}>
        <small>10 mm mellan motiven</small>
        <button type="button" className={c.link} onClick={() => setReverse(!reverse)}>
          <ArrowRightLeft size={14} />
          Byt ordning
        </button>
      </div>
      {box && <Result item={box} />}
      {blend && (
        <button type="button" className={c.link} onClick={() => blend(reverse ? reviewed.reverse() : reviewed)}>
          Blanda till en ny AI-bild
        </button>
      )}
      <div className={c.cols}>
        {(reverse ? [1, 0] : [0, 1]).map((index, i) => {
          const part = pair[index];
          return (
            <div key={index} className={c.stack}>
              <Image
                className={c.art}
                style={{ height: 64 }}
                unoptimized
                src={part.picture.preview}
                width={120}
                height={64}
                alt={part.picture.name}
              />
              {part.reflow ? (
                <label>
                  Bildbredd {i + 1} (mm)
                  <input
                    inputMode="decimal"
                    value={values[index]}
                    onChange={(e) => setValues(values.map((v, j) => (j === index ? e.target.value : v)))}
                  />
                </label>
              ) : (
                <small>Prickarnas lägen är låsta</small>
              )}
              {items && (
                <small>
                  {items[index].dots?.length.toLocaleString('sv-SE')} stenar · {items[index].ss}
                </small>
              )}
              <button type="button" className={c.chip} onClick={() => keep(reviewed[1 - index], i === 0 ? 1 : 2)}>
                Byt bild {i + 1}
              </button>
            </div>
          );
        })}
      </div>
      {error && (
        <div className={c.alert} role="alert">
          {error}
        </div>
      )}
      {overflow && (
        <div className={c.alert}>
          Paret är större än {available.label} ({Math.round(available.width)} × {Math.round(available.height)}{' '}
          mm). Studion söker plats på plagget. Om det inte ryms kan du minska bilderna eller välja ett större
          plagg.
          {fit && (
            <button type="button" className={c.secondary} onClick={() => setValues(inputs(fit))}>
              Prova storlek för {available.label}
            </button>
          )}
        </div>
      )}
      {page && (
        <button className={c.secondary} type="button" onClick={() => setValues(inputs(page))}>
          Prova storlek för ett ark
        </button>
      )}
      {values.some((v, i) => v !== original[i]) && (
        <button type="button" className={c.link} onClick={() => setValues(original)}>
          Återställ storlekar
        </button>
      )}
      <small>
        Måtten i förslaget gäller stenarna. Bildbredden inkluderar tomma kanter. Kontrollera detaljerna när du
        ändrar storlek. Du kan flytta lagren var för sig.
      </small>
      {result && (
        <button type="button" className={c.primary} onClick={() => onApply(result.items, 'add')}>
          <Plus size={16} />
          Lägg till båda lagren
        </button>
      )}
    </>
  );
}
