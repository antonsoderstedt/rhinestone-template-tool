'use client';

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  Check,
  Gem,
  ImagePlus,
  ImageUp,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { kinds, sizes, styles, typeRequest } from '../../../studio2/atelierRecipes';
import { makeText } from '../lettering';
import { renderLayer } from '../scene';
import {
  base,
  exact,
  imageHint,
  imageSettings,
  localCall,
  plan,
  variants,
  type IdeaItem,
  type ImageSettings,
} from './ideas';
import { generate, upload, type Picture } from './pictures';
import { Apply, Preview, Result, type Actions, type Props } from './Preview';
import Conversion from './Conversion';
import Library from './Library';
import c from './ideas.module.css';

export type { IdeaItem, Recipe } from './ideas';

const choices = {
  motif: { title: 'Strassmotiv', hint: 'Redigerbara former', icon: Gem },
  text: { title: 'Exakt text', hint: 'Namn och ord', icon: Type },
  image: { title: 'Fri AI-bild', hint: 'Rita något nytt', icon: ImagePlus },
  reference: { title: 'Egen bild', hint: 'Från foto till strass', icon: ImageUp },
};
type Mode = keyof typeof choices;
const prompts = ['Två fjärilar på bakfickorna', 'Ett hjärta med texten ”Luna”', 'Byt stjärnor mot hjärtan'];
const types = {
  stencil: 'Silhuett · fyllda former',
  line: 'Linjer · öppen kontur',
  engraving: 'Gravyr · små detaljer',
  patch: 'Märke · tydliga kanter',
  free: 'Fri stil · inga tillägg',
};
const failure = (error: unknown) => (error instanceof Error ? error.message : 'Försök igen.');
type Suggestion = { items: IdeaItem[]; shown: IdeaItem[] }[];

