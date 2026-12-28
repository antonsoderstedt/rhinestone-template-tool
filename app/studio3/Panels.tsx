'use client';
import { LocalCopies } from './profile/LocalCopies';
import { PrivateCopies } from './profile/PrivateCopies';
import LegacyImport from './profile/LegacyImport';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Box, ArrowLeftRight, Copy, Download, FilePlus2, FolderOpen, Plus, Upload, X } from 'lucide-react';
import { fill } from '@/src/lib/rhinestone-engine/studio3';
import { models, fits, sizes, sizeFor } from '../../studio2/wardrobe';
import { getStoneSizeProfile } from '../../studio2/cutEngine';
import Protection from './preview/Protection';
import PortableProfile from './profile/PortableProfile';
import MyGarments from './profile/MyGarments';
import { garmentName, ground, type Guard, type Garment } from './preview/ground';
import { frame } from './preview/framing';
import GroundArt from './preview/GroundArt';
import Preview from './preview/Preview';
import { useJob } from './jobs';
import PhotoEditor, { readPhoto } from './preview/PhotoEditor';
import type { GarmentPhoto } from './preview/ground';
import { NumberBox, Options, Palette } from './Inspector';
export { default as Review } from './production/Production';
import {
  add,
  centered,
  createProject,
  crystal,
  fills,
  gap,
  holes,
  layerBase,
  moveToModel,
  nice,
  parseProject,
  fitsProjectText,
  rose,
  shape,
  shapes,
  type Layer,
  type Project,
} from './project';
import { assemble, path, type Scene } from './scene';
import { download, filename, listDrafts, readableDraft, type Draft } from './storage';
import c from './Studio.module.css';

type Update = { p: Project; change: (p: Project, id?: string) => void };
const record = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, k]));
const stones = record(['SS6', 'SS10', 'SS16']);
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Något gick fel. Prova igen.');

export function Modal({
  title,
  close,
  children,
  wide = false,
  locked = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({preventScroll: true});
    };
  }, []);
  return (
    <dialog
      className={c.modal}
      data-wide={wide}
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        if (locked) event.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (!locked && e.target === e.currentTarget) close();
      }}
    >
      <div>
        <header className={c.between}>
          <h2>{title}</h2>
          <button className={c.icon} onClick={close} disabled={locked} aria-label="Stäng">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Look({ p, scene, initial3d }: { p: Project; scene: Scene; initial3d?: boolean }) {
  const [side, select] = useState(p.garment.side);
  const prints = useMemo(() => {
    function print(side: Garment['side']) {
      const garment = { ...p.garment, side };
      const visible = side === p.garment.side ? scene : assemble({ ...p, garment });
      const dots = visible.dots.map((d) => ({
        ...d,
        d: getStoneSizeProfile(d.ss as Parameters<typeof getStoneSizeProfile>[0]).stoneDiameterMm,
      }));
      return { garment, dots, vinyl: visible.vinyl };
    }
    return { front: print('front'), back: print('back') };
  }, [p, scene]);
  return (
    <Preview
      initial3d={initial3d}
      {...prints[side]}
      reverse={prints[side === 'front' ? 'back' : 'front']}
      name={p.name}
      selectSide={select}
    />
  );
}

