'use client';
import { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, Download } from 'lucide-react';
import { cardSvg } from '@/src/lib/rhinestone-engine/studio3/alphabet';
import { faceMetrics, originalText } from '@/src/lib/rhinestone-engine/studio3/originals';
import { NumberBox, Options, Palette } from '../Inspector';
import { fonts } from '../lettering/fonts';
import { holes, type Project } from '../project';
import { dotBounds } from '../scene';
import WordTools from './WordTools';
import { archive } from '../export';
import { download, filename } from '../storage';
import { type LetterDesign, initialDesign, sizes, sources } from './data';
import {
  type LetterPlan,
  planLetters,
  placeLetters,
  wordDots,
  minimumWordWidth,
  defaultTracking,
  editLetters,
} from './build';
import { WordPreview, SheetPreview, mm } from './Preview';
import AlphabetSource from './AlphabetSource';
import SourcePicker from './SourcePicker';
import AlphabetKit from './AlphabetKit';
import { fitBend } from './bendFit';
import { FamilyPicker } from './FamilyPicker';
import { familyFaces, familyId, sportExtra, withSportExtra } from './families';
import { alphabetStencilZip, stencilIssue, stencilZip } from './stencils';
import c from '../Studio.module.css';
import m from './Letters.module.css';

type Props = {
  zone?: string;
  draft?: { word: string; letters?: LetterDesign };
  remember?: (d: LetterDesign) => void;
  p: Project;
  id: string;
  change: (p: Project, id?: string) => boolean;
};
type Patch = (d: Partial<LetterDesign>) => void;
type BendOption = Pick<LetterDesign, 'factor' | 'widthOverride'> & { width: number };
type Review = { plan: LetterPlan; issue?: never } | { issue: string; plan?: never; bend?: BendOption };
type Results = { draft: LetterDesign; results: Record<string, Review> };
const labels = { registered: 'Typsnitt och schabloner', warp: 'Formbar text', own: 'Eget alfabet' } as const;
const layouts = { word: 'Helt ord', preview: 'Kort i rad', cards: 'Klippark' } as const;
const newWord = editLetters(initialDesign, { source: 'original:line', word: 'Åsa' });
const message = (e: unknown) => (e instanceof Error ? e.message : 'Kunde inte läsa bokstäverna.');
function issueText(e: unknown) {
  const text = message(e);
  if (
    /not found|load.*font|font.*file|failed to fetch|networkerror|no .* glyph|invalid.*font|unsupported opentype/i.test(
      text,
    )
  )
    return 'Typsnittet gick inte att läsa lokalt. Prova en annan källa eller storlek.';
  return text;
}
function useReview(draft: LetterDesign) {
  const [output, set] = useState<Results | null>(null);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      const all =
        draft.mode === 'registered' ? (sources.find((a) => a.id === draft.source)?.sizes ?? []) : [];
      const results: Record<string, Review> = {};
      for (const ss of [draft.ss, ...all.filter((a) => a !== draft.ss)]) {
        if (stale) return;
        try {
          const design = editLetters(draft, { ss });
          if (design.bend && design.layout === 'word' && design.mode !== 'warp' && ss === draft.ss) {
            const fit = await fitBend(design);
            results[ss] =
              fit.widened || fit.design.factor !== draft.factor
                ? {
                    issue: 'Hålen hamnar för tätt i böjen. Anpassa avståndet eller minska böjningen.',
                    bend: {
                      width: dotBounds(wordDots(fit.plan, fit.design)).w,
                      widthOverride: fit.design.widthOverride,
                      factor: fit.design.factor,
                    },
                  }
                : { plan: fit.plan };
          } else results[ss] = { plan: await planLetters(design) };
        } catch (e) {
          results[ss] = { issue: issueText(e) };
        }
        if (stale) return;
        set({ draft, results: { ...results } });
      }
    }, 130);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [draft]);
  return output?.draft === draft ? output.results : undefined;
}

