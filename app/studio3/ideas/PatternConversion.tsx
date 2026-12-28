import { useMemo, useState } from 'react';
import {
  getDefaultMaterialProfile,
  getRecommendedHoleDiameter,
} from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { getStoneSizeProfile } from '@/src/lib/rhinestone-engine/profiles/stoneSizes';
import { groupDots, type DotGroup, type SizeBands } from '@/src/lib/rhinestone-engine/studio3/dotGroups';
import { scanDifference, type DotScan, type Picture } from './pictures';
import DotMap, { initialScan } from './DotMap';
import { reviewPlans } from './patterns';
import { Apply, Result, type Actions } from './Preview';
import c from './ideas.module.css';
import styles from './DotMap.module.css';

const mm = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
const sizes = getDefaultMaterialProfile().supportedStoneSizes;
type Preferences = { scan: DotScan; groups: DotGroup[]; indices: number[] };
// Match edited groups by surviving points, not their display order. A merge
// with conflicting choices needs fresh approval and never inherits an arbitrary SS.
function carryGroups(scan: DotScan, initial: DotGroup[], indices: number[], saved?: Preferences) {
  if (!saved) return initial;
  const matches = initial.map(() => new Set<number>());
  const { links } = scanDifference(saved.scan.candidates, scan.candidates);
  links.forEach((j, i) => {
    if (j >= 0) matches[indices[i]].add(saved.indices[j]);
  });
  return initial.map((group, i) => {
    const previous = [...matches[i]].map((j) => saved.groups[j]);
    const first = previous[0];
    if (!first || !previous.every((g) => g.ss === first.ss && g.color === first.color)) return group;
    return { ...group, ss: first.ss, color: first.color };
  });
}
type History = { scan: DotScan; previous?: DotScan; revision: number };