function Thumbnail({ g }: { g: Garment }) {
  const face = frame(g);
  return (
    <svg aria-hidden viewBox={[face.x - face.w / 2, face.y - face.h / 2, face.w, face.h].join(' ')}>
      <GroundArt garment={g} />
    </svg>
  );
}
export function Projects({
  p,
  open,
  copy,
  profile,
  clearProfile,
}: {
  p: Project;
  open: (p: Project, d?: Draft) => void;
  copy?: (p: Project) => void;
  profile?: boolean;
  clearProfile?: () => void;
}) {
  const [showProfile, openProfile] = useState(profile !== undefined);
  const [writingProfile, setWritingProfile] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]),
    [error, setError] = useState('');
  const readable = useMemo(() => drafts.filter(readableDraft), [drafts]);
  const begin = useJob(p);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let ignore = false;
    listDrafts()
      .then((r) => {
        if (!ignore) setDrafts(r);
      })
      .catch(() => setError('Lokala projekt kunde inte läsas.'));
    return () => {
      ignore = true;
    };
  }, [p]);
  return (
    <div className={c.stack}>
      <button
        className={c.primary}
        onClick={() =>
          open({
            ...createProject(),
            garment: { model: 'boxy', tone: '#363348', size: 'XL', side: 'back' },
            name: 'Nytt projekt',
            layers: [],
          })
        }
      >
        <FilePlus2 size={17} />
        Nytt projekt
      </button>
      <button className={c.secondary} onClick={() => input.current?.click()}>
        <FolderOpen size={17} />
        Öppna Studio 3-fil
      </button>
      <input
        hidden
        type="file"
        accept=".json"
        ref={input}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const current = begin();
          try {
            if (file.size > 25e6) throw Error('Projektfilen är för stor.');
            const project = parseProject(await file.text());
            if (current()) open(project);
          } catch {
            if (current()) setError(file.size > 25e6 ? 'Projektfilen är större än 25 MB.' : 'Kunde inte öppna projektet. Välj en .studio3.json-fil.');
          }
        }}
      />
      <button
        className={c.secondary}
        onClick={() => {
          const raw = JSON.stringify(p);
          if (!fitsProjectText(raw)) return setError('Projektet överskrider 25 MB. Dela upp det före export.');
          download(raw, 'application/json', filename(p.name) + '.studio3.json');
        }}
      >
        <Download size={16} />
        Spara projektfil
      </button>
      <button className={c.secondary} onClick={() => openProfile(true)}>
        <ArrowLeftRight size={16} /> Flytta profil
      </button>
      <details className={c.stack}>
        <summary>Flytta mellan webben och Mac</summary>
        <p>
          Webben och Dock har separata utkast. Välj <b>Spara projektfil</b> här och <b>Öppna Studio 3-fil</b> på
          den andra adressen. Filen öppnas som en ny kopia. Förvara den privat, egna plaggfoton följer med.
        </p>
        <p>
          För flera projekt väljer du <b>Flytta profil</b>, markerar Projekt och hämtar profilfilen.
          På den andra adressen väljer du <b>Flytta profil</b> och sedan <b>Läs profil</b>.
        </p>
      </details>
      {showProfile && (
        <Modal
          title="Flytta profil"
          close={() => {
            openProfile(false);
            clearProfile?.();
          }}
          locked={writingProfile}
        >
          <PortableProfile p={p} refresh={setDrafts} onWriting={setWritingProfile} initialRead={profile} />
        </Modal>
      )}
      <button className={c.link} onClick={() => open({ ...p, name: p.name.slice(0, 63) + ' · kopia' })}>
        <Copy size={15} />
        Arbeta på en kopia
      </button>
      {error && (
        <p role="alert" className={c.warn}>
          {error}
        </p>
      )}
      <LegacyImport p={p} restore={copy ?? open} />
      <LocalCopies p={p} restore={copy ?? open} />
      <PrivateCopies p={p} restore={copy ?? open} />
      <a className={c.link} href={(process.env.NEXT_PUBLIC_BASE_PATH ?? '') + '/workspace'}>
        Till startsidan och alla verktyg
      </a>
      <h3>Senaste projekt</h3>
      <p>
        Studio 3 sparar automatiskt i den här webbläsaren. Spara en projektfil för att flytta eller
        säkerhetskopiera ditt arbete.
      </p>
      {readable.length !== drafts.length && <p role="alert">Ett skadat utkast har lämnats orört. Kontrollera säkerhetskopiorna.</p>}
      {readable.map((d) => (
        <button key={d.key} className={c.draft} onClick={() => open(d.project, d)}>
          <Thumbnail g={d.project.garment} />
          <span>
            <strong>{d.project.name}</strong>
            <small>
              {new Date(d.changed).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
              {d.project.layers.length} lager
            </small>
          </span>
        </button>
      ))}
      <button className={c.secondary} onClick={() => open(createProject())}>
        Öppna exempel med jeans
      </button>
    </div>
  );
}