function Curves({ d, patch }: { d: LetterDesign; patch: Patch }) {
  return (
    <div className={c.stackSm}>
      <Options label="Typsnitt" value={d.face} values={fonts} onChange={(face) => patch({ face })} />
      <label className={c.check}>
        <input type="checkbox" checked={d.paired} onChange={(e) => patch({ paired: e.target.checked })} />
        Två ord med en öppning
      </label>
      {d.paired && (
        <>
          <label className={c.input}>
            Nedre ord
            <input value={d.second} maxLength={64} onChange={(e) => patch({ second: e.target.value })} />
          </label>
          <div className={c.cols}>
            <NumberBox
              label="Öppning (mm)"
              value={d.opening}
              min={1}
              max={120}
              onChange={(opening) => patch({ opening })}
            />
            <button className={c.secondary} onClick={() => patch({ word: d.second, second: d.word })}>
              <ArrowDownUp size={15} />
              Byt plats
            </button>
          </div>
        </>
      )}
      <div className={c.cols}>
        <NumberBox
          label="Bredd (mm)"
          value={d.width}
          min={20}
          max={600}
          onChange={(width) => patch({ width })}
        />
        <NumberBox
          label="Höjd i kant (mm)"
          value={d.height}
          min={12}
          max={300}
          onChange={(height) => patch({ height })}
        />
      </div>
      {(['upper', 'lower'] as const).map((key) => (
        <label className={c.input} key={key}>
          {key === 'upper' ? 'Övre kurva' : 'Undre kurva'} · {mm(d[key])} mm
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={d[key]}
            onChange={(e) => patch({ [key]: +e.target.value })}
          />
        </label>
      ))}
      <button className={c.secondary} onClick={() => patch({ upper: 0, lower: 0 })}>
        Räta ut båda kurvorna
      </button>
    </div>
  );
}

function Pairs({ d, patch }: { d: LetterDesign; patch: Patch }) {
  const pairs: { index: number; name: string }[] = [];
  let index = 0;
  const word =
    d.mode === 'registered' && d.source.startsWith('original:')
      ? originalText(d.word)
      : d.word.normalize('NFC');
  for (const line of word.split('\n')) {
    const chars = [...line].filter((c) => c !== ' ');
    chars.forEach((char, i) => {
      if (i < chars.length - 1) pairs.push({ index, name: char + ' / ' + chars[i + 1] });
      index++;
    });
  }
  if (!pairs.length) return null;
  return (
    <details>
      <summary>Justera enskilda bokstavspar</summary>
      <div className={c.stackSm}>
        <span className={m.info}>
          {d.kerning
            ? 'Här finjusterar du avstånden i det här ordet. När du ändrar texten används alfabetets avstånd igen.'
            : 'Negativa mått drar ihop bokstäverna. Ändrad text återställer paren.'}
        </span>
        <div className={c.cols}>
          {pairs.map((pair) => (
            <NumberBox
              key={pair.index}
              label={pair.index + 1 + '. ' + pair.name + ' (mm)'}
              value={d.pairs[pair.index] ?? 0}
              min={-50}
              max={50}
              onChange={(value) => {
                const changed = Array.from({ length: index - 1 }, (_, i) => d.pairs[i] ?? 0);
                changed[pair.index] = value;
                patch({ pairs: changed });
              }}
            />
          ))}
        </div>
        <button className={c.secondary} onClick={() => patch({ pairs: [] })}>
          Återställ alla par
        </button>
      </div>
    </details>
  );
}

