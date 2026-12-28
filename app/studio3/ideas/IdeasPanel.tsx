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
import { readTaste, sanitizeTaste, useTaste } from '../crystal/styleMemory';
import {
  base,
  exact,
  imageHint,
  imageSettings,
  localCall,
  onMac,
  plan,
  variants,
  type IdeaItem,
  type ImageSettings,
} from './ideas';
import { generate, upload, type Picture } from './pictures';
import { Apply, Preview, Result, type Actions, type Props, type IdeaRequest, type Readiness } from './Preview';
import Perspective from './Perspective';
import PairDesigner, { type Staged } from './PairDesigner';
import SvgTemplate from './SvgTemplate';
import Conversion from './Conversion';
import Library from './Library';
import Inspiration, { SavePicture } from './Inspiration';
import { originalFile } from './board';
import { StyleChoice } from './StyleProfileView';
import FusionPanel, { useGuide } from './FusionPanel';
import { defaultMix, repairPrompt, fuseExample, type Fusion } from './fusion';
import { ImageHistory, type Variant, PromptHelp } from './Guidance';
import MacHandoff from './MacHandoff';
import c from './ideas.module.css';
import Techniques from './TechniqueLab';
import techniqueStyles from './Techniques.module.css';

export type { IdeaRequest } from './Preview';
export type { IdeaItem, Recipe } from './ideas';