export function Wardrobe({
  p,
  change,
  zone,
  setZone,
  rotate,
}: { rotate?: () => void; zone: string; setZone: (v: string) => void } & Update) {
  const g = p.garment,
    { zones, face } = ground(g);
  const [who, setWho] = useState(''),
    [group, setGroup] = useState(''),
    [error, setError] = useState('');
  const begin = useJob(p);
  const photo = useRef<HTMLInputElement>(null);
  const [editing, editPhoto] = useState<GarmentPhoto>();
  const [personal, openPersonal] = useState(false);
  const [saving, writing] = useState(false);
  const shot = g.photos?.[g.side];
  function choosePhoto(newPhoto?: GarmentPhoto) {
    const photos = { ...g.photos };
    if (newPhoto) photos[g.side] = newPhoto;
    else delete photos[g.side];
    const result = moveToModel(p, { ...g, photos: Object.keys(photos).length ? photos : undefined });
    const json = JSON.stringify(result);
    parseProject(json);
    if (new TextEncoder().encode(json).length > 25_000_000) throw Error('Projektet är för stort.');
    change(result);
    editPhoto(undefined);
    setZone('');
    setError('');
  }
  const patch = (fields: Partial<Garment>) => change({ ...p, garment: { ...g, ...fields } });
  const measure = (fields: Partial<NonNullable<Garment['measurement']>>) =>
    change(
      moveToModel(p, {
        ...g,
        measurement: { w: Math.min(1200, face.w), h: Math.min(1200, face.h), ...fields },
      })
    );
  const shown = Object.keys(models).filter((id) => fits(id, who, group));
  return (
    <div className={c.stack}>
      <button className={c.secondary} onClick={() => openPersonal(true)}>
        <FolderOpen size={16} /> Mina plagg
      </button>
      {g.label && <strong>{garmentName(g)}</strong>}
      <small>
        {shot ? 'Mått för fotot' : g.measurement ? 'Egna mått' : 'Uppskattade mått'}
        {' · '}{nice(face.w, 2)} × {nice(face.h, 2)} mm.
        {g.label ? ' Ändringar gäller det här projektet.' : ' Spara märke, storlek och egna mått i Mina plagg.'}
      </small>
      {personal && (
        <Modal title="Mina plagg" locked={saving} close={() => openPersonal(false)}>
          <MyGarments
            project={p}
            busy={saving}
            writing={writing}
            preview={(garment) => <Thumbnail g={garment} />}
            apply={(project) => {
              change(project);
              setZone('');
              openPersonal(false);
              setError('');
            }}
          />
        </Modal>
      )}
      {rotate && (
        <button className={c.secondary} onClick={rotate}>
          <Box size={16} />
          Vrid plagget i 3D
        </button>
      )}
      <div className={c.cols}>
        <Options
          label="Passform"
          values={{ '': 'Alla', ...record(['Dam', 'Herr', 'Barn', 'Accessoarer']) }}
          value={who}
          onChange={setWho}
        />
        <Options
          label="Kategori"
          values={{ '': 'Alla', ...record([...new Set(Object.values(models).map((m) => m[6]))]) }}
          value={group}
          onChange={setGroup}
        />
      </div>
      <div className={c.gallery}>
        {shown.map((model) => {
          const m = models[model];
          const alt = { model, tone: m[4], side: g.side, size: sizeFor(model, g.size) };
          return (
            <button
              key={model}
              aria-pressed={g.model === model}
              onClick={() => {
                if (model !== g.model) {
                  setZone('');
                  change(moveToModel(p, alt));
                }
              }}
            >
              <Thumbnail g={alt} />
              {m[0]}
            </button>
          );
        })}
      </div>
      {!shown.length && (
        <button
          className={c.link}
          onClick={() => {
            setWho('');
            setGroup('');
          }}
        >
          Inga träffar · visa alla plagg
        </button>
      )}
      <div className={c.between}>
        <h3>{g.label && 'Grundmodell · '}{models[g.model][0]}</h3>
        <select
          className={c.size}
          aria-label={g.label ? 'Grundmodellens storlek' : 'Storlek'}
          value={g.size}
          onChange={(e) => change(moveToModel(p, { ...g, size: e.target.value, label: undefined, measurement: undefined }))}
        >
          {Object.keys(sizes(g.model)).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {g.label && <small>Byter du grundstorlek återställs etikett och grundmått i projektet. Kopian i Mina plagg finns kvar.</small>}
      {g.photos && (
        <small>
          Fotots mått gäller även om du ändrar storlek här. Justera fotots mått för varje sida du har mätt.
        </small>
      )}
      <Palette
        label="Plaggfärg"
        value={g.tone}
        options={[
          ...new Set([
            models[g.model][4],
            '#262633',
            '#ffffff',
            '#b4a493',
            '#ce9cb0',
            '#34517a',
            '#71978a',
            '#73334c',
          ]),
        ]}
        set={(tone) => patch({ tone })}
      />
      <Options
        label="Placering för nya motiv"
        values={{ '': 'Automatisk', ...Object.fromEntries(Object.entries(zones).map(([k, v]) => [k, v[0]])) }}
        value={zone}
        onChange={setZone}
      />
      <p>
        Dra motivet fritt på plagget. När du byter plagg behåller motiven sina mått. Kontrollera placeringen
        på båda sidor.
      </p>
      {!shot && (
        <details>
          <summary>Plaggets yttermått i mm</summary>
          <div className={c.cols}>
            <NumberBox label="Bredd" value={face.w} min={40} onChange={(w) => measure({ w })} />
            <NumberBox label="Höjd" value={face.h} min={40} onChange={(h) => measure({ h })} />
          </div>
          <p>Mät plagget plant. Kontrollera även avstånd till sömmar och fickor.</p>
          {g.measurement && (
            <button
              className={c.link}
              onClick={() => change(moveToModel(p, { ...g, measurement: undefined, label: undefined }))}
            >
              Återställ uppskattade mått
            </button>
          )}
        </details>
      )}
      <input
        type="file"
        hidden
        aria-label="Fil för plaggfoto"
        ref={photo}
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const current = begin();
          try {
            const pic = await readPhoto(f, face.w, face.h);
            if (!current()) return;
            editPhoto(pic);
            setError('');
          } catch (err) {
            if (current()) setError(errorText(err));
          }
        }}
      />
      <button className={c.secondary} onClick={() => photo.current?.click()}>
        <Upload size={16} />
        Eget plaggfoto
      </button>
      {shot && (
        <>
          <button className={c.secondary} onClick={() => editPhoto(shot)}>
            Justera foto · {shot.w} × {shot.h} mm
          </button>
          <button className={c.link} onClick={() => choosePhoto()}>
            Ta bort sidans plaggfoto
          </button>
        </>
      )}
      {g.photo && (
        <button className={c.link} onClick={() => patch({ photo: undefined })}>
          Ta bort delat plaggfoto
        </button>
      )}
      <p>
        Varje sida kan ha ett eget foto och egna mått. Byter du modell tas fotona bort. De följer med när du
        sparar projektfilen.
      </p>
      {editing && (
        <Modal
          wide
          title={'Anpassa plaggfoto · ' + (g.side === 'front' ? 'Fram' : 'Bak')}
          close={() => editPhoto(undefined)}
        >
          <PhotoEditor initial={editing} save={choosePhoto} close={() => editPhoto(undefined)} />
        </Modal>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Shapes({ place }: { place: (l: Layer) => void }) {
  const [style, setStyle] = useState('contour');
  return (
    <div className={c.stack}>
      <Options label="Fyllning" value={style} values={fills} onChange={setStyle} />
      <div className={c.shapes}>
        {(Object.keys(shapes) as (keyof typeof shapes)[]).map((k) => {
          const { rings } = centered([shape(k)], 80);
          return (
            <button key={k} onClick={() => place(layerBase('shape', shapes[k], { width: 80, rings, style }))}>
              <svg viewBox="-58 -60 116 120" aria-hidden>
                <path d={path(rings)} fill="currentColor" />
              </svg>
              {shapes[k]}
            </button>
          );
        })}
      </div>
      <p>Klicka för att lägga till en form. Byt färg, strass eller vinyl i lagrets egenskaper.</p>
    </div>
  );
}

export { Draw } from './drawing/Draw';

function InfillSample({
  ss,
  color,
  accent,
  tone,
}: {
  ss: string;
  color: string;
  accent: string;
  tone: string;
}) {
  // Small, dense colour swatch independent of the full garment's spacing and budget.
  const dots = useMemo(
    () =>
      fill(
        [
          [
            { x: 0, y: 0 },
            { x: 54, y: 0 },
            { x: 54, y: 16 },
            { x: 0, y: 16 },
          ],
        ],
        { style: 'infill', ss, d: holes[ss], gap, maxCount: 150, seed: 7 }
      ),
    [ss]
  );
  return (
    <svg
      role="img"
      aria-label="Färgprov för luckfyllning"
      viewBox="-1 -1 56 18"
      width="100%"
      style={{ background: tone, borderRadius: 10, border: '1px solid var(--line)' }}
    >
      {dots.map((dot, i) => {
        const r =
          getStoneSizeProfile(dot.ss as Parameters<typeof getStoneSizeProfile>[0]).stoneDiameterMm / 2;
        return (
          <g key={i} transform={`translate(${dot.x} ${dot.y})`}>
            <circle
              r={r}
              data-ss={dot.ss}
              fill={dot.ss === ss ? color : accent}
              stroke="#0003"
              strokeWidth={0.15}
            />
            <circle cx={-r * 0.32} cy={-r * 0.38} r={r * 0.29} fill="#ffffffab" />
          </g>
        );
      })}
    </svg>
  );
}

export function Fabric({ p, change }: Update) {
  const [style, setStyle] = useState('fadeDown'),
    [ss, setSs] = useState('SS10'),
    [extra, setExtra] = useState(4),
    [limit, setLimit] = useState(2000),
    [color, setColor] = useState(crystal),
    [accent, setAccent] = useState(rose),
    [protection, setProtection] = useState<Guard>();
  const infill = style === 'infill';
  const second = ss === 'SS6' ? 'SS10' : 'SS6';
  const { face } = ground(p.garment);
  return (
    <div className={c.stack}>
      <p>
        Fyll hela {p.garment.side === 'back' ? 'baksidan' : 'framsidan'} runt befintliga motiv. Stenarna
        räknas om när du flyttar ett motiv.
      </p>
      <Options label="Mönster" values={fills} value={style} onChange={setStyle} />
      <div className={c.cols}>
        <Options label="Storlek" values={stones} value={ss} onChange={setSs} />
        <NumberBox label="Max stenar" value={limit} min={1} max={40000} step={1} onChange={setLimit} />
      </div>
      <NumberBox label="Extra mellanrum (mm)" value={extra} max={50} onChange={setExtra} />
      <Protection garment={p.garment} value={protection} set={setProtection} />
      <Palette label={infill ? 'Färg ' + ss : 'Färg'} value={color} set={setColor} />
      {infill && (
        <>
          <Palette label={'Accent ' + second} value={accent} set={setAccent} />
          <div className={c.stackSm}>
            <div className={c.between}>
              <b>Färgprov</b>
              <button
                type="button"
                className={c.link}
                onClick={() => {
                  setColor(accent);
                  setAccent(color);
                }}
              >
                <ArrowLeftRight size={14} /> Byt plats
              </button>
            </div>
            <InfillSample ss={ss} color={color} accent={accent} tone={p.garment.tone} />
            <small>
              SS6 fyller luckorna mellan {ss === 'SS6' ? second : ss}. Avståndet på plagget kan bli större.
            </small>
          </div>
        </>
      )}
      <button
        className={c.primary}
        onClick={() => {
          const result = add(p, [
            layerBase('fabric', 'Heltäckande', {
              style,
              ss,
              color,
              accent: infill ? accent : rose,
              protection,
              extra,
              limit,
              side: p.garment.side,
              x: face.x,
              y: face.y,
              width: face.w,
            }),
          ]);
          change(result, result.layers.at(-1)!.id);
        }}
      >
        <Plus size={16} />
        Lägg till på hela sidan
      </button>
      <p>
        Kontrollera sömmar, dragkedjor och fickor på det verkliga plagget. Använd suddet för att skapa fria
        ytor.
      </p>
    </div>
  );
}