async function preview(items: IdeaItem[]): Promise<Suggestion> {
  const shown = await Promise.all(
    items.map(async (item) => {
      if (!item.text) return item;
      const layer = await makeText(item.text, item.width, undefined, 0, item.ss);
      const { local, width, height } = renderLayer(layer);
      if (!local.length) throw Error('Bokstäverna blir för små. Öka bredden eller välj mindre stenar.');
      return {
        ...item,
        width,
        height,
        dots: local.map((p) => ({ ...p, x: p.x + width / 2, y: p.y + height / 2 })),
      };
    })
  );
  return variants(items).map((option) => ({
    items: option,
    shown: option.map((item, i) => (item.text ? shown[i] : item)),
  }));
}
function Proposals({ options, ...actions }: Actions & { options: Suggestion }) {
  const [index, setIndex] = useState(0);
  const choice = options[index] ?? options[0];
  return (
    <>
      {options.length > 1 && (
        <div className={c.options}>
          {options.map((option, i) => (
            <button
              className={c.variant}
              type="button"
              key={i}
              aria-pressed={index === i}
              onClick={() => setIndex(i)}
            >
              <Preview item={option.shown.find((item) => item.recipe)!} small />
              Variant {i + 1}
            </button>
          ))}
        </div>
      )}
      {choice.shown.map((item, i) => (
        <Result item={item} key={i} />
      ))}
      {choice.items.some((i) => i.text) && (
        <small>Texten är ett eget lager. Du kan ändra typsnitt och byta till vinyl på plagget.</small>
      )}
      <Apply items={choice.items} {...actions} />
    </>
  );
}
function Create({
  initialMode = 'motif',
  menuRequest,
  selectedRecipe,
  onModeChange,
  ...actions
}: Omit<Props, 'mode'>) {
  const [mode, setMode] = useState<Mode>(menuRequest?.mode ?? initialMode);
  const [idea, setIdea] = useState('');
  const [word, setWord] = useState('');
  const [width, setWidth] = useState('160');
  const [ss, setSs] = useState('SS6');
  const [description, setDescription] = useState('');
  const [strength, setStrength] = useState(55);
  const [render, setRender] = useState('stencil');
  const [useAI, setUseAI] = useState(false);
  const [translate, setTranslate] = useState(true);
  const [status, setStatus] = useState<{ text: boolean; image: boolean } | null>(null);
  const [probe, setProbe] = useState(0);
  const [source, setSource] = useState<Picture>();
  const [picture, setPicture] = useState<Picture & { settings?: ImageSettings }>();
  const [options, setOptions] = useState<Suggestion>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [translation, setTranslation] = useState('');
  const active = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const proposal = useRef<HTMLDivElement>(null);
  const imageMode = mode === 'image',
    direct = mode === 'reference',
    motif = mode === 'motif';
  const hasResult = !!(options.length || picture);

  useEffect(() => {
    const ctrl = new AbortController();
    localCall('status', ctrl.signal)
      .then((answer) => {
        if (!ctrl.signal.aborted) setStatus({ text: answer.text === true, image: answer.image === true });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setStatus({ text: false, image: false });
      });
    return () => ctrl.abort();
  }, [probe]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (hasResult || error) proposal.current?.scrollIntoView?.({ block: 'nearest' });
  }, [hasResult, error]);
  function reset() {
    active.current?.abort();
    active.current = null;
    setBusy('');
    setError('');
    setPicture(undefined);
    setTranslation('');
    setOptions([]);
  }
  function choose(next: Mode) {
    if (next !== mode) {
      reset();
      setMode(next);
      onModeChange?.(next);
    }
  }
  const handleMenu = useEffectEvent((next: Mode) => choose(next));
  const requested = menuRequest?.mode;
  useEffect(() => {
    if (!requested) return;
    const frame = requestAnimationFrame(() => handleMenu(requested));
    return () => cancelAnimationFrame(frame);
  }, [requested, menuRequest?.version]);
  function run(label: string, task: (signal: AbortSignal) => Promise<void>) {
    reset();
    const ctrl = new AbortController();
    active.current = ctrl;
    setBusy(label);
    task(ctrl.signal)
      .catch((e) => {
        if (!ctrl.signal.aborted)
          setError(
            e instanceof TypeError
              ? 'Kunde inte läsa lokala resurser. Kontrollera studion och försök igen.'
              : failure(e)
          );
      })
      .finally(() => {
        if (active.current === ctrl) {
          active.current = null;
          setBusy('');
        }
      });
  }
  function read(file?: File) {
    if (!file) return;
    if (!imageMode) choose('reference');
    setSource(undefined);
    run('Läser din bild…', async (signal) => {
      const data = await upload(file);
      if (!signal.aborted) setSource(data);
    });
  }
  function change(value: string) {
    reset();
    if (imageMode) setDescription(value);
    else setIdea(value);
  }
  function simplify() {
    choose('image');
    setTranslate(false);
    setStrength(30);
    setRender('line');
    setDescription(
      'Preserve the exact pose, proportions, expression and distinctive details of the reference. Simplify the background to plain white, separate fine marks and use clean bold black outlines.'
    );
  }
  function generateResult() {
    if (direct) {
      setPicture(source);
      return;
    }
    if (imageMode) {
      run('Draw Things ritar på din dator…', async (signal) => {
        let prompt = description.trim();
        const settings = imageSettings(prompt);
        if (translate && status?.text) {
          setBusy('Ollama översätter beskrivningen…');
          const response = await localCall('text', signal, { prompt, imageOnly: true, recipe: base });
          signal.throwIfAborted();
          if (!response.imagePrompt?.trim()) throw Error('Kunde inte översätta. Prova utan översättning.');
          prompt = response.imagePrompt;
          setTranslation(prompt);
          setBusy('Draw Things ritar på din dator…');
        }
        const art = await generate(signal, prompt, render, strength, source);
        if (!signal.aborted) setPicture({ ...art, settings });
      });
      return;
    }
    run('Placerar stenar…', async (signal) => {
      let items = motif ? plan(idea, actions.selected, {}, selectedRecipe) : [exact(word, Number(width), ss)];
      if (motif && useAI && status?.text && items.some((i) => i.recipe)) {
        setBusy('Ollama föreslår stil och detaljer…');
        const response = await localCall('text', signal, {
          prompt: idea,
          recipe: items.find((i) => i.recipe)?.recipe,
        });
        signal.throwIfAborted();
        if (!response.recipe || !Object.hasOwn(kinds, response.recipe.kind))
          throw Error('Inget stilförslag. Avmarkera AI och prova igen.');
        items = plan(idea, actions.selected, response.recipe, selectedRecipe);
      }
      const result = await preview(items);
      if (!signal.aborted) setOptions(result);
    });
  }
  const canStart = imageMode
    ? status?.image && description.trim()
    : direct
      ? source
      : motif
        ? idea.trim()
        : word.trim();
  const action = imageMode
    ? source
      ? 'Skapa ny AI-bild från min bild'
      : 'Skapa AI-bild och strassförslag'
    : direct
      ? 'Gör om min bild till strass'
      : motif
        ? 'Skapa strassförslag'
        : 'Visa texten i strass';
  const needsText = imageMode && typeRequest(description);
  const retry = (
    <button
      type="button"
      className={c.chip}
      onClick={() => {
        setStatus(null);
        setProbe((n) => n + 1);
      }}
    >
      <RefreshCw size={13} />
      Kontrollera igen
    </button>
  );
  let body: ReactNode;
  if (motif)
    body = (
      <>
        <p>Beskriv en av 12 former. Du får redigerbara strasslager direkt, även utan AI.</p>
        <label>
          Din idé
          <textarea
            rows={3}
            value={idea}
            maxLength={600}
            placeholder="T.ex. en rosa fjäril, 10 cm"
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <div className={c.examples}>
          {prompts.map((p) => (
            <button key={p} type="button" className={c.chip} onClick={() => change(p)}>
              {p}
            </button>
          ))}
        </div>
        <details>
          <summary>Välj ny form eller ändra stil</summary>
          <div className={c.examples}>
            {[...Object.values(kinds), ...Object.values(styles).filter((s) => s !== 'Ingen')].map((v) => (
              <button
                type="button"
                className={c.chip}
                key={v}
                onClick={() =>
                  change(
                    Object.values(kinds).includes(v)
                      ? v
                      : (
                          idea
                            .trim()
                            .replace(/(?:y2k|tribal|coquette|gotisk|minimalistisk)/gi, '')
                            .trim() +
                          ' ' +
                          v
                        )
                          .trim()
                          .slice(0, 600)
                  )
                }
              >
                {v}
              </button>
            ))}
          </div>
          <small>Skriv ”och” mellan två motiv. Lägg till ”med texten Luna” för ett eget textlager.</small>
        </details>
        {status?.text ? (
          <label className={c.check}>
            <input
              type="checkbox"
              checked={useAI}
              onChange={(e) => {
                reset();
                setUseAI(e.target.checked);
              }}
            />
            Låt lokal AI föreslå stil och detaljer
          </label>
        ) : (
          status && <small>Ollama är avstängt. Former och text fungerar ändå.</small>
        )}
      </>
    );
  else if (mode === 'text')
    body = (
      <>
        <p>Skriv exakt det som ska stå på plagget. Du får fet, redigerbar strasstext utan AI.</p>
        <label>
          Text på plagget
          <input
            type="text"
            value={word}
            maxLength={64}
            placeholder="Habibi"
            onChange={(e) => {
              reset();
              setWord(e.target.value);
            }}
          />
        </label>
        <div className={c.cols}>
          <label>
            Bredd (mm)
            <input
              type="number"
              min={10}
              max={1200}
              value={width}
              onChange={(e) => {
                reset();
                setWidth(e.target.value);
              }}
            />
          </label>
          <label>
            Stenstorlek
            <select
              value={ss}
              onChange={(e) => {
                reset();
                setSs(e.target.value);
              }}
            >
              {Object.keys(sizes).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <small>Om bokstäver försvinner, öka bredden eller välj SS6.</small>
      </>
    );
  else
    body = (
      <>
        <p>
          {direct
            ? 'Gör prickar, konturer eller fyllda ytor till strass. Behåll bildens proportioner utan AI.'
            : 'Draw Things ritar en ny bild på din dator. Du får se både bilden och strassförslaget.'}
        </p>
        <input
          type="file"
          ref={input}
          aria-label="Välj bild"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            read(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {source ? (
          <div className={c.source}>
            <Image unoptimized src={source.preview} alt="Din uppladdade bild" width={78} height={78} />
            <div className={c.stack}>
              <strong>{direct ? 'Din bild' : 'Din referens'}</strong>
              <div className={c.row}>
                <button type="button" className={c.chip} onClick={() => input.current?.click()}>
                  Byt bild
                </button>
                <button
                  type="button"
                  aria-label="Ta bort bild"
                  className={c.chip}
                  onClick={() => {
                    reset();
                    setSource(undefined);
                  }}
                >
                  <X size={14} />
                  Ta bort
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button type="button" className={c.upload} onClick={() => input.current?.click()}>
            <ImageUp size={20} />
            {direct ? 'Välj bild' : 'Välj referensbild (valfritt)'}
            <small>
              Släpp eller klistra in här
              <br />
              PNG, JPG eller WebP · max 12 MB
            </small>
          </button>
        )}
        {source?.pattern && direct && !hasResult && (
          <small role="status">
            Hittade {source.pattern.points.length.toLocaleString('sv-SE')} prickar. Du får en sten per prick och
            kan jämföra storlekar.
          </small>
        )}
        {source && direct && !hasResult && !busy && (
          <button type="button" className={c.primary} onClick={generateResult}>
            <ArrowRight size={16} />
            {action}
          </button>
        )}
        {source && (
          <div className={c.stack}>
            <button type="button" className={c.secondary} onClick={() => choose(direct ? 'image' : 'reference')}>
              {direct ? 'Skapa en ny bild med min som inspiration' : 'Gör om min bild till strass utan AI'}
              <ArrowRight size={15} />
            </button>
            {direct && (
              <button type="button" className={c.link} onClick={simplify}>
                <Sparkles size={14} />
                Förenkla med lokal AI
              </button>
            )}
            {direct && <small>AI ritar en ny variant. Detaljer kan ändras. Originalet finns kvar.</small>}
          </div>
        )}
        {imageMode && (
          <>
            {source && (
              <label>
                Hur mycket ska AI:n ändra?
                <select
                  value={strength}
                  onChange={(e) => {
                    reset();
                    setStrength(Number(e.target.value));
                  }}
                >
                  <option value={30}>Lite · nära originalet</option>
                  <option value={55}>Lagom · ny tolkning</option>
                  <option value={80}>Mycket · friare motiv</option>
                </select>
              </label>
            )}
            {source && (
              <small>
                Din bild vägleder AI:n. Den nya varianten kan få andra detaljer. Originalet finns kvar.
              </small>
            )}
            <label>
              {source ? 'Vad vill du förändra?' : 'Vad ska AI:n rita?'}
              <textarea
                rows={3}
                value={description}
                maxLength={600}
                placeholder={
                  source
                    ? 'T.ex. gör linjerna kraftigare och lägg till stjärnor'
                    : 'T.ex. en ballonghund med änglavingar'
                }
                onChange={(e) => change(e.target.value)}
              />
            </label>
            {!description && (
              <button
                type="button"
                className={c.chip}
                onClick={() =>
                  change(
                    source ? 'Bold outlines and small stars around the subject' : 'A balloon dog with angel wings'
                  )
                }
              >
                Prova ett exempel
              </button>
            )}
            {needsText && (
              <button
                type="button"
                className={c.link}
                onClick={() => {
                  setWord(needsText.text.slice(0, 64));
                  choose('text');
                }}
              >
                AI kan stava fel. Använd Exakt text
                <ArrowRight size={15} />
              </button>
            )}
            <label>
              Bildstil
              <select
                value={render}
                onChange={(e) => {
                  reset();
                  setRender(e.target.value);
                }}
              >
                {Object.entries(types).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {status?.text ? (
              <label className={c.check}>
                <input
                  type="checkbox"
                  checked={translate}
                  onChange={(e) => {
                    reset();
                    setTranslate(e.target.checked);
                  }}
                />
                Översätt svenska till engelska före ritning
              </label>
            ) : (
              <small>Engelska beskrivningar ger oftast bäst resultat.</small>
            )}
            {!status ? (
              <small>Kontrollerar lokal AI…</small>
            ) : status.image ? (
              <small>Draw Things är redo. En bild kan ta några minuter.</small>
            ) : (
              <div className={c.stack}>
                <small>
                  Draw Things är inte tillgängligt. Öppna den lokala studion med bildmodellen eller välj Egen bild.
                </small>
                {retry}
              </div>
            )}
          </>
        )}
      </>
    );
  return (
    <div
      className={c.panel}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          read(e.dataTransfer.files[0]);
        }
      }}
      onPaste={(e) => {
        const file = e.clipboardData.files[0];
        if (file) {
          e.preventDefault();
          e.stopPropagation();
          read(file);
        }
      }}
    >
      <div className={c.cols}>
        {(Object.keys(choices) as Mode[]).map((key) => {
          const { title, hint, icon: Icon } = choices[key];
          return (
            <button
              key={key}
              type="button"
              className={c.choice}
              aria-label={title}
              aria-pressed={mode === key}
              onClick={() => choose(key)}
            >
              <span>
                <Icon size={15} />
                {title}
              </span>
              <small>{hint}</small>
            </button>
          );
        })}
      </div>
      {body}
      {busy ? (
        <div className={c.stack}>
          <div role="status" className={c.status}>
            <LoaderCircle size={16} />
            {busy}
          </div>
          <button className={c.secondary} type="button" onClick={reset}>
            Avbryt
          </button>
        </div>
      ) : !hasResult && !direct ? (
        <button
          type="button"
          className={imageMode ? c.primary + ' ' + c.sticky : c.primary}
          onClick={generateResult}
          disabled={!canStart}
        >
          {imageMode ? <Sparkles size={16} /> : <ArrowRight size={16} />}
          {action}
        </button>
      ) : (
        imageMode && (
          <button className={c.secondary} type="button" onClick={generateResult}>
            <RefreshCw size={15} />
            Rita en ny variant
          </button>
        )
      )}
      <div ref={proposal} className={c.stack}>
        {error && (
          <div role="alert" className={c.alert}>
            {error}
            {error === imageHint && idea.length <= 64 && (
              <button
                type="button"
                className={c.secondary}
                onClick={() => {
                  setWord(idea);
                  choose('text');
                }}
              >
                Använd som exakt text
                <ArrowRight size={14} />
              </button>
            )}
            {error === imageHint && (
              <button
                type="button"
                className={c.secondary}
                onClick={() => {
                  setDescription(idea);
                  choose('image');
                }}
              >
                Öppna idén i Fri AI-bild
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        )}
        {hasResult && (
          <div role="status" className={c.status}>
            <Check size={16} />
            Förslag klart · granska före placering
          </div>
        )}
        {translation && <small>Översättning · {translation}</small>}
        {picture && <Conversion picture={picture} generated={imageMode} source={source} {...actions} />}
        {!!options.length && <Proposals options={options} {...actions} />}
      </div>
    </div>
  );
}

export default function IdeasPanel({ mode, ...props }: Props) {
  return (
    <>
      <div hidden={mode === 'library'}>
        <Create {...props} />
      </div>
      {mode === 'library' && <Library {...props} />}
    </>
  );
}
