import { useMemo, useState } from 'react';
import { Bookmark, Check, Plus, X } from 'lucide-react';
import { useSavedStyle } from '../ideas/StyleProfileView';
import { swatches, type Layer } from '../project';
import { layerTaste, sanitizeTaste, tasteLimit, useTaste, writeTaste, type Taste } from './styleMemory';
import c from './StyleMemory.module.css';

const blank: Taste = { words: '', palette: [] };
type Props = {
  layer?: Layer;
  suggestion?: Taste;
  onClose: () => void;
};

export default function StyleMemory({ layer, suggestion, onClose }: Props) {
  const memory = useTaste();
  const profile = useSavedStyle();
  const fromLayer = useMemo(() => layer && layerTaste(layer), [layer]);
  const reference = sanitizeTaste(suggestion);
  const [draft, setDraft] = useState<Taste>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const value = draft ?? reference ?? memory ?? profile ?? fromLayer ?? blank;
  const update = (next: Taste) => {
    setNotice('');
    setError('');
    setDraft(next);
  };
  function save(next: Taste | null) {
    setNotice('');
    try {
      writeTaste(next);
      update(sanitizeTaste(next) ?? blank);
      setNotice(next ? 'Sparat. Crystal använder stilen i nya förslag.' : 'Stilminnet är raderat.');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const source = (label: string, candidate?: Taste | null) =>
    candidate && (
      <button
        type="button"
        aria-pressed={candidate.words === value.words && candidate.palette.join() === value.palette.join()}
        onClick={() => update(candidate)}
      >
        {label}
      </button>
    );
  return (
    <section className={c.panel} aria-label="Crystals stilminne">
      <div className={c.row}>
        <h3>
          <Bookmark size={16} /> {reference ? 'Mitt stilminne' : 'Din designstil'}
        </h3>
        <button type="button" className={c.link} aria-label="Stäng stilminnet" onClick={onClose}>
          <X size={17} />
        </button>
      </div>
      <p>
        Crystal tar hänsyn till din stil när du granskar en design. Nya AI-bilder får dina stilord och
        plaggförslag får dina färger.
      </p>
      <div className={c.sources} role="group" aria-label="Hämta stil från">
        {source('Referensbild', reference)}
        {source('Valt lager', fromLayer)}
        {source('Inspiration', profile)}
        {source('Sparad stil', memory)}
        {source('Börja tomt', blank)}
      </div>
      <label className={c.words}>
        Mina stilord
        <textarea
          rows={3}
          maxLength={tasteLimit}
          placeholder="Soft pink, fine outlines, tiny stars…"
          value={value.words}
          onChange={(e) => update({ ...value, words: e.target.value })}
        />
      </label>
      <small>Engelska fungerar oftast bäst. Stilorden läggs till efter eventuell översättning.</small>
      <div className={c.colors} role="group" aria-label="Färger för plaggförslag">
        {value.palette.map((hex, i) => (
          <div key={i} className={c.swatch}>
            <input
              type="color"
              aria-label={'Färg ' + (i + 1)}
              value={hex}
              title={hex}
              onChange={(e) =>
                update({ ...value, palette: value.palette.map((v, j) => (i === j ? e.target.value : v)) })
              }
            />
            <button
              type="button"
              aria-label={'Ta bort färg ' + (i + 1)}
              onClick={() => update({ ...value, palette: value.palette.filter((_, j) => i !== j) })}
            >
              <X size={13} />
            </button>
          </div>
        ))}
        {value.palette.length < 5 && (
          <button
            type="button"
            className={c.link}
            aria-label="Lägg till färg"
            onClick={() => {
              const next = swatches.find((hex) => !value.palette.includes(hex))!;
              update({ ...value, palette: [...value.palette, next] });
            }}
          >
            <Plus size={14} /> Färg
          </button>
        )}
      </div>
      <small>
        Stilminnet sparar bara ord och färger i den här webbläsaren. Inspiration har en egen stilprofil.
      </small>
      <button className={c.save} type="button" disabled={!sanitizeTaste(value)} onClick={() => save(value)}>
        <Check size={15} /> {memory ? 'Uppdatera stilminnet' : 'Kom ihåg för nya förslag'}
      </button>
      {memory && (
        <button className={c.link} type="button" onClick={() => save(null)}>
          Glöm Crystals stilminne
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
