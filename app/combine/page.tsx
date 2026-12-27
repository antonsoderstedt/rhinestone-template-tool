'use client';

import Link from 'next/link';
import { combineInStudio3, studio3Default } from '../lib/studioRoutes';
import dynamic from 'next/dynamic';
import { hasVisibleArtwork } from '../htv/htvGeometry';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Download, Gem, Move, Shirt, SwatchBook, Undo2 } from 'lucide-react';
import { getMatFit } from '../components/exportDialogHelpers';
import { ProductionCheck } from '../components/ProductionCheck';
import { useLanguage, useT } from '../lib/i18n';
import { isHtvDesignEntry, readWorkspaceVault, type HtvDesignEntry } from '../lib/workspaceVault';
import { readPlans, type SavedPlan } from '../garment/measuredPlans';
import { HTV_PLACEMENT_ZONES } from '../htv/htvPlacementZones';
import * as wardrobe from '../../studio2/wardrobe';
import { listCombinedStones, readCombinedStones, type CombinedStones } from '../../studio2/combinedStones';
import { emptyLayout, readLayouts, storeLayout, type Layout } from './layoutStorage';
import { combinedLayout, cutVinyl, fitsRect, stoneBox } from './project';
import { pressKit, layoutVersion, stonePicture, svgUri } from './pressKit';
import styles from './combine.module.css';
import { coversVinyl, garmentLabel } from './garment';

const zero = { w: 0, h: 0 };
const Studio3Combine = dynamic(() => import('./Studio3Combine'));
const round = (n: number) => Math.round(n * 100) / 100;
type Vinyl = Awaited<ReturnType<typeof cutVinyl>>;

function zonesFor(p: Layout) {
  const { w, h } = wardrobe.dimensions(p.model, p.size, p.side);
  return wardrobe.placements(p.model, p.side === 'back', w, h);
}

function forStone(stone?: CombinedStones): Partial<Layout> {
  if (!stone) return {};
  if (!stone.model || !Object.hasOwn(wardrobe.models, stone.model)) return { side: stone.side };
  return {
    model: stone.model,
    size: wardrobe.sizeFor(stone.model, stone.size),
    side: stone.side,
    zone: stone.zone ?? '',
  };
}

function normalize(p: Layout) {
  const zones = zonesFor(p);
  return {
    ...p,
    size: wardrobe.sizeFor(p.model, p.size),
    zone: Object.hasOwn(zones, p.zone) ? p.zone : Object.keys(zones)[0],
  };
}

