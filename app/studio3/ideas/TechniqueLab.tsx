import { useMemo, useState, useSyncExternalStore } from 'react';
import { Heart, Plus, Trash2 } from 'lucide-react';
import { fills, holes, nice, shapes, swatches, type Layer } from '../project';
import { renderLayer } from '../scene';
import { Inspect, Preview } from './Preview';
import {
  advice,
  initialTechnique,
  readTechnique,
  suggestTechnique,
  techniqueLayer,
  type FillKey,
  type Technique,
} from './techniques';
import { thumbnailPixels, useSavedStyle } from './StyleProfileView';
import { channels, learnStyle } from './styleProfile';
import { originalFile, type Reference } from './board';
import { dotTechnique } from './dotTechnique';
import { upload } from './pictures';
import c from './ideas.module.css';
import styles from './Techniques.module.css';

export type PlaceTechnique = (layer: Layer) => void;
const key = 'studio3.manual.techniques.v1';
function snapshot() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function listen(fn: () => void) {
  window.addEventListener('storage', fn);
  window.addEventListener(key, fn);
  return () => {
    window.removeEventListener('storage', fn);
    window.removeEventListener(key, fn);
  };
}
function getPresets(raw: string | null): Technique[] {
  if (!raw) return [];
  const values = JSON.parse(raw);
  if (!Array.isArray(values) || values.length > 50) throw Error();
  return values.map(readTechnique);
}

function sample(technique: Technique) {
  const layer = techniqueLayer(technique);
  try {
    const { width, height, local } = renderLayer(layer);
    const dots = local.map((d) => ({ ...d, x: d.x + width / 2, y: d.y + height / 2 }));
    return { layer, item: { name: layer.name, width, height, dots, showColors: true } };
  } catch {
    return { layer, item: { name: layer.name, dots: [] } };
  }
}