function LetterSettings({ d, patch }: { d: LetterDesign; patch: Patch }) {
  return (
    <div className={c.stackSm}>
      {d.mode === 'registered' && d.source.startsWith('original:') && (
        <>
          <div role="group" aria-label="Bokstavshöjd" className={c.segments}>
            <button aria-pressed={!d.large} onClick={() => patch({ large: undefined })}>
              Normal
            </button>
            <button aria-pressed={!!d.large} onClick={() => patch({ large: true })}>
              Stor
            </button>
          </div>
          <small>Stor lägger till stenar längs strecken. Samma håldiameter i båda höjderna.</small>
        </>
      )}
      <label className={c.input}>
        Stenavstånd · {d.factor.toLocaleString('sv-SE', { maximumFractionDigits: 2 })}×
        <input
          type="range"
          min={1}
          max={3}
          step={0.05}
          value={d.factor}
          onChange={(e) => patch({ factor: +e.target.value })}
        />
      </label>
      <span className={m.info}>Högre värde förstorar bokstäverna. Hålen behåller sin storlek.</span>
      {d.layout === 'word' ? (
        <>
          <div className={c.cols}>
            {sportExtra(d) === undefined && (
              <NumberBox
                label="Teckenavstånd (mm)"
                value={d.tracking}
                max={50}
                onChange={(tracking) => patch({ tracking })}
              />
            )}
            <NumberBox
              label="Radavstånd (mm)"
              value={d.lineSpacing}
              max={100}
              onChange={(lineSpacing) => patch({ lineSpacing })}
            />
          </div>
          <label className={c.input}>
            Böjning · {mm(d.bend)}°
            <input
              type="range"
              min={-55}
              max={55}
              value={d.bend}
              onChange={(e) => patch({ bend: +e.target.value })}
            />
          </label>
          <Pairs d={d} patch={patch} />
          <button
            className={c.secondary}
            onClick={() =>
              patch({
                bend: 0,
                pairs: [],
                tracking: defaultTracking({ ...d, factor: 1 }),
                lineSpacing: 4,
                factor: 1,
                widthOverride: 0,
              })
            }
          >
            Återställ originalavstånd
          </button>
        </>
      ) : (
        <>
          <div className={c.cols}>
            <NumberBox label="Marginal (mm)" value={d.pad} max={20} onChange={(pad) => patch({ pad })} />
            <NumberBox
              label="Extra höjd (mm)"
              value={d.extraHeight}
              max={60}
              onChange={(extraHeight) => patch({ extraHeight })}
            />
            <NumberBox
              label="Hörnradie (mm)"
              value={d.radius}
              max={15}
              onChange={(radius) => patch({ radius })}
            />
            <NumberBox
              label="Minsta bredd (mm)"
              value={d.minWidth}
              max={50}
              onChange={(minWidth) => patch({ minWidth })}
            />
            {d.layout === 'cards' && (
              <NumberBox
                label="Mellan kort (mm)"
                value={d.cardGap}
                max={20}
                onChange={(cardGap) => patch({ cardGap })}
              />
            )}
          </div>
          <span className={m.info}>
            Extra höjd fördelas lika över och under bokstäverna. Hörnradien begränsas till halva kortets
            kortsida.
          </span>
        </>
      )}
    </div>
  );
}

function MeasureSizes({
  d,
  results,
  patch,
}: {
  d: LetterDesign;
  results?: Record<string, Review>;
  patch: Patch;
}) {
  const source = sources.find((s) => s.id === d.source)!;
  const original = source.id.startsWith('original:');
  return (
    <div className={c.stackSm}>
      <b>Stenstorlek för {source.label}</b>
      {source.sizes.map((ss) => {
        const item = results?.[ss],
          plan = item?.plan;
        let status = item ? 'Kontrollera texten' : 'Mäter…';
        if (plan?.kind === 'cards') {
          if (d.layout === 'word') {
            let left = Infinity,
              top = Infinity,
              right = -Infinity,
              bottom = -Infinity;
            for (const p of plan.dots) {
              left = Math.min(left, p.x);
              top = Math.min(top, p.y);
              right = Math.max(right, p.x);
              bottom = Math.max(bottom, p.y);
            }
            const w = right - left + holes[ss],
              h = bottom - top + holes[ss];
            status = mm(w) + ' × ' + mm(h) + ' mm' + (Math.max(w, h) > 287 ? ' · över 287 mm' : '');
          } else status = plan.cards.length + ' kort · ' + mm(plan.cards[0].height) + ' mm höjd';
        }
        return (
          <button key={ss} className={m.size} aria-pressed={d.ss === ss} onClick={() => patch({ ss })}>
            <strong>{ss}</strong>
            <span>
              {status}
              {original && (
                <span className={m.height}>
                  H ·{' '}
                  {(
                    (faceMetrics(d.source, ss).capHeight - holes[ss]) * (d.large ? 2 : 1) * d.factor +
                    holes[ss]
                  ).toLocaleString('sv-SE', { maximumFractionDigits: 2 })}{' '}
                  mm
                </span>
              )}
            </span>
          </button>
        );
      })}
      <span className={m.info}>
        {source.sizes.length === 1 ? 'Finns endast i ' + source.sizes[0] + '. ' : ''}Håldiameter{' '}
        {holes[d.ss].toLocaleString('sv-SE')} mm
      </span>
      {original && (
        <>
          <span className={m.info}>
            H är höjden på ett stort H med valt stenavstånd. Ringar och prickar kan göra ordet högre.
          </span>
          <span className={m.info}>
            {source.label} · {d.ss} har kontrollerats digitalt vid originalmått. Provskärning, borstning och
            lyft återstår.
          </span>
          {(d.ss === 'SS8' || d.ss === 'SS12') && (
            <span className={c.warn}>
              {d.ss === 'SS12' ? 'SS12 har preliminärt hålmått. ' : ''}Kalibrera {d.ss} på ditt material före
              produktion.
            </span>
          )}
        </>
      )}
    </div>
  );
}