export default function CombinePage() {
  const [modern, setModern] = useState<{ projectKey: string; revision: string }>();
  const sv = useLanguage() === 'sv';
  const t = useT();
  const tr = (a: string, b: string) => (sv ? a : b);
  const labelFor = (s: string) => garmentLabel(s, sv);
  const mm = (n: number) => String(round(n)).replace('.', sv ? ',' : '.');
  const [designs, setDesigns] = useState<HtvDesignEntry[]>([]);
  const [transfers, setTransfers] = useState<CombinedStones[]>([]);
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [p, setLayout] = useState<Layout>(emptyLayout);
  const [undo, setUndo] = useState<Layout[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [expected, setExpected] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [closeup, setCloseup] = useState(false);
  const [output, setOutput] = useState<{ key: string; data?: Vinyl }>();
  const drag = useRef<{ x: number; y: number; before: Layout } | null>(null);
  const used = useRef(false);
  const [missing, setMissing] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let alive = true,
      sequence = 0;
    async function refresh() {
      const ticket = ++sequence;
      const all = await listCombinedStones();
      if (!alive || ticket !== sequence) return;
      const list = readWorkspaceVault().htvDesigns.filter(isHtvDesignEntry);
      setDesigns(list);
      setTransfers(all);
      setPlans(readPlans().filter((v) => v.ownW.trim() && v.ownH.trim()));
      if (used.current) return;
      used.current = true;
      const args = new URLSearchParams(location.search);
      if (combineInStudio3(args)) setModern({ projectKey: args.get('studio3') ?? '', revision: args.get('revision') ?? '' });
      const id = args.get('layout');
      const item = readLayouts().find((a) => a.id === id);
      if (item) {
        const onlyLayout = Object.fromEntries(
          Object.keys(emptyLayout()).map((key) => [key, item[key as keyof Layout]]),
        ) as unknown as Layout;
        setLayout(normalize(onlyLayout));
        setExpected(item.version);
        setName(item.name);
        setSaved(true);
      } else if (id) setMissing(true);
      else {
        const htv = args.get('htv') || '';
        const stone = args.get('stone') || '';
        setLayout(normalize({ ...emptyLayout(), htv, stone, ...forStone(all.find((a) => a.id === stone)) }));
      }
      setLoaded(true);
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      alive = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const htv = designs.find((v) => v.designId === p.htv);
  const stone = transfers.find((v) => v.id === p.stone);
  const areas = HTV_PLACEMENT_ZONES.filter((z) =>
    htv?.snapshot.layers.some((l) => hasVisibleArtwork(l) && l.placementId === z.id),
  );
  const zoneId =
    p.placement || areas.find((z) => z.id === htv?.snapshot.garment.placementZone)?.id || areas[0]?.id;
  const vinylKey = JSON.stringify([htv?.designId, htv?.updatedAt, zoneId, p.vinylWidth]);
  useEffect(() => {
    let alive = true;
    if (htv && zoneId) {
      const layers = htv.snapshot.layers.filter((l) => l.placementId === zoneId);
      cutVinyl(layers, p.vinylWidth)
        .then((data) => {
          if (alive) setOutput({ key: vinylKey, data });
        })
        .catch(() => {
          if (alive) setOutput({ key: vinylKey });
        });
    }
    return () => {
      alive = false;
    };
  }, [htv, zoneId, p.vinylWidth, vinylKey]);
  const vinyl = htv && output?.key === vinylKey ? output.data : undefined;
  const version = useMemo(() => (vinyl && stone ? layoutVersion(vinyl, stone) : ''), [vinyl, stone]);
  const outline = useMemo(() => stoneBox(stone?.points ?? []), [stone]);
  const crystal = useMemo(() => (stone ? svgUri(stonePicture(stone, outline)) : ''), [stone, outline]);
  const zones = zonesFor(p);
  const [label, cx, cy, estW, estH] = zones[p.zone];
  const w = p.width || round(estW),
    h = p.height || round(estH);
  const [modelName, , , , tone, , , style] = wardrobe.models[p.model];
  const dim = wardrobe.dimensions(p.model, p.size, p.side);
  const face = wardrobe.silhouette(p.model, p.size, p.side)!;
  const back = p.side === 'back';
  const garmentImage = useMemo(
    () =>
      svgUri(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-dim.w / 2} 0 ${dim.w} ${dim.h}">${wardrobe.illustration(style, back, dim.w, dim.h, tone, 'shirt')}</svg>`,
      ),
    [style, back, tone, dim.w, dim.h],
  );
  const scene = combinedLayout(p, vinyl ?? zero, outline);
  const frame = scene.bounds;
  const mat = vinyl && getMatFit(vinyl.w + 12, vinyl.h + 12);
  const matInfo = mat
    ? 'HTV · ' +
      (mat.status === 'fits-12x24' ? '12 × 24″' : '12 × 12″') +
      (mat.needsRotation ? tr(' · rotera 90°', ' · rotate 90°') : '')
    : '';
  const changed = !!(version && expected && version !== expected);
  const title = name.trim() || [htv?.name, stone?.name].filter(Boolean).join(' + ').slice(0, 100);
  const place = [
    labelFor(modelName),
    p.size,
    back ? tr('Bak', 'Back') : tr('Fram', 'Front'),
    labelFor(label),
  ].join(' · ');
  const measureText =
    (p.width && p.height ? tr('Egna zonmått', 'Custom area') : tr('Uppskattad zon', 'Estimated area')) +
    ' · ' +
    mm(w) +
    ' × ' +
    mm(h) +
    ' mm';
  const ref =
    tr('Zonens mitt från plaggets övre vänsterkant', 'Area centre from garment top left') +
    ' · X ' +
    mm(cx - face.x + face.w / 2) +
    ' mm · Y ' +
    mm(cy - face.y + face.h / 2) +
    ' mm';
  // The assembly bounds must fit the print area. Test the full hole radius
  // against the silhouette as well, including cut-outs and spaces between legs.
  const outside =
    !fitsRect(frame, w, h) ||
    (!!vinyl && !coversVinyl(face, scene.vinyl, cx, cy)) ||
    stone?.points.some(
      (q) =>
        !wardrobe.contains(
          face,
          cx + scene.crystal.x + q.x - outline.x,
          cy + scene.crystal.y + q.y - outline.y,
          q.d / 2,
        ),
    );
  const issue = !loaded
    ? tr('Läser projekten…', 'Loading projects…')
    : missing
      ? tr('Placeringen saknas på den här enheten.', 'This saved layout is unavailable here.')
      : p.htv && !htv
        ? tr(
            'Vinylprojektet saknas. Välj en sparad version.',
            'Missing vinyl project. Choose a saved version.',
          )
        : p.stone && !stone
          ? tr(
              'Strassunderlaget saknas eller är ändrat. Kontrollera arken igen i Produktion.',
              'Missing or outdated stone data. Recheck sheets in Production.',
            )
          : !htv || !stone
            ? tr(
                'Välj ett sparat vinyltryck och ett kontrollerat strassmotiv.',
                'Choose a saved vinyl design and a checked stone template.',
              )
            : !vinyl
              ? output?.key === vinylKey || !zoneId
                ? tr(
                    'Kontrollera synliga lager och typsnitt i HTV.',
                    'Check visible layers and fonts in HTV.',
                  )
                : tr('Mäter vinylen…', 'Measuring vinyl…')
              : changed
                ? tr(
                    'En källa har ändrats. Jämför motiv och mått innan du använder den nya versionen.',
                    'A source changed. Check the artwork and dimensions before using this version.',
                  )
                : mat?.status === 'too-large'
                  ? tr(
                      'Vinylfilen är för stor för skärmattan. Minska bredden.',
                      'Vinyl exceeds the cutting mat. Reduce its width.',
                    )
                  : scene.overlap
                    ? tr(
                        'Motivramarna överlappar. Flytta isär dem.',
                        'Design frames overlap. Separate the layers.',
                      )
                    : outside
                      ? tr(
                          'Trycket ryms inte. Byt zon eller justera mått och placering.',
                          'Print exceeds the area. Change the area, size or position.',
                        )
                      : '';
  const trial = !stone?.approved;
  function change(values: Partial<Layout>) {
    setUndo((a) => [...a.slice(-39), p]);
    setLayout(normalize({ ...p, ...values }));
    setNotice('');
    setSaved(false);
  }
  function resetArea(values: Partial<Layout>) {
    change({ zone: 'mid', width: 0, height: 0, x: 0, y: 0, ...values });
  }
  function save() {
    const id = crypto.randomUUID();
    const result = storeLayout({
      ...p,
      placement: zoneId || '',
      id,
      name: title,
      version,
      updatedAt: new Date().toISOString(),
    });
    if (result !== 'saved')
      return setNotice(
        tr('Kunde inte spara. Kontrollera lokalt utrymme.', 'Could not save. Check local storage.'),
      );
    const url = new URL(location.href);
    url.search = new URLSearchParams({ layout: id }).toString();
    history.replaceState(history.state, '', url);
    setSaved(true);
    setExpected(version);
    setNotice(tr('Placeringen är sparad i Mina projekt.', 'Saved to My Designs.'));
  }
  async function download() {
    if (!htv || !stone || !vinyl || issue || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const latest = await readCombinedStones(stone.id);
      const fresh = readWorkspaceVault().htvDesigns.find((v) => v.designId === htv.designId);
      if (
        !latest ||
        !fresh ||
        JSON.stringify(htv.snapshot) !== JSON.stringify(fresh.snapshot) ||
        latest.approved !== stone.approved ||
        layoutVersion(vinyl, latest) !== version
      ) {
        setNotice(
          tr(
            'Underlaget ändrades. Öppna placeringen igen och kontrollera måtten.',
            'Source changed. Reopen and check dimensions.',
          ),
        );
        return;
      }
      const bytes = pressKit({
        sv,
        name: title,
        garment: place,
        layout: { ...p, placement: zoneId || '' },
        scene,
        ref,
        vinyl,
        stone,
        source: htv.name,
        area: measureText,
        mat: matInfo,
      });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = (trial ? tr('PROV-', 'TEST-') : '') + title.replace(/[^\p{L}0-9 _-]/gu, '_') + '.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setNotice(
        tr(
          'Kontrollera måtten i placeringsguiden innan du skär.',
          'Review the placement guide before cutting.',
        ),
      );
    } catch {
      setNotice(
        tr(
          'Kunde inte skapa paketet. Kontrollera underlagen.',
          'Could not create package. Check the sources.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function number(
    key: 'gap' | 'x' | 'y' | 'rx' | 'ry' | 'width' | 'height' | 'vinylWidth',
    caption: string,
    auto?: number,
  ) {
    const signed = ['x', 'y', 'rx', 'ry'].includes(key);
    return (
      <label>
        {caption}
        <input
          data-field={key}
          type="number"
          step="0.1"
          min={signed ? -2500 : 0}
          max={2500}
          value={p[key] || (auto ? '' : 0)}
          placeholder={auto ? String(round(auto)) : undefined}
          onChange={(e) =>
            change({ [key]: Math.min(2500, Math.max(signed ? -2500 : 0, Number(e.target.value))) })
          }
        />
      </label>
    );
  }
  const viewport = closeup
    ? [cx - w * 0.59, cy - h * 0.59, w * 1.18, h * 1.18]
    : [-dim.w * 0.525, -dim.h * 0.025, dim.w * 1.05, dim.h * 1.05];
  if (modern) return <Studio3Combine {...modern} htv={p.htv} close={() => {
    const url = new URL(location.href);
    url.searchParams.delete('studio3');
    url.searchParams.delete('revision');
    if (studio3Default) url.searchParams.set('archive', '2');
    window.history.replaceState(window.history.state, '', url);
    setModern(undefined);
  }}/>;
  return (
    <div className={styles.page} data-no-translate="">
      <header className={styles.head}>
        <h1>{t('Vinyl and stones')}</h1>
        <button onClick={() => setModern({ projectKey: '', revision: '' })}>{tr('Studio 3 · fram och bak', 'Studio 3 · front and back')}</button>
        <input
          aria-label={tr('Projektnamn', 'Project name')}
          value={name}
          maxLength={100}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          placeholder={title || tr('Ge projektet ett namn', 'Name your project')}
        />
        <button
          disabled={!undo.length}
          onClick={() => {
            setLayout(undo[undo.length - 1]);
            setUndo(undo.slice(0, -1));
            setNotice('');
            setSaved(false);
          }}
        >
          <Undo2 size={16} />
          {tr('Ångra', 'Undo')}
        </button>
        <button disabled={!version || missing || changed || saved} onClick={save}>
          <BookmarkPlus size={17} />
          {saved ? tr('Sparad', 'Saved') : tr('Spara variant', 'Save version')}
        </button>
      </header>

      <div className={styles.work}>
        <section className={styles.preview}>
          <div className={styles.bar}>
            <strong>{place}</strong>
            <button aria-pressed={closeup} onClick={() => setCloseup(!closeup)}>
              {closeup ? tr('Hela plagget', 'Whole garment') : tr('Närbild', 'Detail')}
            </button>
          </div>
          <svg
            viewBox={viewport.join(' ')}
            role="img"
            aria-label={place + ' · ' + measureText}
            onPointerDown={(e) => {
              if (!vinyl && !stone) return;
              const matrix = e.currentTarget.getScreenCTM();
              if (!matrix) return;
              const start = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
              drag.current = { x: start.x, y: start.y, before: p };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const start = drag.current,
                matrix = e.currentTarget.getScreenCTM();
              if (!start || !matrix || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
              setLayout({
                ...start.before,
                x: round(start.before.x + pt.x - start.x),
                y: round(start.before.y + pt.y - start.y),
              });
            }}
            onPointerCancel={() => {
              if (drag.current) setLayout(drag.current.before);
              drag.current = null;
            }}
            onPointerUp={() => {
              if (drag.current) {
                const prev = drag.current.before;
                setUndo((a) => [...a.slice(-39), prev]);
                setSaved(false);
                setNotice('');
              }
              drag.current = null;
            }}
          >
            <image href={garmentImage} x={-dim.w / 2} y={0} width={dim.w} height={dim.h} />
            <g transform={`translate(${cx} ${cy})`}>
              <rect
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                stroke={outside ? '#a5222f' : '#5643c0'}
                strokeWidth={1.7}
                strokeDasharray="5 4"
                fill="#7f66ed"
                fillOpacity=".09"
              />
              {vinyl && (
                <image
                  href={svgUri(vinyl.preview)}
                  x={scene.vinyl.x}
                  y={scene.vinyl.y}
                  width={vinyl.w}
                  height={vinyl.h}
                />
              )}
              {crystal && (
                <image
                  href={crystal}
                  x={scene.crystal.x}
                  y={scene.crystal.y}
                  width={outline.w}
                  height={outline.h}
                />
              )}
            </g>
          </svg>
          <div className={styles.bar}>
            <span>{measureText}</span>
            <span>
              <Move size={15} />
              {tr('Dra för att flytta', 'Drag to move')}
            </span>
          </div>
          <ProductionCheck
            state={issue ? 'blocked' : trial ? 'trial' : 'ready'}
            detail={
              issue ||
              [
                matInfo,
                tr('Vinyl speglad', 'Mirrored vinyl'),
                stone?.files.length + tr(' strassark', ' stone sheets'),
                trial ? tr('Provskär före produktion.', 'Test cut before production.') : '',
              ]
                .filter(Boolean)
                .join(' · ')
            }
            action={
              missing ? (
                <button onClick={() => setMissing(false)}>{tr('Börja om', 'Start again')}</button>
              ) : changed ? (
                <button
                  onClick={() => {
                    setExpected(version);
                    setSaved(false);
                  }}
                >
                  {tr('Använd uppdateringen', 'Use update')}
                </button>
              ) : (
                <button
                  className={styles.primary + ' ts-button'}
                  disabled={!!issue || busy}
                  onClick={download}
                >
                  <Download size={17} />
                  {tr('Hämta paket', 'Download files')}
                </button>
              )
            }
          />
          <p aria-live="polite">
            {notice ||
              tr(
                'Separata skärfiler och en gemensam placeringsguide i 100 % skala.',
                'Separate cut files and one placement guide at actual size.',
              )}
          </p>
        </section>

        <aside>
          <h2>
            <Shirt />
            {tr('Plagg', 'Garment')}
          </h2>
          <div className={styles.row}>
            <label>
              {tr('Modell', 'Model')}
              <select value={p.model} onChange={(e) => resetArea({ model: e.target.value })}>
                {Object.entries(wardrobe.models).map(([k, m]) => (
                  <option key={k} value={k}>
                    {labelFor(m[0])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr('Storlek', 'Size')}
              <select value={p.size} onChange={(e) => resetArea({ size: e.target.value, zone: p.zone })}>
                {Object.keys(wardrobe.sizes(p.model)).map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
          </div>
          <div className={styles.row}>
            <label>
              {tr('Placering', 'Area')}
              <select value={p.zone} onChange={(e) => resetArea({ zone: e.target.value })}>
                {Object.entries(zones).map(([id, z]) => (
                  <option key={id} value={id}>
                    {labelFor(z[0])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr('Sida', 'Side')}
              <select value={p.side} onChange={(e) => resetArea({ side: e.target.value as Layout['side'] })}>
                <option value="front">{tr('Fram', 'Front')}</option>
                <option value="back">{tr('Bak', 'Back')}</option>
              </select>
            </label>
          </div>
          <details>
            <summary>{tr('Ange egna zonmått', 'Set custom print area')}</summary>
            {plans.length > 0 && (
              <label>
                {tr('Hämta mått från plaggplan', 'Use garment plan measurements')}
                <select
                  value=""
                  onChange={(e) => {
                    const plan = plans.find((item) => item.id === e.target.value);
                    if (plan)
                      change({
                        width: Number(plan.ownW.replace(',', '.')),
                        height: Number(plan.ownH.replace(',', '.')),
                      });
                  }}
                >
                  <option value="">{tr('Välj mått', 'Choose dimensions')}</option>
                  {plans.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.ownW} × {v.ownH}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className={styles.split}>
              {number('width', tr('Bredd (mm)', 'Width (mm)'), estW)}
              {number('height', tr('Höjd (mm)', 'Height (mm)'), estH)}
            </div>
            <p>
              {tr(
                'Lämna tomt för modellens uppskattning. Kontrollera plagget före pressning.',
                'Leave blank for estimated dimensions. Check the garment before pressing.',
              )}
            </p>
          </details>
          <h2>
            <SwatchBook />
            HTV{' '}
            <Link href={htv ? '/htv?designId=' + encodeURIComponent(htv.designId) : '/htv'} target="_blank">
              {tr('Öppna HTV', 'Open HTV')} ↗
            </Link>
          </h2>
          <label>
            {tr('Sparat vinyltryck', 'Saved vinyl design')}
            <select
              id="chooseVinyl"
              value={p.htv}
              onChange={(e) => change({ htv: e.target.value, placement: '', vinylWidth: 0 })}
            >
              <option value="">{tr('Välj från Mina projekt', 'Choose from My Designs')}</option>
              {designs
                .filter((d) => !d.archived || d.designId === p.htv)
                .map((d) => (
                  <option key={d.designId} value={d.designId}>
                    {d.name}
                  </option>
                ))}
            </select>
          </label>
          {htv ? (
            <div className={styles.split}>
              <label>
                {tr('Tryckyta i HTV', 'HTV placement')}
                <select
                  value={zoneId || ''}
                  onChange={(e) => change({ placement: e.target.value, vinylWidth: 0 })}
                >
                  {areas.map((z) => (
                    <option key={z.id} value={z.id}>
                      {t(z.displayName)}
                    </option>
                  ))}
                </select>
              </label>
              {number('vinylWidth', tr('Bredd (mm)', 'Width (mm)'), vinyl?.w || 1)}
            </div>
          ) : (
            <p>
              {tr(
                'Spara ett namn eller en form i HTV och välj det här.',
                'Save a name or shape in HTV and select it here.',
              )}
            </p>
          )}
          <h2>
            <Gem />
            {tr('Strass', 'Stones')}
            <Link
              target="_blank"
              href={p.stone ? '/rhinestone/studio/?project=' + encodeURIComponent(p.stone) : '/rhinestone/studio/'}
            >
              {tr('Öppna studion', 'Open Studio')} ↗
            </Link>
          </h2>
          <label>
            {tr('Kontrollerad mall', 'Checked template')}
            <select id="chooseStone" value={p.stone} onChange={(e) => change({ stone: e.target.value })}>
              <option value="">{tr('Välj överfört motiv', 'Choose a transfer')}</option>
              {transfers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.points.length} ·{' '}
                  {d.side === 'front' ? tr('Fram', 'Front') : tr('Bak', 'Back')}
                </option>
              ))}
            </select>
          </label>
          {stone ? (
            <p>
              {stone.selection && tr('Bara markering · ', 'Selection only · ')}
              {mm(outline.w)} × {mm(outline.h)} mm · {stone.points.length} {tr('stenar', 'stones')}
            </p>
          ) : (
            <p>
              {tr(
                'Öppna Produktion i strassprojektet. Kontrollera arken och välj att kombinera med vinyl.',
                'Open Production in the stone project. Check the sheets and combine with vinyl.',
              )}
            </p>
          )}
          <div className={styles.split}>
            <label>
              {tr('I förhållande till vinyl', 'Relative to vinyl')}
              <select
                id="orientation"
                value={p.direction}
                onChange={(e) =>
                  change({ direction: e.target.value as Layout['direction'], rx: scene.rx, ry: scene.ry })
                }
              >
                <option value="right">{tr('Till höger', 'Right')}</option>
                <option value="left">{tr('Till vänster', 'Left')}</option>
                <option value="below">{tr('Under', 'Below')}</option>
                <option value="above">{tr('Ovanför', 'Above')}</option>
                <option value="free">{tr('Fritt', 'Free')}</option>
              </select>
            </label>
            {p.direction !== 'free' ? (
              number('gap', tr('Avstånd (mm)', 'Gap (mm)'))
            ) : (
              <p>{mm(scene.distance)} mm</p>
            )}
          </div>
          {p.direction === 'free' && (
            <div className={styles.split}>
              {number('rx', 'ΔX (mm)')}
              {number('ry', 'ΔY (mm)')}
            </div>
          )}
          <details>
            <summary>{tr('Flytta från zonens mitt', 'Move from area centre')}</summary>
            <div className={styles.split}>
              {number('x', 'X (mm)')}
              {number('y', 'Y (mm)')}
            </div>
            <p>{ref}</p>
          </details>
          <p>
            {tr(
              'En variant sparar placering och länkar till originalen på den här enheten. Behåll båda projekten.',
              'A version saves the layout and links to the originals on this device. Keep both source projects.',
            )}
          </p>
        </aside>
      </div>
    </div>
  );
}