export default function Techniques({
  place,
  card,
  remember,
}: {
  place: PlaceTechnique;
  card?: Reference;
  remember?: (value?: Technique) => Promise<void>;
}) {
  const preset = card?.technique ?? initialTechnique;
  const [settings, setSettings] = useState<Technique>(preset);
  const [other, setOther] = useState<FillKey>(preset.style === 'hex' ? 'rings' : 'hex');
  const [right, setRight] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [palette, setPalette] = useState<string[]>([]);
  const [evidence, setEvidence] = useState('');
  const profile = useSavedStyle();
  const raw = useSyncExternalStore(listen, snapshot, () => null);
  const presets = useMemo(() => {
    try {
      return getPresets(raw);
    } catch {
      return null;
    }
  }, [raw]);
  const candidates = useMemo(
    () => [sample(settings), sample({ ...settings, style: other })],
    [settings, other]
  );
  const selected = { ...settings, style: right ? other : settings.style };
  const choice = candidates[Number(right)];
  const ok = !!choice.item.dots.length;
  const [r, g, b] = channels(settings.color);
  const background = r * 0.21 + g * 0.72 + b * 0.07 > 114 ? '#191d34' : '#eeeef5';
  const saved = presets?.findIndex((t) => JSON.stringify(t) === JSON.stringify(selected)) ?? -1;
  function change(next: Partial<Technique>) {
    setSettings((old) => ({ ...old, ...next }));
    setNotice('');
    setError('');
  }
  function compare(style: FillKey) {
    setRight(false);
    if (style === other) setOther(settings.style);
    change({ style });
  }
  async function suggest() {
    if (!card || busy) return;
    setBusy(true);
    setEvidence('');
    setError('');
    try {
      const features = learnStyle([await thumbnailPixels(card.thumbnail)]);
      setPalette(features.palette);
      const picture = await upload(await originalFile(card.id));
      const match = picture.pattern && dotTechnique(picture.pattern.points);
      if (match) {
        compare(match.first);
        setOther(match.second);
        setEvidence(
          nice(match.count, 0) +
            ' prickar · ' +
            match.evidence +
            ' Prova ' +
            fills[match.first] +
            ' eller ' +
            fills[match.second] +
            '. Mått och stenstorlek väljer du själv.'
        );
      } else {
        const style = suggestTechnique([card.name, ...card.tags].join(' '), features);
        compare(style);
        setEvidence('Ingen tydlig prickstruktur. Förslaget bygger på namn, taggar och bildens täthet.');
      }
    } catch {
      setError('Kunde inte läsa färger från bilden. Välj teknik och färg själv.');
    } finally {
      setBusy(false);
    }
  }
  function save(values: Technique[]) {
    setError('');
    setNotice('');
    if (values.length > 50) return setError('Du har sparat 50 tekniker. Ta bort en för att spara fler.');
    try {
      if (snapshot() !== raw) return setError('Listan har ändrats i en annan flik. Försök igen.');
      localStorage.setItem(key, JSON.stringify(values));
      window.dispatchEvent(new Event(key));
      setNotice(
        values.length > (presets?.length ?? 0) ? 'Teknik sparad i den här webbläsaren.' : 'Teknik borttagen.'
      );
    } catch {
      setError('Kunde inte spara här. Kontrollera lokal lagring.');
    }
  }
  async function link(value?: Technique) {
    if (!remember || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await remember(value);
      setNotice(value ? 'Tekniken är kopplad till bilden.' : 'Kopplingen är borttagen.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kopplingen kunde inte sparas.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={c.stack} aria-label="Teknikbibliotek">
      <strong>Jämför stenplaceringar</strong>
      {card ? (
        <button type="button" className={c.secondary} disabled={busy} onClick={() => void suggest()}>
          {busy ? 'Arbetar…' : 'Analysera prickar och färger'}
        </button>
      ) : (
        <p>Prova två fyllningar på samma form. Välj den du vill lägga till som ett redigerbart lager.</p>
      )}
      {evidence && <small role="status">{evidence}</small>}
      {presets && presets.length > 0 && (
        <label>
          Mina tekniker
          <select
            value=""
            onChange={(e) => {
              const chosen = presets[Number(e.target.value)];
              compare(chosen.style);
              change(chosen);
            }}
          >
            <option value="" disabled>
              Öppna sparad teknik
            </option>
            {presets.map((t, i) => (
              <option key={i} value={i}>
                {i + 1}. {shapes[t.shape]} · {fills[t.style]} · {t.width} mm · {t.ss}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={c.cols}>
        <label>
          Form
          <select
            value={settings.shape}
            onChange={(e) => change({ shape: e.target.value as Technique['shape'] })}
          >
            {Object.entries(shapes).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Stenstorlek
          <select value={settings.ss} onChange={(e) => change({ ss: e.target.value })}>
            {Object.keys(holes).map((ss) => (
              <option key={ss}>{ss}</option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.cards}>
        {candidates.map(({ item, layer }, i) => (
          <div key={i} className={c.stack}>
            <select
              aria-label={'Teknik ' + (i ? 'B' : 'A')}
              value={layer.style}
              onChange={(e) => {
                const next = e.target.value as FillKey;
                if (!i) compare(next);
                else {
                  if (next === settings.style) change({ style: other });
                  setOther(next);
                  setRight(true);
                  setNotice('');
                }
              }}
            >
              {Object.entries(fills).map(([k, name]) => (
                <option key={k} value={k}>
                  {k === 'rings'
                    ? 'Ringar'
                    : k === 'infill'
                      ? 'Luckfyllning'
                      : k === 'pave'
                        ? 'Blandat'
                        : name}
                </option>
              ))}
            </select>
            <button
              className={c.chip}
              type="button"
              aria-pressed={!!i === right}
              aria-label={'Välj ' + fills[layer.style as FillKey]}
              onClick={() => {
                setRight(!!i);
                setNotice('');
              }}
            >
              <Preview item={item} small square background={background} />
              <strong>{fills[layer.style as FillKey]}</strong>
              <span>{nice(item.dots.length)} stenar</span>
            </button>
          </div>
        ))}
      </div>
      {ok && <Inspect item={choice.item} original={card?.thumbnail} compact background={background} />}
      <small>{advice[selected.style]}</small>
      <label>
        Bredd · {nice(settings.width)} mm
        <input
          type="range"
          min={30}
          max={160}
          value={settings.width}
          onChange={(e) => change({ width: Number(e.target.value) })}
        />
      </label>
      <label>
        Extra mellanrum · {nice(settings.extra)} mm
        <input
          type="range"
          min={0}
          max={6}
          step={0.1}
          value={settings.extra}
          onChange={(e) => change({ extra: Number(e.target.value) })}
        />
      </label>
      <div className={styles.colors} role="group" aria-label="Teknikens stenfärg">
        {Array.from(new Set([...swatches, ...palette, ...(profile?.palette ?? []), settings.color])).map(
          (color) => (
            <button
              key={color}
              type="button"
              style={{ background: color }}
              aria-label={'Välj stenfärg ' + color}
              aria-pressed={color === settings.color}
              onClick={() => change({ color })}
            />
          )
        )}
      </div>
      {(profile || !!palette.length) && (
        <small>
          Färgraden innehåller också färger från {palette.length ? 'din bild' : 'din stilprofil'}.
        </small>
      )}
      {(settings.style === 'infill' ||
        settings.style === 'pave' ||
        other === 'infill' ||
        other === 'pave') && (
        <label>
          Accent för mindre stenar
          <input type="color" value={settings.accent} onChange={(e) => change({ accent: e.target.value })} />
        </label>
      )}
      {!ok && <small role="alert">Inga stenar ryms. Öka bredden eller välj en mindre sten.</small>}
      <button type="button" className={c.primary} disabled={!ok || busy} onClick={() => place(choice.layer)}>
        <Plus size={15} />
        Lägg formen på plagget
      </button>
      {remember && (
        <>
          <button
            type="button"
            className={c.secondary}
            disabled={!ok || busy}
            onClick={() => void link(selected)}
          >
            {card?.technique ? 'Uppdatera bildens teknik' : 'Koppla tekniken till bilden'}
          </button>
          {card?.technique && (
            <button type="button" className={c.link} disabled={busy} onClick={() => void link()}>
              Ta bort kopplingen
            </button>
          )}
        </>
      )}
      {presets ? (
        <button
          type="button"
          className={c.secondary}
          disabled={!ok || busy}
          onClick={() => save(saved >= 0 ? presets.filter((_, i) => i !== saved) : [selected, ...presets])}
        >
          {saved >= 0 ? (
            <>
              <Trash2 size={15} />
              Ta bort från Mina tekniker
            </>
          ) : (
            <>
              <Heart size={15} />
              Spara i Mina tekniker
            </>
          )}
        </button>
      ) : (
        <small role="alert">Sparade tekniker kunde inte läsas.</small>
      )}
      {notice && <small role="status">{notice}</small>}
      {error && (
        <small role="alert" className={c.alert}>
          {error}
        </small>
      )}
    </section>
  );
}