function cardSpan(sheet: Extract<LetterPlan, { kind: 'cards' }>['sheets'][number]) {
  let left = Infinity,
    right = -Infinity;
  for (const card of sheet.cards)
    for (const point of card.points) {
      left = Math.min(left, card.x + point.x);
      right = Math.max(right, card.x + point.x);
    }
  return right - left + sheet.cards[0].points[0].d;
}

function Cards({
  plan,
  d,
  patch,
}: {
  plan: Extract<LetterPlan, { kind: 'cards' }>;
  d: LetterDesign;
  patch: Patch;
}) {
  const [page, setPage] = useState(0);
  const index = Math.min(page, plan.sheets.length - 1);
  const sheet = plan.sheets[index];
  const output = useMemo(() => {
    if (d.layout !== 'cards') return null;
    try {
      return {
        files: plan.sheets.map((s, i) => ({ name: 'klippark-' + (i + 1) + '.svg', data: cardSvg(s) })),
      };
    } catch (e) {
      return { issue: message(e) };
    }
  }, [plan, d.layout]);
  function save() {
    if (!output?.files || (d.budget > 0 && plan.dots.length > d.budget)) return;
    const name = filename(d.word) + '-' + d.ss + '-klippark';
    if (output.files.length === 1) download(output.files[0].data, 'image/svg+xml', name + '.svg');
    else download(archive(output.files), 'application/zip', name + '.zip');
  }
  return (
    <div className={c.stackSm}>
      <SheetPreview sheet={sheet} />
      <div className={m.info}>
        {plan.cards.length} kort · Yttermått {mm(sheet.width)} × {mm(sheet.height)} mm
        <br />
        {plan.placementIssue ? null : (
          <>
            Helt ord · {mm(dotBounds(plan.dots).w)} mm
            <br />
          </>
        )}
        Hål på arket · {mm(cardSpan(sheet))} mm i bredd
        <br />
        Korthöjd {mm(plan.cards[0].height)} mm · baslinje {mm(plan.cards[0].baseline)} mm
      </div>
      {plan.sheets.length > 1 && (
        <div className={c.between}>
          <button className={c.secondary} disabled={index === 0} onClick={() => setPage(index - 1)}>
            Förra
          </button>
          <span>
            {index + 1} / {plan.sheets.length}
          </span>
          <button
            className={c.secondary}
            disabled={index === plan.sheets.length - 1}
            onClick={() => setPage(index + 1)}
          >
            Nästa
          </button>
        </div>
      )}
      {d.layout === 'preview' ? (
        <>
          <span className={m.info}>
            Korten ligger kant i kant för att visa ordet. Välj klippark för att skära med mellanrum.
          </span>
          <button className={c.primary} onClick={() => patch({ layout: 'cards' })}>
            Gå till klippark
          </button>
        </>
      ) : (
        <>
          {output?.issue && (
            <div className={c.warn} role="alert">
              {output.issue}
            </div>
          )}
          <button
            className={c.primary}
            disabled={!output?.files || (d.budget > 0 && plan.dots.length > d.budget)}
            onClick={save}
          >
            <Download size={15} />
            {plan.sheets.length === 1
              ? 'Hämta klippark som SVG'
              : 'Hämta ' + plan.sheets.length + ' SVG-ark i ZIP'}
          </button>
          <span className={m.info}>
            Varje bokstav får en egen skärram. Baslinjen är bara en guide. Öppna i skala 100 % och provskär.
          </span>
        </>
      )}
    </div>
  );
}