export default function PatternConversion({
  picture,
  page,
  setPage,
  updateScan,
  ...actions
}: Actions & {
  picture: Picture;
  page: string;
  setPage: (s: string) => void;
  updateScan?: (scan: DotScan) => void;
}) {
  const [{ scan, previous, revision }, setHistory] = useState<History>(() => ({
    scan: initialScan(picture),
    revision: 0,
  }));
  const [saved, save] = useState<Preferences>();
  const [bands, setBands] = useState<SizeBands>('normal');
  const [busy, setBusy] = useState(false);
  return (
    <>
      <DotMap
        picture={picture}
        scan={scan}
        previous={previous}
        busy={busy}
        setBusy={setBusy}
        revise={(data) => {
          setHistory({ scan: data, previous: scan, revision: revision + 1 });
          updateScan?.(data);
        }}
        undo={() => {
          if (!previous) return;
          setHistory({ scan: previous, revision: revision + 1 });
          updateScan?.(previous);
        }}
      />
      {scan.candidates.length >= 2 ? (
        <div className={c.stack} inert={busy} aria-busy={busy}>
          <strong>2 · Färg och storlek</strong>
          <small>
            Storlekarna bygger på prickarnas proportioner. Upp till åtta färger kan urskiljas. Matchande
            grupper behåller dina val. Kontrollera färg och storlek på nytt när grupper slås ihop.
          </small>
          <label>
            Skillnader i prickstorlek
            <select value={bands} onChange={(e) => setBands(e.target.value as SizeBands)}>
              <option value="normal">Gruppera liknande storlekar</option>
              <option value="fine">Skilj även små skillnader</option>
              <option value="single">En storleksgrupp per färg</option>
            </select>
          </label>
          <Review
            key={revision + bands}
            saved={saved}
            save={save}
            scan={scan}
            bands={bands}
            page={page}
            setPage={setPage}
            picture={picture}
            {...actions}
          />
        </div>
      ) : (
        <small>Du behöver minst två prickar. Välj Rätta prickar eller Tolka om bilden.</small>
      )}
    </>
  );
}
type ReviewProps = Actions & {
  saved?: Preferences;
  save: (next: Preferences) => void;
  scan: DotScan;
  bands: SizeBands;
  page: string;
  setPage: (s: string) => void;
  picture: Picture;
};
function Review({ scan, bands, page, setPage, picture, available, saved, save, ...actions }: ReviewProps) {
  const { name, preview: original } = picture;
  const measure = picture.correction?.measure;
  const [{ groups: initial, indices }] = useState(() => groupDots(scan.candidates, bands));
  const [groups, setGroups] = useState(() => carryGroups(scan, initial, indices, saved));
  const [approved, approve] = useState<number[]>([]);
  const [scale, setScale] = useState('');
  const uncertain = scan.candidates.some((p) => p.uncertain) || !!scan.reason;
  const needsReview = uncertain || groups.length > 1 || (!!saved && saved.scan !== scan);
  const ready = !needsReview || approved.length === groups.length;
  const { plans, error } = useMemo(() => {
    try {
      const width = page.trim() ? Number(page.replace(',', '.')) : undefined;
      return {
        plans: reviewPlans(
          scan.candidates,
          indices,
          groups,
          { name, widthPx: scan.widthPx, heightPx: scan.heightPx, measure },
          width
        ),
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Kontrollera prickar och mått.' };
    }
  }, [scan, groups, indices, page, name, measure]);
  function change(i: number, values: Partial<DotGroup>) {
    const next = groups.map((g, j) => (i === j ? { ...g, ...values } : g));
    setGroups(next);
    save({ scan, indices, groups: next });
    approve(approved.filter((j) => i !== j));
    setScale('');
  }
  const plan =
    plans?.find((p) => p.id === scale) ??
    plans?.find(
      (p) =>
        p.id === 'faithful' &&
        (!available || (p.item.width <= available.width && p.item.height <= available.height))
    ) ??
    plans?.find((p) => p.id === 'exact') ??
    plans?.[0];
  const overflow =
    plan && available && (plan.item.width > available.width || plan.item.height > available.height);
  return (
    <>
      {new Set(initial.map((g) => g.color)).size >= 8 && (
        <small className={c.alert}>Färggränsen är nådd. Fler nyanser kan ha slagits ihop.</small>
      )}
      {groups.map((group, i) => (
        <div className={styles.group} key={i}>
          <label>
            <input
              type="color"
              value={group.color}
              aria-label={'Färg för grupp ' + (i + 1)}
              onChange={(e) => change(i, { color: e.target.value })}
            />
          </label>
          <div>
            <strong>
              {group.count.toLocaleString('sv-SE')} st · {group.color}
            </strong>
            <small>Sten Ø {mm(getStoneSizeProfile(group.ss).stoneDiameterMm)} mm</small>
            <small>Hål Ø {mm(getRecommendedHoleDiameter(group.ss))} mm</small>
          </div>
          <select
            value={group.ss}
            aria-label={'Stenstorlek för grupp ' + (i + 1)}
            onChange={(e) => change(i, { ss: e.target.value as DotGroup['ss'] })}
          >
            {sizes.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
          {needsReview && (
            <label className={c.check + ' ' + styles.full}>
              <input
                type="checkbox"
                checked={approved.includes(i)}
                onChange={(e) =>
                  approve(e.target.checked ? [...approved, i] : approved.filter((j) => i !== j))
                }
              />
              Godkänn grupp {i + 1}
              {uncertain ? ' efter granskning' : ''}
            </label>
          )}
        </div>
      ))}
      <strong>3 · Från bild till mall</strong>
      <label>
        Hela bildens bredd i mm (valfritt)
        <input
          type="text"
          inputMode="decimal"
          placeholder="Räkna ut säkert mått"
          value={page}
          onChange={(e) => {
            setPage(e.target.value);
            setScale('');
          }}
        />
      </label>
      <small>
        Ta med bildens marginaler i måttet. Förslaget visar bredden mellan de yttersta hålens ytterkanter.
      </small>
      {page && (
        <button type="button" className={c.link} onClick={() => setPage('')}>
          Räkna ut bredd från stenarna
        </button>
      )}
      {!plans || !plan ? (
        <p role="alert" className={c.alert}>
          {error}
        </p>
      ) : (
        <>
          <div
            className={c.options}
            style={{ gridTemplateColumns: 'repeat(' + plans.length + ',minmax(0,1fr))' }}
          >
            {plans.map((p) => (
              <button
                type="button"
                className={c.size}
                key={p.id}
                aria-pressed={p.id === plan.id}
                onClick={() => setScale(p.id)}
              >
                <strong>{p.label}</strong>
                <small>
                  {mm(p.item.width)} × {mm(p.item.height)} mm
                </small>
              </button>
            ))}
          </div>
          <small>
            {plan.id === 'measured'
              ? 'Mittpunkterna följer ditt mått för hela bildytan.'
              : plan.id === 'compact'
                ? 'För att minska mallen flyttas varje prick högst ' +
                  mm(Math.ceil(plan.maxMove * 100) / 100) +
                  ' mm.'
                : plan.id === 'faithful'
                  ? 'Närmast bildens typiska prickstorlek. Alla mittpunkter behåller sina inbördes lägen.'
                  : plan.id === 'light'
                    ? 'Samma prickar med mer luft mellan stenarna.'
                    : 'Minsta mått med bibehållna lägen och säkra mellanrum.'}
          </small>
          <Result
            item={{ ...plan.item, name: 'En sten per prick' }}
            original={original}
            originalFile={picture.file}
          />
          {overflow && (
            <small className={c.alert}>
              Motivet ryms inte på {available.label} ({mm(available.width)} × {mm(available.height)} mm).
              Prova mindre stenar eller en större placering.
            </small>
          )}
          {Math.max(plan.item.width, plan.item.height) > 274.001 && (
            <small>Du kan behöva dela upp motivet på flera ark.</small>
          )}
          {ready ? (
            <Apply items={[plan.item]} {...actions} outside={!!overflow} />
          ) : (
            <div className={styles.review}>
              Granska och godkänn varje grupp ovan för att lägga till motivet.{' '}
              {groups.length - approved.length} kvar.
            </div>
          )}
        </>
      )}
    </>
  );
}