const choices = {
  motif: { title: 'Strassmotiv', hint: 'Redigerbara former', icon: Gem },
  text: { title: 'Exakt text', hint: 'Namn och ord', icon: Type },
  image: { title: 'Fri AI-bild', hint: 'Rita något nytt', icon: ImagePlus },
  reference: { title: 'Egen bild', hint: 'Bild eller SVG', icon: ImageUp },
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
    }),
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
  onStatus,
  ...actions
}: Omit<Props, 'mode'>) {
  const [mode, setMode] = useState<Mode>(
    menuRequest?.mode === 'inspiration' ? initialMode : (menuRequest?.mode ?? initialMode),
  );
  const [idea, setIdea] = useState('');
  const ideaInput = useRef<HTMLTextAreaElement>(null);
  const lastImageIdea = useRef('');
  const [word, setWord] = useState('');
  const [width, setWidth] = useState('160');
  const [ss, setSs] = useState('SS6');
  const [description, setDescription] = useState('');
  const [strength, setStrength] = useState(55);
  const [preset, setRender] = useState('stencil');
  const [plain, setPlain] = useState(false);
  const [useAI, setUseAI] = useState(false);
  const [translate, setTranslate] = useState(true);
  const [status, setStatus] = useState<Readiness>(null);
  const [probe, setProbe] = useState(0);
  const [pair, setPair] = useState<Staged[]>([]);
  const [replaceSlot, setReplaceSlot] = useState<1 | 2>(2);
  const heldSlot = replaceSlot === 1 ? 2 : 1;
  const panel = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<Picture>();
  const [svgFile, setSvgFile] = useState<File>();
  const svgInput = useRef<HTMLInputElement>(null);
  const [picture, setPicture] = useState<Picture & { settings?: ImageSettings }>();
  const [blending, setBlending] = useState(false);
  const [mix, setMix] = useState<Fusion>();
  const [returnPair, setReturnPair] = useState<Staged[]>();
  const [pendingSecond, setPendingSecond] = useState<Picture>();
  // Undefined follows the local opt-in. An explicit empty string keeps a draft style-free.
  const memory = useTaste();
  const showStyleDraft = useRef(false);
  const promptLabel = useRef<HTMLLabelElement>(null);
  const [hintOverride, setHint] = useState<string>();
  const automatic = !!memory && hintOverride === undefined;
  const hint = hintOverride ?? memory?.words ?? '';
  const render = hint ? 'free' : preset;
  const [pin, setPin] = useState<Variant>();
  const [count, setCount] = useState(1);
  const [history, setHistory] = useState<Variant[]>([]);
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
  const webImage = imageMode && status?.web;
  const fusing = imageMode && !!source && blending;
  const { guide, problem } = useGuide(source, fusing ? mix : undefined);
  const hasResult = !!(options.length || picture);

  const notifyStatus = useEffectEvent(() => onStatus?.(status));
  useEffect(() => {
    notifyStatus();
  }, [status]);
  useEffect(() => {
    const ctrl = new AbortController();
    const web = !onMac();
    const timeout = window.setTimeout(() => {
      ctrl.abort();
      setStatus({ text: false, image: false });
    }, 8000);
    async function check(): Promise<NonNullable<Readiness>> {
      if (web) return { web: true, text: false, image: false };
      const answer = await localCall('status', ctrl.signal);
      return {
        text: answer.text === true,
        image: answer.image === true,
        ...(answer.vision === undefined ? {} : { vision: answer.vision === true }),
      };
    }
    check().catch(() => ({ text: false, image: false })).then((result) => {
      window.clearTimeout(timeout);
      if (!ctrl.signal.aborted) setStatus(result);
    });
    const refresh = () => setProbe((n) => n + 1);
    if (!web) window.addEventListener('focus', refresh);
    return () => {
      ctrl.abort();
      window.clearTimeout(timeout);
      window.removeEventListener('focus', refresh);
    };
  }, [probe]);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (hasResult || error) proposal.current?.scrollIntoView?.({ block: 'start' });
  }, [hasResult, error]);
  useEffect(() => {
    if (!showStyleDraft.current || !imageMode || !hint) return;
    showStyleDraft.current = false;
    promptLabel.current?.scrollIntoView?.({ block: 'start' });
  }, [imageMode, hint, menuRequest?.version, description, source]);
  function cancel() {
    active.current?.abort();
    active.current = null;
    setBusy('');
    setError('');
  }
  function reset() {
    cancel();
    setSvgFile(undefined);
    setPicture(undefined);
    setTranslation('');
    setOptions([]);
  }
  function choose(next: Mode) {
    if (next !== mode) {
      reset();
      setMode(next);
      if (next === 'image') setPendingSecond(undefined);
      onModeChange?.(next);
    }
  }
  function run(label: string, task: (signal: AbortSignal) => Promise<void>, preserve = false) {
    if (preserve) cancel();
    else reset();
    const ctrl = new AbortController();
    active.current = ctrl;
    setBusy(label);
    task(ctrl.signal)
      .catch((e) => {
        if (!ctrl.signal.aborted)
          setError(
            e instanceof TypeError
              ? 'Kunde inte läsa lokala resurser. Kontrollera studion och försök igen.'
              : failure(e),
          );
      })
      .finally(() => {
        if (active.current === ctrl) {
          active.current = null;
          setBusy('');
        }
      });
  }
  function closeBlend() {
    setBlending(false);
    setMix(undefined);
    setReturnPair(undefined);
    if (description === fuseExample) setDescription('');
  }
  function openBlend(staged?: Staged[]) {
    reset();
    choose('image');
    setBlending(true);
    setHint('');
    setStrength(55);
    setRender('free');
    setPendingSecond(undefined);
    if (staged) {
      setSource(staged[0].picture);
      setMix({ ...defaultMix, other: staged[1].picture });
      setPair([]);
      setReturnPair(staged);
    }
    if (!description || description === repairPrompt) {
      setDescription(fuseExample);
      setTranslate(false);
    }
    panel.current?.scrollIntoView?.({ block: 'start' });
  }
  function loadSecond(file: File | string) {
    run(
      'Läser den andra referensen…',
      async (signal) => {
        const next = await upload(typeof file === 'string' ? await originalFile(file) : file);
        signal.throwIfAborted();
        if (next.preview === source?.preview) throw Error('Det är samma bild. Välj två olika referenser.');
        setMix({ ...defaultMix, other: next });
        setReturnPair(undefined);
        setPicture(undefined);
        setTranslation('');
      },
      true,
    );
  }
  function separate() {
    if (!source || !mix) return;
    reset();
    choose('reference');
    if (returnPair) setPair(returnPair);
    else {
      setPair([]);
      setPicture(source);
      setPendingSecond(mix.other);
    }
    closeBlend();
    panel.current?.scrollIntoView?.({ block: 'start' });
  }
  function keepLayer(layer: Staged, slot: 1 | 2 = 2) {
    reset();
    choose('reference');
    setPair([layer]);
    setReplaceSlot(slot);
    closeBlend();
    setSource(pendingSecond);
    setPicture(pendingSecond);
    setPendingSecond(undefined);
    panel.current?.scrollIntoView?.({ block: 'start' });
  }
  function cancelPair() {
    setError('');
    setPendingSecond(undefined);
    if (!source) setSource(pair[0]?.picture);
    setPair([]);
  }
  function stage(part: Staged) {
    if (!pair.length) return keepLayer(part);
    if (pair[0].picture.preview === part.picture.preview) {
      setError('Det är samma bild. Välj en annan bild eller beskär en annan del av originalet.');
      return;
    }
    reset();
    const next = { ...part, layout: pair[0].layout };
    setPair(replaceSlot === 1 ? [next, pair[0]] : [pair[0], next]);
    panel.current?.scrollIntoView?.({ block: 'start' });
  }
  function read(file?: File) {
    if (!file) return;
    const convert = !imageMode || webImage;
    if (convert) choose('reference');
    loadFile(file, undefined, !convert && fusing, convert);
  }
  function loadFile(file: File, prompt?: string, replaceFirst = false, allowTemplate = false) {
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
      cancel();
      if (!allowTemplate || pair.length || pendingSecond) {
        setError('Öppna SVG som en egen hålmall under Egen bild. Avsluta först eventuella bildpar.');
        return;
      }
      setSvgFile(file);
      panel.current?.scrollIntoView?.({ block: 'start' });
      return;
    }
    setSvgFile(undefined);
    run(
      'Läser din bild…',
      async (signal) => {
        const data = await upload(file);
        if (!signal.aborted) {
          if ((replaceFirst && data.preview === mix?.other.preview) || data.preview === pendingSecond?.preview)
            throw Error('Det är samma bild. Välj två olika referenser.');
          setPicture(undefined);
          setTranslation('');
          setOptions([]);

          setSource(data);
          if (replaceFirst) setReturnPair(undefined);
          else closeBlend();
          if (description === repairPrompt) setDescription('');
          if (prompt !== undefined) {
            setDescription(prompt.slice(0, 600));
            setHint(undefined);
          }
          setPair((old) => (old.length === 2 ? old.slice(0, 1) : old));
        }
      },
      true,
    );
  }
  const handleMenu = useEffectEvent(() => {
    if (!menuRequest || menuRequest.mode === 'inspiration') return;
    const { mode: next, prompt, file, style } = menuRequest;
    if (next === 'image' && style) {
      // A reviewed Crystal reference starts its own draft, independent of any staged pair or pin.
      setMode(next);
      freshImage();
      const prepare = (picture?: Picture) => {
        setSource(picture);
        setDescription(prompt?.slice(0, 600) ?? '');
        showStyleDraft.current = true;
        setHint(sanitizeTaste(style)?.words ?? '');
        setTranslate(style.translate === true);
        setStrength(style.strength === 80 ? 80 : 55);
      };
      if (file) {
        run('Läser din bild…', async (signal) => {
          const picture = await upload(file);
          if (!signal.aborted) prepare(picture);
        });
      } else prepare();
      return;
    }
    if (next !== mode || (!file && prompt !== undefined)) reset();
    if (file || prompt !== undefined) proposal.current?.parentElement?.scrollIntoView?.({ block: 'start' });
    setMode(next);
    if (next === 'image') setPendingSecond(undefined);
    if (prompt !== undefined) {
      if (next === 'text') {
        setWord(prompt.slice(0, 64));
        if (prompt.length > 64)
          setError('Texten är längre än 64 tecken. Kontrollera och korta den innan du skapar förslaget.');
      }
      if (next === 'motif') setIdea(prompt.slice(0, 600));
      if (next === 'image') {
        if (!file) {
          closeBlend();
          setPendingSecond(undefined);
          setHint(undefined);
          setDescription(prompt.slice(0, 600));
          setSource(undefined);
          setPair((old) => (old.length === 2 ? old.slice(0, 1) : old));
        }
      }
    }
    if (file && (next === 'image' || next === 'reference')) loadFile(file, next === 'image' ? prompt : undefined, false, next === 'reference');
  });
  const requested = menuRequest?.mode;
  useEffect(() => {
    if (!requested || requested === 'inspiration') return;
    const frame = requestAnimationFrame(() => handleMenu());
    return () => cancelAnimationFrame(frame);
  }, [requested, menuRequest?.version]);
  function change(value: string) {
    reset();
    if (imageMode) setDescription(value);
    else setIdea(value);
  }
  function freshImage() {
    reset();
    closeBlend();
    setSource(undefined);
    setPair([]);
    setPendingSecond(undefined);
    setDescription('');
    setCount(1);
    setRender('free');
    setHint('');
    setTranslate(false);
    setStrength(55);
    panel.current?.scrollIntoView?.({ block: 'start' });
  }
  function repair() {
    closeBlend();
    choose('image');
    setTranslate(false);
    setCount(1);
    setHint('');
    setStrength(30);
    setRender('free');
    setDescription(repairPrompt);
    panel.current?.scrollIntoView?.({ block: 'start' });
  }
  function simplify() {
    closeBlend();
    setHint('');
    choose('image');
    setTranslate(false);
    setStrength(30);
    setRender('line');
    setDescription(
      'Preserve the exact pose, proportions, expression and distinctive details of the reference. Simplify the background to plain white, separate fine marks and use clean bold black outlines.',
    );
  }
  function restore(v: Variant) {
    reset();
    setBlending(!!v.mix);
    setMix(v.mix);
    setReturnPair(v.returnPair);
    setPendingSecond(undefined);
    setHint(v.hint ?? '');
    setPicture(v.art);
    setSource(v.source);
    setDescription(v.description);
    setTranslation(v.translation);
    setStrength(v.strength);
    setRender(v.render);
    setTranslate(v.translate);
  }
  function generateResult() {
    if (direct) {
      setPicture(source);
      return;
    }
    if (imageMode) {
      if (!status?.image) return;
      if (fusing && (!mix || !guide || problem)) {
        setError(problem ?? 'Välj den andra referensen först.');
        return;
      }
      run('Draw Things ritar på din dator…', async (signal) => {
        let prompt = description.trim();
        const settings = imageSettings(prompt);
        let translation = '';
        if (translate && status?.text) {
          setBusy('Ollama översätter beskrivningen…');
          const response = await localCall('text', signal, { prompt, imageOnly: true, recipe: base });
          signal.throwIfAborted();
          if (!response.imagePrompt?.trim()) throw Error('Kunde inte översätta. Prova utan översättning.');
          prompt = response.imagePrompt;
          translation = prompt;
          setTranslation(prompt);
          setBusy('Draw Things ritar på din dator…');
        }
        if (hint.trim()) prompt = prompt.replace(/[., ]+$/, '') + ', ' + hint.trim();
        if (prompt.length > 1000) throw Error('Korta bildbeskrivningen eller stilorden och försök igen.');
        for (let i = 0; i < count; i++) {
          // Translation and each variant can outlive the current opt-in in another tab.
          if (automatic && hint !== readTaste()?.words)
            throw Error('Stilminnet har ändrats. Kontrollera stilorden och starta om bildgenereringen.');
          if (count > 1) setBusy('Draw Things ritar variant ' + (i + 1) + ' av ' + count + '…');
          const art = {
            ...(await generate(signal, prompt, render, strength, guide)),
            // Keep style words out of project layer names and saved filenames.
            ...(hint ? { name: ('AI · ' + description.trim()).slice(0, 120) } : {}),
            settings,
            id: crypto.randomUUID(),
          };
          signal.throwIfAborted();
          const variant: Variant = {
            art,
            description,
            translation,
            render,
            strength,
            source,
            translate,
            mix: fusing ? mix : undefined,
            returnPair: fusing ? returnPair : undefined,
            hint,
          };
          setHistory((old) => [variant, ...old].slice(0, 6));
          if (i === count - 1) setPicture(art);
        }
      });
      return;
    }
    run('Placerar stenar…', async (signal) => {
      let items = motif ? plan(idea, actions.selected, {}, selectedRecipe) : [exact(word, Number(width), ss)];
      if (motif && !plain && useAI && status?.text && items.some((i) => i.recipe)) {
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
      if (motif && plain)
        items = items.map((item) =>
          item.recipe
            ? { ...item, recipe: { ...item.recipe, style: 'none', decoration: 'none', wing: 'auto' } }
            : item,
        );
      const result = await preview(items);
      if (!signal.aborted) setOptions(result);
    });
  }
  const canStart = imageMode
    ? status?.image && description.trim() && (!fusing || !!(mix && guide && !problem))
    : direct
      ? source
      : motif
        ? idea.trim()
        : word.trim();
  const action = imageMode
    ? count > 1
      ? 'Skapa tre AI-bilder'
      : fusing
        ? 'Skapa AI-bild från två referenser'
        : source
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
  const startAction = (<>
          {busy ? (
            <div className={c.stack}>
              <div role="status" className={c.status}>
                <LoaderCircle size={16} />
                {busy}
              </div>
              <button className={c.secondary} type="button" onClick={cancel}>
                Avbryt
              </button>
            </div>
          ) : webImage ? null : !hasResult && !direct ? (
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
            imageMode && status?.image && (
              <button className={c.secondary} type="button" onClick={generateResult}>
                <RefreshCw size={15} />
                {count === 1 ? 'Rita en ny variant' : 'Rita tre nya varianter'}
              </button>
            )
          )}
  </>);
  let body: ReactNode;
  if (motif)
    body = (
      <>
        <p>Beskriv en av 12 former. Du får redigerbara strasslager direkt, även utan AI.</p>
        <label>
          Din idé
          <textarea
            ref={ideaInput}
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
                          .slice(0, 600),
                  )
                }
              >
                {v}
              </button>
            ))}
          </div>
          <small>Skriv ”och” mellan två motiv. Lägg till ”med texten Luna” för ett eget textlager.</small>
        </details>
        <label className={c.check}>
          <input
            type="checkbox"
            checked={plain}
            onChange={(e) => {
              reset();
              setPlain(e.target.checked);
              if (e.target.checked) setUseAI(false);
            }}
          />
          Ingen stil eller extra dekor
        </label>
        {status?.text ? (
          <label className={c.check}>
            <input
              type="checkbox"
              disabled={plain}
              checked={useAI}
              onChange={(e) => {
                reset();
                setUseAI(e.target.checked);
              }}
            />
            Låt lokal AI föreslå stil och detaljer
          </label>
        ) : (
          status && <small>{status.web ? 'Du kan skapa former och text direkt på webben.' : 'Ollama är avstängt. Former och text fungerar ändå.'}</small>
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
            dir="auto"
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
  else if (webImage)
    body = (
      <>
        <strong>Förbered din bildidé här</strong>
        <label ref={promptLabel}>
          Bildbeskrivning
          <textarea
            rows={3}
            value={description}
            maxLength={600}
            placeholder="T.ex. en ballonghund med änglavingar"
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <MacHandoff tool="image" prompt={description} />
        <strong>Fortsätt på webben utan AI</strong>
        {source && (
          <div className={c.source}>
            <Image unoptimized src={source.preview} alt="Din referens" width={78} height={78} />
            <small>Bilden stannar i webbfliken. Välj den igen på Mac om du vill använda den som referens.</small>
          </div>
        )}
        <button type="button" className={c.secondary} onClick={() => choose('reference')}>
          <ImageUp size={15} />
          {source ? 'Gör om min bild till strass utan AI' : 'Gör en strassmall av en bild'}
        </button>
        <button type="button" className={c.secondary} onClick={() => {
          // Refresh the previous transfer without replacing a hand-edited motif.
          if (!idea.trim() || idea === lastImageIdea.current) {
            lastImageIdea.current = description;
            setIdea(description);
          }
          choose('motif');
          requestAnimationFrame(() => ideaInput.current?.focus());
        }}>
          <Gem size={15} />
          Prova med redigerbara former
        </button>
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
        {imageMode && <>
            <label ref={promptLabel}>
              {fusing ? 'Vad ska bilderna bli?' : source ? 'Vad vill du förändra?' : 'Vad ska AI:n rita?'}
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
            <StyleChoice
              hint={hint}
              memory={memory}
              automatic={automatic}
              pick={(words) => {
                reset();
                setHint(words);
                setRender('free');
              }}
            />
          {startAction}
        </>}
        {imageMode && memory && (automatic || !hint) && (
          <label className={c.check}>
            <input
              type="checkbox"
              checked={automatic}
              onChange={(e) => {
                reset();
                setHint(e.target.checked ? undefined : '');
                setRender('free');
              }}
            />
            Använd Crystals stilminne för bilden
          </label>
        )}
        {imageMode && (source || description || hint) && !pair.length && (
          <button className={c.link} type="button" onClick={freshImage}>
            Börja om utan referens eller stil
          </button>
        )}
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
        {direct && !pair.length && !pendingSecond && (
          <>
            <input type="file" ref={svgInput} aria-label="Välj SVG med hål" hidden accept="image/svg+xml,.svg"
              onChange={e => { read(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" className={c.secondary} onClick={() => svgInput.current?.click()}>
              Färdig hålmall (SVG)
            </button>
            <small>Behåll runda skärhål och kontrollera måtten. För foton och prickbilder väljer du bild nedan.</small>
          </>
        )}
        {source ? (
          <div className={c.source}>
            <Image unoptimized src={source.preview} alt="Din uppladdade bild" width={78} height={78} />
            <div className={c.stack}>
              <strong>{direct ? 'Din bild' : fusing ? 'Referens 1' : 'Din referens'}</strong>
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
                    closeBlend();
                    if (description === repairPrompt) setDescription('');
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
        {!source && !pair.length && !pendingSecond && (
          <small>Vill du kombinera två bilder? Börja med den första och välj Blanda två referenser.</small>
        )}
        {source &&
          imageMode &&
          (!pair.length || fusing) &&
          (fusing ? (
            <FusionPanel
              mix={mix}
              guide={guide}
              problem={problem}
              read={loadSecond}
              busy={!!busy}
              swap={() => {
                if (!mix) return;
                reset();
                setSource(mix.other);
                setMix({ ...mix, other: source });
                if (returnPair) setReturnPair([...returnPair].reverse());
              }}
              change={(settings) => {
                if (!mix) return;
                reset();
                setMix({ ...mix, ...settings });
                if (settings.mode === 'palette') setRender('free');
              }}
              close={() => {
                reset();
                closeBlend();
              }}
              separate={separate}
            />
          ) : (
            <button type="button" className={c.secondary} onClick={() => openBlend()}>
              Blanda två referenser
            </button>
          ))}
        {source && direct && !busy && (
          <Perspective
            picture={source}
            onPick={(p) => {
              reset();
              closeBlend();
              setSource(p);
            }}
          />
        )}
        {source?.pattern && direct && !hasResult && (
          <small role="status">
            Hittade {source.pattern.points.length.toLocaleString('sv-SE')} prickar. Du får en sten per prick och
            kan jämföra storlekar.
          </small>
        )}
        {source?.scan && !source.pattern && direct && !hasResult && (
          <small>Studion börjar med linjer och ytor. Om motivet redan består av prickar kan du välja Befintliga prickar i nästa steg och rätta träffarna.</small>
        )}
        {source && direct && !hasResult && !busy && (
          <button type="button" className={c.primary} onClick={generateResult}>
            <ArrowRight size={16} />
            {action}
          </button>
        )}
        {source && !fusing && status?.web && <SavePicture picture={source} />}
        {source && !fusing && !status?.web && (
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
            {direct && !pair.length && !pendingSecond && (
              <button type="button" className={c.link} onClick={() => openBlend()}>
                Blanda två referenser
              </button>
            )}
            {direct && (
              <button type="button" className={c.link} onClick={repair}>
                <Sparkles size={14} />
                Återskapa svaga detaljer med AI
              </button>
            )}
            {direct && (
              <small>
                Du granskar först. AI:n gissar saknade detaljer och kan ändra motivet. Originalet finns kvar.
              </small>
            )}
            <SavePicture picture={source} />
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
                {description === repairPrompt
                  ? 'En försiktig tolkning av svaga linjer. Modellen kan hitta på detaljer. Jämför med originalet före placering.'
                  : fusing
                    ? 'Justera AI:ns frihet separat från bildblandningen.'
                    : 'Din bild vägleder AI:n. Den nya varianten kan få andra detaljer. Originalet finns kvar.'}
              </small>
            )}
            {!description && (
              <button
                type="button"
                className={c.chip}
                onClick={() =>
                  change(
                    fusing
                      ? fuseExample
                      : source
                        ? 'Bold outlines and small stars around the subject'
                        : 'A balloon dog with angel wings',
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
                value={hint ? 'custom' : render}
                onChange={(e) => {
                  reset();
                  setRender(e.target.value);
                  setHint('');
                }}
              >
                {hint && <option value="custom">Min stil · egna stilord</option>}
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
            {status?.image && (
              <div className={c.cols} role="group" aria-label="Antal nya AI-bilder">
                {[1, 3].map((n) => (
                  <button
                    className={c.chip}
                    type="button"
                    key={n}
                    aria-pressed={count === n}
                    onClick={() => {
                      reset();
                      setCount(n);
                    }}
                  >
                    {n === 1 ? 'En bild' : 'Tre varianter'}
                  </button>
                ))}
              </div>
            )}
            {!status ? (
              <small>Kontrollerar lokal AI…</small>
            ) : status.image ? (
              <small>
                Draw Things är redo.{' '}
                {count > 1
                  ? 'Bilderna skapas en i taget. Du kan avbryta och behålla färdiga förslag.'
                  : 'En bild kan ta några minuter.'}
              </small>
            ) : (
              <div className={c.stack}>
                <small>
                  Draw Things är inte tillgängligt. Öppna den lokala studion med bildmodellen eller välj Egen
                  bild.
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
      ref={panel}
      className={c.panel}
      style={{ scrollMarginTop: 68 }}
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
              <small>{key === 'image' && status?.web ? 'Skapas på Mac' : hint}</small>
            </button>
          );
        })}
      </div>
      {direct && svgFile ? (
        <SvgTemplate key={svgFile.name + svgFile.lastModified + svgFile.size} file={svgFile} onClose={() => setSvgFile(undefined)} {...actions} />
      ) : (direct || imageMode) && pair.length === 2 && !busy && !error ? (
        <PairDesigner pair={pair} {...actions} blend={status?.web ? undefined : openBlend} cancel={cancelPair} keep={keepLayer} />
      ) : (
        <>
          {direct && pendingSecond && (
            <div className={c.themeBox}>
              <div className={c.row}>
                <strong>Granska bild 1 av 2</strong>
                <button type="button" className={c.link} onClick={cancelPair}>
                  Avbryt bildpar
                </button>
              </div>
              <small>
                Justera förslaget och välj Fortsätt till bild 2. Båda lagren granskas innan de placeras.
              </small>
            </div>
          )}
          {(direct || imageMode) && !!pair.length && (
            <div className={c.stack}>
              <div className={c.row}>
                <strong>{picture ? `Granska bild ${replaceSlot} av 2` : `Välj bild ${replaceSlot}`}</strong>
                <button type="button" className={c.link} onClick={cancelPair}>
                  Avbryt bildpar
                </button>
              </div>
              <div className={c.source}>
                <Image
                  unoptimized
                  src={pair[0].picture.preview}
                  width={52}
                  height={52}
                  alt={`Bild ${heldSlot}`}
                />
                <small style={{ flex: 1 }}>
                  Bild {heldSlot} · {pair[0].item.name}
                  <br />
                  {pair[0].item.dots?.length.toLocaleString('sv-SE')} stenar
                </small>
              </div>
              <small>
                {picture
                  ? 'Justera förslaget och välj Granska bildparet för att se båda tillsammans.'
                  : 'Välj en annan bild, öppna en bild från Inspiration eller skapa en ny i Fri AI-bild. Gör om den till strass för att se båda tillsammans.'}
              </small>
            </div>
          )}
          <PromptHelp
            mode={mode}
            source={!!source}
            select={(next, prompt) => {
              choose(next);
              if (prompt !== undefined) {
                reset();
                if (next === 'text') setWord(prompt);
                if (next === 'motif') setIdea(prompt);
                if (next === 'image') {
                  setDescription(prompt);
                  setHint('');
                }
              }
            }}
          />
          {body}
          {(!imageMode || webImage) && startAction}
          <div ref={proposal} inert={!!busy} className={c.stack} style={{ scrollMarginTop: 68 }}>
            {imageMode && (!!history.length || pin) && (
              <ImageHistory
                history={history}
                pin={pin}
                keep={setPin}
                picture={picture}
                busy={!!busy}
                restore={restore}
                clear={() => setHistory([])}
              />
            )}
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
            {direct && pendingSecond && (
              <small role="status">Bild 1 av 2 · granska storlek och detaljer innan du går vidare.</small>
            )}
            {hasResult && (
              <div role="status" className={c.status}>
                <Check size={16} />
                Förslag klart · granska före placering
              </div>
            )}
            {translation && <small>Översättning · {translation}</small>}
            {picture && imageMode && <SavePicture picture={picture} prompt={description} />}
            {picture && (
              <Conversion
                key={(picture.id ?? 'source') + (pair.length ? '2' : '1')}
                picture={picture}
                generated={imageMode}
                source={guide}
                {...actions}
                onStage={(item, reflow) => stage({ picture, item, reflow })}
                pairing={!!pair.length || !!pendingSecond}
                stageLabel={pendingSecond ? 'Fortsätt till bild 2' : undefined}
              />
            )}
            {!!options.length && <Proposals options={options} {...actions} />}
          </div>
        </>
      )}
    </div>
  );
}

function Browse({
  reuse,
  menuRequest,
  onTechnique,
  ...actions
}: Actions & Pick<Props, 'onTechnique' | 'libraryContext'> & { reuse: (input: Omit<IdeaRequest, 'version'>) => void; menuRequest?: IdeaRequest }) {
  const [tab, setTab] = useState(menuRequest ? 'board' : 'motifs');
  return (
    <div className={c.panel}>
      <div className={onTechnique ? techniqueStyles.tabs : c.cols} role="group" aria-label="Bibliotek">
        <button type="button" className={c.chip} aria-pressed={tab === 'motifs'} onClick={() => setTab('motifs')}>
          Motiv
        </button>
        <button type="button" className={c.chip} aria-pressed={tab === 'board'} onClick={() => setTab('board')}>
          Inspiration
        </button>
        {onTechnique && (
          <button type="button" className={c.chip} aria-pressed={tab === 'techniques'} onClick={() => setTab('techniques')}>
            Tekniker
          </button>
        )}
      </div>
      {tab === 'board' ? <Inspiration reuse={reuse} request={menuRequest} onTechnique={onTechnique} /> :
        tab === 'techniques' && onTechnique ? <Techniques place={onTechnique} /> : <Library {...actions} />}
    </div>
  );
}
export default function IdeasPanel({ mode, menuRequest, onTechnique, libraryContext, ...props }: Props) {
  const [saved, setSaved] = useState<{ request: IdeaRequest; at?: number }>();
  const libraryRequest = menuRequest?.mode === 'inspiration' ? menuRequest : undefined;
  const request = saved && saved.at === menuRequest?.version ? saved.request : menuRequest;
  function reuse(input: Omit<IdeaRequest, 'version'>) {
    if (input.mode === 'inspiration') return;
    setSaved((old) => ({
      request: { ...input, version: (old?.request.version ?? 0) - 1 },
      at: menuRequest?.version,
    }));
    props.onModeChange?.(input.mode);
  }
  return (
    <>
      <div hidden={mode === 'library'}>
        <Create {...props} menuRequest={request} />
      </div>
      {mode === 'library' && (
        <Browse key={libraryRequest?.version} reuse={reuse} menuRequest={libraryRequest} onTechnique={onTechnique} libraryContext={libraryContext} {...props} />
      )}
    </>
  );
}
