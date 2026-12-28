import { Activity, useDeferredValue, useMemo, useState } from 'react';
import Image from 'next/image';
import type { FocusArea } from '@/src/lib/rhinestone-engine/studio3/portrait';
import { portraitStudy } from '@/src/lib/rhinestone-engine/studio3/portraitStudy';
import { placementStats } from '@/src/lib/rhinestone-engine/studio3/quality';
import { getRecommendedHoleDiameter } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { composite, restore, openings } from './detailTools';
import DetailPanel from './DetailPanel';
import { imageLimits, sizes } from '../../../studio2/atelierRecipes';
import { rasterVariant, type Recipe, type ImageSettings } from './ideas';
import type { Reflow } from './composition';
import type { Picture, DotScan } from './pictures';
import PatternConversion from './PatternConversion';
import { trimArtwork } from './artwork';
import { Apply, Preview, Result, type Actions } from './Preview';
import { assess, recommend, widthChoices, type Available } from './recommend';
import c from './ideas.module.css';
import q from './ImageQuality.module.css';

const modes = {
  detail: ['Detaljer', 'Följ även små linjer och ljusa mellanrum. Passar ansikten och tunna sömmar.'],
  fill: ['Fylld', 'Täck färgytor med täta rader. Passar kraftiga silhuetter.'],
  contour: ['Kontur', 'Följ linjer runt former och öppningar. Passar enkla teckningar.'],
};
type Quality = ReturnType<typeof rasterVariant>['quality'];
type Variant = Partial<ReturnType<typeof rasterVariant>> & {
  key: keyof typeof modes;
  error?: string;
  reflow?: Reflow;
  inspect?: (width: number) => ReturnType<typeof rasterVariant>;
};
const mm = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
function WidthStudy({
  current,
  rec,
  available,
  value,
  choose,
}: {
  current: Variant;
  rec: ReturnType<typeof recommend>;
  available?: Available;
  value: number;
  choose: (width: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const widths = widthChoices(rec);
  const options = useMemo(() => {
    if (!open || !current.inspect) return [];
    return widthChoices(rec).map((width) => {
      try {
        const { item, quality, fullCount } = current.inspect!(width);
        const dots = item.dots!;
        if (available && ((item.width ?? 0) > available.width || (item.height ?? 0) > available.height)) {
          return { width, error: 'Hålens ytterkanter når utanför den valda ytan.' };
        }
        return { width, item, quality, fullCount, count: dots.length, gap: placementStats(dots).minimumGap };
      } catch (e) {
        return {
          width,
          error:
            e instanceof Error && !e.message.startsWith('createRaster')
              ? e.message
              : 'Prova en mindre bredd eller större stenar.',
        };
      }
    });
  }, [current, open, rec, available]);
  if (!widths.length)
    return (
      <small className={c.alert} role="alert">
        Ingen bredd ryms för hela bildramen. Bilden behöver minst 40 × {mm(40 * rec.aspectInverse)} mm.
        {available &&
          ' På ' +
            available.label +
            ' finns ' +
            mm(available.width) +
            ' × ' +
            mm(available.height) +
            ' mm.'}{' '}
        Hålfältet kan ändå få plats om bilden har stora marginaler. Beskär tomma kanter eller välj en större
        yta.
      </small>
    );
  if (!current.inspect) return null;
  return (
    <div className={c.stack}>
      <button type="button" className={c.secondary} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Dölj bredder' : 'Jämför bredder'}
      </button>
      {open && (
        <>
          <small>
            Samma stenstorlek och inställningar{available ? ' på ' + available.label : ''}. Bildmått
            inkluderar marginaler. Förlusten gäller mätpunkter på smala linjer och i glipor.
          </small>
          {options.map(({ width, item, quality, count, fullCount, gap, error }) => {
            if (!item || !quality)
              return (
                <small key={width} className={c.alert}>
                  {width} mm · {error}
                </small>
              );
            const samples = quality.lines?.samples ?? 0,
              gaps = quality.open?.samples ?? 0;
            return (
              <button
                key={width}
                type="button"
                className={q.widthOption}
                aria-label={'Välj bildbredd ' + width + ' mm'}
                aria-pressed={width === value}
                onClick={() => choose(width)}
              >
                <Preview item={item} small square />
                <span>
                  <strong>
                    {width} × {mm(width * rec.aspectInverse)} mm · {item.ss}
                  </strong>
                  <small>
                    Hålfält {mm(item.width!)} × {mm(item.height!)} mm
                  </small>
                  <small>
                    {count.toLocaleString('sv-SE')} stenar{' '}
                    {fullCount > count ? 'av ' + fullCount.toLocaleString('sv-SE') : ''}
                  </small>
                  <small>
                    {gap === null
                      ? 'En enda sten'
                      : 'Kantavstånd minst ' +
                        gap.toLocaleString('sv-SE', { maximumFractionDigits: 3 }) +
                        ' mm'}
                  </small>
                  {samples > 0 && (
                    <small>
                      Linjer utan sten · {quality.lines!.lost} av {samples}
                    </small>
                  )}
                  {gaps > 0 && (
                    <small>
                      Täckta glipor · {quality.open!.lost} av {gaps}
                    </small>
                  )}
                  {quality.corners && (
                    <small>
                      Möjliga hörn utan sten · {quality.corners.lost} av {quality.corners.samples}
                    </small>
                  )}
                  {!samples && !gaps && !quality.corners && <small>Inga smala detaljer att mäta.</small>}
                </span>
              </button>
            );
          })}
          {!!options.length && options.every((o) => !o.item) && (
            <small role="alert">
              Inget förslag gick att använda med de valda inställningarna. Justera mått eller tröskelvärde.
            </small>
          )}
        </>
      )}
    </div>
  );
}
function balance(quality: Quality) {
  if (!quality?.lines || quality.lines.samples < 12) return;
  const { percent: line } = quality.lines;
  if (!quality.open || quality.open.samples < 12) return line;
  const { percent: open } = quality.open;
  return Math.round((2 * line * open) / (line + open || 1));
}
function Measures({ quality }: { quality: Quality }) {
  if (!quality) return null;
  return (
    <div className={q.measures}>
      {quality.lines && (
        <span>
          Linjer <strong>{quality.lines.percent} %</strong>
        </span>
      )}
      {quality.open && (
        <span>
          Fria glipor <strong>{quality.open.percent} %</strong>
        </span>
      )}
      {quality.corners && (
        <span>
          Hörn <strong>{quality.corners.percent} %</strong>
        </span>
      )}
      {!quality.lines && !quality.open && !quality.corners && (
        <span>Inga smala linjer eller glipor att mäta.</span>
      )}
    </div>
  );
}
const thresholds = (invert: boolean) =>
  invert
    ? 'Höj värdet för att bara ta med de ljusaste partierna.'
    : 'Höj värdet för att få med ljusare linjer.';
type Props = Actions & {
  picture: Picture & { settings?: ImageSettings };
  generated: boolean;
  source?: Picture;
};
export default function Conversion(props: Props) {
  const { picture } = props;
  const [keep, setKeep] = useState(!!picture.pattern);
  const [both, setBoth] = useState(false);
  const [scan, updateScan] = useState<DotScan | undefined>(picture.scan);
  const [page, setPage] = useState(String(picture.correction?.measure?.width ?? ''));
  function selectDots(next: boolean) {
    if (next !== keep) setBoth(true);
    setKeep(next);
  }
  return (
    <>
      <div className={c.cols}>
        <button type="button" className={c.chip} aria-pressed={keep} onClick={() => selectDots(true)}>
          Befintliga prickar
        </button>
        <button type="button" className={c.chip} aria-pressed={!keep} onClick={() => selectDots(false)}>
          Tolka om bilden
        </button>
      </div>
      <small>
        {keep
          ? 'Kontrollera en sten per prick. För foton och teckningar väljer du Tolka om bilden.'
          : 'Bygg nya stenrader från linjer och ytor. Har bilden redan prickar? Välj Befintliga prickar för att granska dem.'}
      </small>
      {(keep || both) && (
        <Activity mode={keep ? 'visible' : 'hidden'}>
          <div className={c.stack}>
            <PatternConversion {...props} page={page} setPage={setPage} updateScan={updateScan} />
          </div>
        </Activity>
      )}
      {(!keep || both) && (
        <Activity mode={keep ? 'hidden' : 'visible'}>
          <div className={c.stack}>
            <RasterConversion
              {...props}
              page={Number(page.replace(',', '.'))}
              scan={scan}
              inspectDots={() => selectDots(true)}
            />
          </div>
        </Activity>
      )}
    </>
  );
}
function RasterConversion({
  picture,
  generated,
  source,
  available,
  page,
  scan,
  inspectDots,
  ...actions
}: Props & { page: number; scan?: DotScan; inspectDots: () => void }) {
  const [baseThreshold, setBaseThreshold] = useState(picture.initial?.threshold ?? 165);
  const [strongThreshold, setStrongThreshold] = useState(128);
  const [invert, setInvert] = useState(picture.pattern?.inverted ?? picture.initial?.invert ?? false);
  const [trim, setTrim] = useState(false);
  const [color, setColor] = useState(false);
  const [compare, setCompare] = useState(false);
  const [mode, setMode] = useState<keyof typeof modes>('detail');
  const [portrait, setPortrait] = useState(false);
  const [density, setDensity] = useState(55);
  const shade = useDeferredValue(density);
  const [limit, setLimit] = useState(String(picture.settings?.budget ?? ''));
  const [choseLimit, setChoseLimit] = useState(false);
  const budget = limit.trim() ? Number(limit) : undefined;
  const [restored, setRestored] = useState(false);
  const threshold = restored ? strongThreshold : baseThreshold;
  const setThreshold = restored ? setStrongThreshold : setBaseThreshold;
  const [areas, setAreas] = useState<FocusArea[]>([]);
  const art = useMemo(() => {
    const source = picture.raw ? composite(picture.raw, invert) : picture.image;
    return restored ? restore(source) : source;
  }, [picture, restored, invert]);
  const url = useMemo(() => {
    if (art === picture.image || typeof document === 'undefined') return picture.preview;
    const canvas = document.createElement('canvas');
    canvas.width = art.widthPx;
    canvas.height = art.heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return picture.preview;
    const data = ctx.createImageData(art.widthPx, art.heightPx);
    data.data.set(art.rgba);
    ctx.putImageData(data, 0, 0);
    return canvas.toDataURL('image/png');
  }, [art, picture]);
  const [ss, setSs] = useState<Recipe['ss']>(picture.settings?.ss ?? 'SS6');
  const level = useDeferredValue(threshold);
  const pending = level !== threshold || (mode === 'detail' && portrait && density !== shade);
  const frame = useMemo(() => {
    try {
      const image = trim ? trimArtwork(art, level, invert) : art;
      const left = 'left' in image ? Number(image.left) : 0,
        top = 'top' in image ? Number(image.top) : 0;
      const focus = areas
        .map((a) => ({
          x: (a.x * art.widthPx - left) / image.widthPx,
          y: (a.y * art.heightPx - top) / image.heightPx,
          rx: Math.min(1, (a.rx * art.widthPx) / image.widthPx),
          ry: Math.min(1, (a.ry * art.heightPx) / image.heightPx),
        }))
        .filter((a) => a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1);
      return { image, focus, left, top };
    } catch {
      return {
        image: picture.image,
        warning: 'Det markerade området är tomt. Ändra tröskelvärdet eller invertera.',
      };
    }
  }, [art, areas, picture, level, invert, trim]);
  const spans = useMemo(() => openings(frame.image, level, invert), [frame.image, level, invert]);
  const info = useMemo(() => assess(frame.image, level, invert), [frame, level, invert]);
  const rec = useMemo(() => recommend(info, ss, available, mode !== 'detail'), [info, ss, available, mode]);
  const [value, setWidth] = useState(
    String(picture.settings?.width ?? picture.correction?.measure?.width ?? rec.suggested)
  );
  const narrow = spans.filter((s) => s * Number(value) < rec.pitch).length;
  const nativeWidth = (frame.image.widthPx * picture.image.widthPx) / art.widthPx;
  const low = Number(value) > 0 && (nativeWidth * rec.pitch) / Number(value) < 4;
  const requested = compare ? 'all' : mode;
  const options = useMemo(() => {
    const keys = requested === 'all' ? (Object.keys(modes) as (keyof typeof modes)[]) : [requested];
    const width = Number(value);
    let shared: ReturnType<typeof portraitStudy> | undefined;
    return keys.map((key): Variant => {
      try {
        if (frame.warning) throw Error(frame.warning);
        if (budget !== undefined && (!Number.isInteger(budget) || budget < 40 || budget > imageLimits.budget))
          throw Error('Välj en gräns mellan 40 och 40 000 stenar, eller töm fältet.');
        const multi = key === 'fill' && color;
        const generate = (size: number, inspect = false) => {
          if (!Number.isFinite(size) || size < 40 || size > imageLimits.width)
            throw Error('Välj en bildbredd mellan 40 och 1 200 mm.');
          if (size * frame.image.heightPx > 1200 * frame.image.widthPx)
            throw Error('Bilden blir för hög. Välj en mindre bredd.');
          const prepare = () =>
            portraitStudy(frame.image, {
              width: size,
              d: getRecommendedHoleDiameter(ss),
              threshold: level,
              invert,
              focus: frame.focus,
            });
          const study =
            size === width
              ? (shared ??= prepare())
              : inspect || (portrait && key === 'detail')
                ? prepare()
                : undefined;
          const result = rasterVariant({
            image: frame.image,
            name: picture.name,
            width: size,
            ss,
            threshold: level,
            invert,
            contour: key === 'detail' ? 'detail' : key === 'contour',
            budget,
            colors: multi ? 3 : 1,
            focus: frame.focus,
            study,
            density: portrait && key === 'detail' ? shade : undefined,
          });
          return { ...result, item: { ...result.item, ss, showColors: multi } };
        };
        const sample = (size: number) => generate(size).item;
        const inspect = (size: number) => generate(size, true);
        try {
          const result = generate(width);
          return {
            key,
            ...result,
            reflow: { width, sample },
            inspect: (size) => (size === width ? result : inspect(size)),
          };
        } catch (e) {
          return {
            key,
            inspect,
            error:
              e instanceof Error && !e.message.startsWith('createRaster')
                ? e.message
                : 'Välj större stenar eller minska bredden.',
          };
        }
      } catch (e) {
        return {
          key,
          error:
            e instanceof Error && !e.message.startsWith('createRaster')
              ? e.message
              : 'Välj större stenar eller minska bredden.',
        };
      }
    });
  }, [frame, picture.name, value, ss, level, invert, requested, budget, color, portrait, shade]);
  const dotsForComparison = useMemo(() => {
    const width = Number(value);
    const source = scan ?? picture.pattern;
    if (!compare || !source || !Number.isFinite(width) || width < 40 || width > 1200) return;
    const observations = 'candidates' in source ? source.candidates : source.points;
    const d = getRecommendedHoleDiameter(ss);
    const height = (width * frame.image.heightPx) / frame.image.widthPx;
    const dots = observations
      .map((point) => ({
        x: (((point.x / source.widthPx) * art.widthPx - (frame.left ?? 0)) * width) / frame.image.widthPx,
        y: (((point.y / source.heightPx) * art.heightPx - (frame.top ?? 0)) * width) / frame.image.widthPx,
        d,
        ss,
        color: '#ecf3ff',
      }))
      .filter((pt) => pt.x >= 0 && pt.y >= 0 && pt.x <= width && pt.y <= height);
    if (dots.length) return { name: 'Befintliga prickar', dots, width, height, displayHoles: true };
  }, [compare, scan, picture.pattern, value, ss, art, frame]);
  const current = options.find((option) => option.key === mode)!;
  const { item, error, reflow, quality, fullCount } = current;
  // Risks are measured in the cropped frame. The editable map always
  // presents the full source, just like the manual focus rings.
  const original = ({ x, y }: { x: number; y: number }) => ({
    x: (x * frame.image.widthPx + (frame.left ?? 0)) / art.widthPx,
    y: (y * frame.image.heightPx + (frame.top ?? 0)) / art.heightPx,
  });
  const risks =
    quality && !pending
      ? {
          lines: quality.lines?.missed.map(original) ?? [],
          gaps: quality.open?.missed.map(original) ?? [],
        }
      : undefined;
  const ranked = options
    .map(({ key, quality }) => ({ key, score: balance(quality) }))
    .filter((o) => o.score !== undefined)
    .sort((a, b) => b.score! - a.score!);
  const best = ranked.length > 1 && ranked[0].score! > ranked[1].score! ? ranked[0].key : undefined;
  const limited = !!budget && !!fullCount && fullCount > budget && item?.dots?.length === budget;
  const palette = item?.showColors ? [...new Set(item.dots?.map((d) => d.color))] : [];
  const overflow =
    available && item && ((item.width ?? 0) > available.width || (item.height ?? 0) > available.height);
  const sheet = item && Math.max(item.width ?? 0, item.height ?? 0) > 274;
  const fitting = useMemo(() => {
    if (!overflow || !current.inspect || !available || pending) return;
    for (const size of widthChoices(rec).reverse()) {
      if (size >= Number(value)) continue;
      try {
        const { item: test } = current.inspect(size);
        if (test.width! <= available.width && test.height! <= available.height) return size;
      } catch {
        continue;
      }
    }
  }, [current, available, overflow, pending, value, rec]);
  function dimensions(mm: number) {
    return mm + ' × ' + Math.round(mm / info.aspect) + ' mm';
  }
  const sizesToTry = widthChoices(rec).map((size, i) => ({
    mm: size,
    label:
      size === rec.fit && available
        ? available.label
        : size === rec.sheet
          ? 'Ett ark'
          : size === rec.large
            ? 'Större motiv'
            : i === 0
              ? 'Mindre'
              : 'Mellan',
  }));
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
        <div className={c.row}>
          <strong>Från bild till strass</strong>
          <button
            className={c.link}
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            {compare ? 'Dölj jämförelse' : 'Jämför tre förslag'}
          </button>
        </div>
        <small>
          Välj ett utseende. Förslaget uppdateras direkt. Granska det innan du lägger till det på plagget.
        </small>
        {compare && (
          <small>
            Samma bildutsnitt och skala · {ss} · {value} mm.{' '}
            {dotsForComparison &&
              'Befintliga prickar visar källans centrum. Granska deras mått och färger före placering.'}
          </small>
        )}
        <div
          className={c.options}
          style={dotsForComparison ? { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' } : undefined}
        >
          {dotsForComparison && (
            <button
              type="button"
              className={c.variant}
              onClick={inspectDots}
              aria-label="Granska befintliga prickar"
            >
              <Preview item={dotsForComparison} small />
              Befintliga prickar
              <small>{dotsForComparison.dots.length.toLocaleString('sv-SE')} st</small>
            </button>
          )}
          {(Object.keys(modes) as (keyof typeof modes)[]).map((m) => {
            const other = options.find((o) => o.key === m);
            return (
              <button
                key={m}
                aria-label={modes[m][0]}
                className={compare ? c.variant : c.chip}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {compare && other?.comparison && <Preview item={other.comparison} small />}
                {modes[m][0]}
                {m === 'detail' && portrait && compare && <small>Porträtt</small>}
                {compare && (
                  <small>
                    {other?.item ? other.item.dots?.length.toLocaleString('sv-SE') + ' st' : 'Justera'}
                  </small>
                )}
                {compare && other?.quality?.lines && <small>Linjer {other.quality.lines.percent} %</small>}
                {compare && other?.quality?.open && <small>Fria glipor {other.quality.open.percent} %</small>}
                {compare && other?.quality?.corners && <small>Hörn {other.quality.corners.percent} %</small>}
              </button>
            );
          })}
        </div>
        {best &&
          (best === mode ? (
            <small>Valt förslag följer bildens smala detaljer bäst enligt mätningen.</small>
          ) : (
            <button type="button" className={c.secondary} onClick={() => setMode(best)}>
              Välj {modes[best][0]} · bäst för smala detaljer i mätningen
            </button>
          ))}
        <small>{modes[mode][1]}</small>
        {mode === 'detail' && (
          <div className={q.portrait}>
            <label className={c.check}>
              <input type="checkbox" checked={portrait} onChange={(e) => setPortrait(e.target.checked)} />
              Porträtt · linjer och skuggor
            </label>
            {portrait && (
              <>
                <label>
                  Täthet i skuggor · {density} %
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={density}
                    onChange={(e) => setDensity(Number(e.target.value))}
                  />
                </label>
                <small>
                  Färre stenar på stora ytor ger plats åt linjer och ögon. Markera viktiga delar under
                  Prioritera ögon och små detaljer.
                </small>
              </>
            )}
          </div>
        )}
        {mode === 'fill' && (
          <label className={c.check}>
            <input type="checkbox" checked={color} onChange={(e) => setColor(e.target.checked)} />
            Hämta upp till tre färger från bilden
          </label>
        )}
        {!!palette.length && (
          <div className={c.examples}>
            {palette.map((hex) => (
              <span key={hex} className={c.swatch}>
                <i style={{ backgroundColor: hex }} />
                {hex}
              </span>
            ))}
          </div>
        )}
      </div>
      {low && (
        <small>
          Få bildpunkter per sten. Kontrollera tunna linjer i förstoring och prova Förstärk svaga detaljer.
        </small>
      )}
      <DetailPanel
        picture={picture}
        areas={areas}
        select={(v) => {
          setAreas(v);
          setMode('detail');
        }}
        restored={restored}
        toggle={() => setRestored(!restored)}
        url={url}
        scale={art.widthPx / picture.image.widthPx}
        risks={risks}
      />
      {areas.length > 0 && mode !== 'detail' && (
        <small>Markeringarna är pausade. Välj Detaljer för att använda dem.</small>
      )}
      {mode === 'detail' && frame.focus && frame.focus.length < areas.length && (
        <small>Beskärningen utesluter en eller flera markeringar.</small>
      )}
      {item && (
        <div aria-busy={pending} style={{ opacity: pending ? 0.6 : 1 }}>
          <Result item={{ ...item, name: 'Strassförslag' }} original={picture.preview} />
        </div>
      )}
      {quality && (
        <div className={q.assessment}>
          <strong>{compare ? 'Så jämförs förslagen' : 'Detaljer i förslaget'}</strong>
          {!compare && <Measures quality={quality} />}
          {limited && (
            <>
              <small>
                Du använder hela gränsen på {budget.toLocaleString('sv-SE')} stenar.{' '}
                {fullCount.toLocaleString('sv-SE')} platser fanns före urvalet.
              </small>
              <button type="button" className={c.secondary} onClick={() => setLimit('')}>
                Prova utan stengräns
              </button>
            </>
          )}
          {quality.lines && quality.lines.percent < 75 && !limited && (
            <small>
              En del tunna linjer saknar stenar. Prova större bildbredd eller markera det du vill behålla.
            </small>
          )}
          {quality.open && quality.open.percent < 75 && (
            <small>Granska smala glipor i förstoring. De kan växa ihop.</small>
          )}
          <details>
            <summary>Hur mäts detaljerna?</summary>
            <small>
              Studion läser bilden vågrätt och lodrätt vid ditt tröskelvärde. Linjer visar andelen mätpunkter
              längs tunna streck som har en sten inom ¾ stensteg. Fria glipor visar andelen mätpunkter i smala
              mellanrum som ligger utanför alla hål. Hörn är en uppskattning av hur många spetsar och
              ytterhörn som har en sten inom ¾ stensteg. Jämför flera bredder om en spets saknas.
            </small>
            <small>
              Rådet väger samman båda andelarna när det finns minst tolv mätpunkter av varje sort. Annars
              används bara linjer om de har minst tolv. Granska alltid motivet och provskär.
            </small>
          </details>
        </div>
      )}
      <div className={c.stack}>
        <div className={c.row}>
          <strong>Lokal bildanalys</strong>
          {!!sizesToTry.length && (
            <button type="button" className={c.link} onClick={() => setWidth(String(rec.suggested))}>
              Använd {rec.suggested} mm
            </button>
          )}
        </div>
        {!!spans.length && Number(value) > 0 && (
          <small>
            {narrow
              ? 'Öppningar i riskzonen · ' +
                narrow +
                ' av ' +
                spans.length +
                ' är smalare än ett stensteg (' +
                rec.pitch.toFixed(2).replace('.', ',') +
                ' mm). Prova större bredd eller mindre stenar.'
              : 'Inga av de ' + spans.length + ' uppmätta öppningarna är smalare än ett stensteg.'}{' '}
            Granska alltid formerna i förstoring.
          </small>
        )}
        {rec.fine && (
          <small>Tunna linjer kan försvinna. Välj Detaljer och SS6 eller jämför ett större motiv.</small>
        )}
        {!!sizesToTry.length && (
          <div
            className={c.options}
            style={{ gridTemplateColumns: 'repeat(' + sizesToTry.length + ',minmax(0,1fr))' }}
          >
            {sizesToTry.map(({ label, mm }) => (
              <button
                className={c.size}
                key={mm}
                type="button"
                aria-pressed={Number(value) === mm}
                onClick={() => setWidth(String(mm))}
              >
                <strong>{label}</strong>
                <small>{dimensions(mm)}</small>
              </button>
            ))}
          </div>
        )}
        <WidthStudy
          current={current}
          rec={rec}
          available={available}
          value={Number(value)}
          choose={(width) => setWidth(String(width))}
        />
        {!trim && page >= 40 && page <= rec.maxWidth && page !== Number(value) && (
          <button type="button" className={c.secondary} onClick={() => setWidth(String(page))}>
            Använd prickbildens bredd · {mm(page)} mm
          </button>
        )}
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
        {(picture.initial?.transparent || picture.initial?.invert) && (
          <small>
            {picture.initial.transparent ? 'Genomskinlig bakgrund. ' : ''}
            {picture.initial.invert
              ? 'Förslaget börjar med bildens ljusa partier.'
              : 'Genomskinliga delar visas på vitt.'}
          </small>
        )}
        <label className={c.check}>
          <input type="checkbox" checked={invert} onChange={() => setInvert(!invert)} />
          Invertera · välj ljusa partier
        </label>
        <label className={c.check}>
          <input type="checkbox" checked={trim} onChange={(e) => setTrim(e.target.checked)} />
          Beskär tomma kanter före måttsättning
        </label>
        {trim && <small>Bredden gäller den valda delen av bilden. Originalet finns kvar.</small>}
      </div>
      <label>
        Stengräns per motiv (valfritt)
        <input
          type="number"
          min={40}
          max={imageLimits.budget}
          value={limit}
          placeholder="Automatisk"
          onChange={(e) => {
            setChoseLimit(true);
            setLimit(e.target.value);
          }}
        />
      </label>
      <small>
        Om du anger en gräns väljer studion ut så många stenar som ryms inom den. Töm fältet för att behålla
        hela förslaget.
      </small>
      {!!budget && (
        <button className={c.chip} type="button" onClick={() => setLimit('')}>
          Ta bort gränsen på {budget.toLocaleString('sv-SE')} stenar
        </button>
      )}
      {pending ? (
        <small role="status">Uppdaterar…</small>
      ) : item ? (
        <>
          {overflow && (
            <div className={c.alert}>
              Motivet ryms inte på vald yta ({available.label}, {Math.round(available.width)} ×{' '}
              {Math.round(available.height)} mm).
              {fitting && (
                <button className={c.secondary} type="button" onClick={() => setWidth(String(fitting))}>
                  Anpassa till placeringen
                </button>
              )}
            </div>
          )}
          <small>
            {sheet ? 'Kan behöva delas upp på flera ark. ' : ''}Måtten visar stenarnas yta. Du får ett eget
            strasslager.
          </small>
          {!!budget && !choseLimit && (limited || actions.onStage) ? (
            <>
              {!limited && <small>Gränsen följer med om du förstorar bilden i ett bildpar.</small>}
              <button type="button" className={c.secondary} onClick={() => setChoseLimit(true)}>
                {limited ? 'Godkänn urvalet av ' : 'Använd stengränsen på '}
                {budget.toLocaleString('sv-SE')} stenar
              </button>
            </>
          ) : (
            <Apply {...actions} items={[item]} reflow={reflow} outside={!!overflow} />
          )}
        </>
      ) : (
        <p role="alert" className={c.alert}>
          {error}
        </p>
      )}
    </>
  );
}