export default function AlphabetPanel({ p, id, zone, change, draft: pending, remember }: Props) {
  const layer = p.layers.find((l) => l.id === id && l.letterDesign);
  const saved =
    layer?.letterDesign ??
    (pending ? editLetters(pending.letters ?? newWord, { word: pending.word }) : newWord);
  const [state, setState] = useState(() =>
      layer?.dots && Math.abs(dotBounds(layer.dots).w - layer.width) > 0.01
        ? { ...saved, widthOverride: layer.width }
        : saved,
    ),
    [budget, setBudget] = useState(saved.budget),
    [color, setColor] = useState(saved.color),
    [variant, setVariant] = useState(saved.variant);
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);
  const [comparing, setComparing] = useState(false);
  const draft = useMemo(
    () => (state.mode === 'own' || !state.glyphs.length ? state : { ...state, glyphs: [] }),
    [state],
  );
  const d = { ...draft, color, variant, budget };
  const localId = familyId(d);
  const local = familyFaces.find((face) => face.id === localId);
  const extra = sportExtra(d);
  const unavailable = local ? stencilIssue(d) : undefined;
  const results = useReview(draft);
  const active = results?.[d.ss],
    plan = active?.plan;
  const placementIssue = plan?.kind === 'cards' ? plan.placementIssue : undefined;
  const warp = d.mode === 'warp';
  const single = plan ? wordDots(plan, d).length : 0;
  const count = single * (layer?.pair ? 2 : 1);
  const over = d.budget > 0 && count > d.budget;
  const wordLayout = draft.layout === 'word';
  const minimum = useMemo(
    () => (plan?.kind === 'cards' && wordLayout ? minimumWordWidth(plan.dots) : null),
    [plan, wordLayout],
  );
  const patch: Patch = (edit) => {
    setIssue('');
    const next = editLetters(d, edit);
    setState(next);
    if (!layer) remember?.(next);
  };
  const uppercase = d.word
    .normalize('NFC')
    .toLocaleUpperCase(
      d.mode === 'registered' && d.source === 'original:line' && /\p{Script=Greek}/u.test(d.word)
        ? 'el'
        : 'sv-SE',
    );
  function selectMode(mode: LetterDesign['mode']) {
    const ss = sources.find((a) => a.id === state.source)?.sizes;
    patch({
      mode,
      ...(local && mode === 'own' ? { glyphs: [], tracking: 2 } : {}),
      ...(mode === 'registered' && ss && !ss.includes(state.ss) ? { ss: ss[0] } : {}),
      ...(mode === 'warp' ? { word: d.word.replaceAll('\n', ' ') } : {}),
    });
  }
  async function saveStencils(alphabet = false) {
    if (!local || busy || (!alphabet && (!plan || over || unavailable))) return;
    setBusy(true);
    setIssue('');
    try {
      const data = alphabet ? alphabetStencilZip(d) : await stencilZip(d);
      const name = filename(local.family + '-' + local.variant + '-' + (alphabet ? 'Alfabet' : d.word));
      download(data, 'application/zip', name + '-SS10.zip');
    } catch (e) {
      setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function apply(update: boolean) {
    if (!plan || busy) return;
    setBusy(true);
    setIssue('');
    try {
      const placed = await placeLetters(p, update ? layer?.id : undefined, d, plan, zone);
      if (!change(placed.project, placed.id))
        setIssue('Kunde inte lägga till texten. Kontrollera projektet.');
    } catch (e) {
      setIssue(message(e));
    } finally {
      setBusy(false);
    }
  }
  const switches = (
    <>
      <button
        className={c.link}
        disabled={
          uppercase === d.word && (!warp || !d.paired || d.second.toLocaleUpperCase('sv-SE') === d.second)
        }
        onClick={() =>
          patch({
            word: uppercase,
            ...(warp && d.paired ? { second: d.second.toLocaleUpperCase('sv-SE') } : {}),
          })
        }
      >
        Versaler
      </button>
      <div className={m.modes}>
        {(Object.keys(labels) as (keyof typeof labels)[]).map((mode) => (
          <button
            className={c.secondary}
            key={mode}
            aria-pressed={!local && d.mode === mode}
            onClick={() => selectMode(mode)}
          >
            {local && mode === 'registered' ? 'Fler typsnitt och schabloner' : labels[mode]}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <div className={c.stack}>
      {!warp && (
        <div className={c.segments}>
          {(Object.keys(layouts) as (keyof typeof layouts)[]).map((layout) => (
            <button key={layout} aria-pressed={d.layout === layout} onClick={() => patch({ layout })}>
              {layouts[layout]}
            </button>
          ))}
        </div>
      )}
      <label className={c.input}>
        {warp && d.paired ? 'Övre ord' : 'Din text'}
        {warp ? (
          <input
            spellCheck={false}
            value={d.word}
            maxLength={64}
            onChange={(e) => patch({ word: e.target.value })}
          />
        ) : (
          <textarea
            className={m.text}
            rows={1}
            value={d.word}
            maxLength={64}
            spellCheck={false}
            onChange={(e) => patch({ word: e.target.value })}
          />
        )}
      </label>
      {(d.mode === 'registered' || local) && (
        <FamilyPicker design={state === newWord ? { ...d, word: '' } : d} onPick={patch} />
      )}
      {local && (
        <div className={c.stackSm}>
          <small>
            {local.id === 'queen'
              ? 'A–Z och a–z. Skarvar läggs till mellan bokstäverna där det behövs.'
              : 'A–Z. Små bokstäver visas som stora.'}
            {local.id === 'sport-duo' && ' Lila kant och valfri färg i mitten.'}
          </small>
          {extra !== undefined && d.layout === 'word' && (
            <>
              <label className={c.input}>
                Extra bokstavsavstånd · {mm(extra)} mm
                <input
                  aria-label="Extra bokstavsavstånd"
                  aria-valuetext={mm(extra) + ' mm'}
                  type="range"
                  min={0}
                  max={15}
                  step={0.5}
                  value={extra}
                  onChange={(e) => patch(withSportExtra(d, +e.target.value))}
                />
              </label>
              <div className={c.between}>
                <button className={c.link} onClick={() => patch(withSportExtra(d, 0))}>
                  Förlagan · 0 mm
                </button>
                <button className={c.link} onClick={() => patch(withSportExtra(d, 5))}>
                  Standard · +5 mm
                </button>
              </div>
            </>
          )}
        </div>
      )}
      <div className={c.stackSm} aria-live="polite">
        {d.mode === 'registered' && (
          <div className={c.between}>
            <strong>
              {sources.find((a) => a.id === d.source)?.label} · {d.ss}
              {d.large ? ' · Stor' : ''}
            </strong>
            <button className={c.link} aria-haspopup="dialog" onClick={() => setComparing(true)}>
              Jämför stort
            </button>
          </div>
        )}
        {!active && <span className={m.info}>Mäter bokstäverna…</span>}
        {active?.issue && <div className={c.warn}>{active.issue}</div>}
        {active?.issue && active.bend && (
          <>
            <button
              className={c.secondary}
              onClick={() =>
                patch({ factor: active.bend!.factor, widthOverride: active.bend!.widthOverride })
              }
            >
              Anpassa för böjningen · {mm(active.bend.width)} mm bred
            </button>
            <span className={m.info}>Hålen behåller sin diameter.</span>
          </>
        )}
        {plan && (
          <>
            {plan.kind === 'warp' && (
              <div className={c.segments}>
                <button
                  aria-pressed={variant === 'stroke'}
                  onClick={() => {
                    setVariant('stroke');
                    patch({ variant: 'stroke' });
                  }}
                >
                  Mittlinje · {plan.preview.stroke.dots.length}
                </button>
                <button
                  aria-pressed={variant === 'outline'}
                  onClick={() => {
                    setVariant('outline');
                    patch({ variant: 'outline' });
                  }}
                >
                  Dubbel kontur · {plan.preview.outline.dots.length}
                </button>
              </div>
            )}
            {plan.kind === 'cards' && d.layout !== 'word' ? (
              <Cards plan={plan} d={d} patch={patch} />
            ) : (
              <WordPreview
                points={wordDots(plan, d)}
                color={color}
                name={'Strassord ' + d.word}
                frame={warp ? d : undefined}
              />
            )}
            {plan.kind === 'warp' && (
              <span className={m.info}>
                {variant === 'stroke' ? plan.preview.stroke.junctions + ' förgreningar kontrollerade. ' : ''}
                {plan.preview[variant].blocked} för täta placeringar bortvalda.
              </span>
            )}
            {plan.kind === 'cards' && plan.uppercase.length > 0 && (
              <small>Visas som versaler i den här källan · {plan.uppercase.join(' ')}</small>
            )}
            {plan.kind === 'cards' && plan.missing.length > 0 && (
              <span className={m.info}>
                Ringar och prickar har lagts till för {plan.missing.join(', ')}. Granska tecknen innan du
                skär.
              </span>
            )}
            {plan.kind === 'cards' && plan.factor > d.factor + 0.0001 && (
              <span className={m.info}>
                För att hålla hålen isär ökades avståndet till{' '}
                {plan.factor.toLocaleString('sv-SE', { maximumFractionDigits: 3 })}×. Hålstorleken är
                oförändrad.
              </span>
            )}
          </>
        )}
      </div>
      {plan && layer?.pair && (
        <small>
          Spegelpar · {single} stenar per ord, {count} totalt.
        </small>
      )}
      {over && (
        <small className={c.warn}>
          {count} stenar överstiger din budget på {d.budget}. Ändra ordet eller budgeten nedan.
        </small>
      )}
      {issue && (
        <div className={c.warn} role="alert">
          {issue}
        </div>
      )}
      {placementIssue && (
        <div className={c.warn} role="status">
          Justera under Helt ord innan du lägger texten på plagget. {placementIssue} Korten kontrolleras
          separat.
        </div>
      )}
      <button
        disabled={!plan || over || busy || layer?.locked || !!placementIssue}
        className={c.primary}
        onClick={() => void apply(!!layer)}
      >
        {layer?.letterDesign?.seam
          ? 'Räta ut och uppdatera'
          : layer
            ? 'Uppdatera texten'
            : 'Lägg ordet på plagget'}
      </button>
      {local && (
        <div className={c.stackSm}>
          <button
            className={c.secondary}
            disabled={!plan || over || busy || !!unavailable}
            onClick={() => void saveStencils()}
          >
            <Download size={15} aria-hidden="true" /> Hämta schabloner och passningsguide
          </button>
          <span className={m.info}>
            {unavailable ??
              'ZIP med återanvändbara SVG-kort och passningsguide. Skriv ut på liggande A4 i 100 %.'}
          </span>
          <button className={c.secondary} disabled={busy} onClick={() => void saveStencils(true)}>
            <Download size={15} aria-hidden="true" /> Hämta hela alfabetet
          </button>
          <span className={m.info}>
            Originalkort för SS10.{' '}
            {localId === 'queen'
              ? 'Skarvarna finns i ordets ZIP.'
              : localId === 'sport-duo'
                ? 'Ett kort per färg och bokstav.'
                : 'Ett kort per bokstav.'}
          </span>
          {!!unavailable &&
            d.layout === 'word' &&
            !d.seam &&
            (d.widthOverride > 0 || d.factor !== 1 || d.bend !== 0 || d.ss !== 'SS10') && (
              <button
                className={c.link}
                onClick={() => patch({ bend: 0, factor: 1, widthOverride: 0, ss: 'SS10' })}
              >
                Räta ut och återställ kortmåtten
              </button>
            )}
        </div>
      )}
      {d.mode === 'registered' ? (
        <SourcePicker
          design={d}
          example={state === newWord}
          patch={patch}
          copies={layer?.pair ? 2 : 1}
          comparison={{ active: comparing, set: setComparing }}
        >
          {switches}
        </SourcePicker>
      ) : (
        switches
      )}
      {(warp || d.layout === 'word') && d.widthOverride > 0 && (
        <div className={c.stackSm}>
          <span className={m.info}>
            Behåll lagrets bredd, {mm(d.widthOverride)} mm. Hålstorleken är låst.
          </span>
          <button className={c.secondary} onClick={() => patch({ widthOverride: 0 })}>
            Använd originalbredd
          </button>
        </div>
      )}
      {d.mode !== 'registered' && !local && (
        <Options
          label="Stenstorlek"
          value={d.ss}
          values={Object.fromEntries(
            sizes.map((size) => [size, size + ' · hål ' + holes[size].toLocaleString('sv-SE') + ' mm']),
          )}
          onChange={(ss) => patch({ ss })}
        />
      )}
      {d.mode === 'own' && !local && <AlphabetSource design={d} patch={patch} />}
      {warp && <Curves d={d} patch={patch} />}
      {minimum !== null && (
        <button
          className={c.secondary}
          disabled={minimum > 5000}
          onClick={() => patch({ widthOverride: minimum })}
        >
          Minsta bredd · {minimum.toLocaleString('sv-SE')} mm
        </button>
      )}
      <div className={c.stackSm}>
        <NumberBox
          label="Stenbudget för texten · 0 är fritt"
          value={d.budget}
          min={0}
          max={40000}
          step={1}
          onChange={(value) => {
            setBudget(value);
            if (!layer) remember?.({ ...d, budget: value });
          }}
        />
        {over && (
          <>
            <div role="status" className={c.warn}>
              Texten har {count} stenar. Alla finns kvar. Ändra texten eller höj budgeten från {d.budget}.
            </div>
            <button
              className={c.secondary}
              disabled={count > 40000}
              onClick={() => {
                setBudget(count);
                if (!layer) remember?.({ ...d, budget: count });
              }}
            >
              Tillåt alla {count} stenar
            </button>
          </>
        )}
      </div>
      {d.mode === 'registered' && <MeasureSizes d={d} patch={patch} results={results} />}
      <AlphabetKit
        measuring={!active}
        key={[
          d.mode,
          d.source,
          d.ss,
          d.large,
          d.factor,
          d.pad,
          d.minWidth,
          d.cardGap,
          d.radius,
          d.extraHeight,
        ].join()}
        d={d}
      />
      {!warp && <LetterSettings d={d} patch={patch} />}
      <Palette
        label="Stenfärg"
        value={color}
        set={(value) => {
          setColor(value);
          if (!layer) remember?.({ ...d, color: value });
        }}
      />
      {!over && plan?.kind === 'cards' && d.layout === 'word' && (
        <WordTools p={p} id={id} change={change} design={d} parts={plan.parts} dots={plan.dots} />
      )}
      {layer && (
        <span className={m.info}>
          {layer.letterDesign?.seam
            ? 'Välj Uppdatera längs söm för att behålla sömbanan. Räta ut tar bort banan.'
            : 'Uppdatera bygger om bokstäverna på samma plats.'}{' '}
          Manuella stenändringar ersätts.
        </span>
      )}
      {!warp && d.layout !== 'word' && (
        <span className={m.info}>
          På plagget sparas ordet och kortinställningarna. Hämta ramarna via Klippark.
        </span>
      )}
      {layer && (
        <button
          className={c.secondary}
          disabled={!plan || (d.budget > 0 && single > d.budget) || busy || !!placementIssue}
          onClick={() => void apply(false)}
        >
          Lägg till som nytt lager
        </button>
      )}
    </div>
  );
}
