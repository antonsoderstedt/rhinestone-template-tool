import { useState } from 'react';
import type { HtvDesignEntry } from '../../lib/workspaceVault';
import { bounds, nice, type Project } from '../project';
import { assemble } from '../scene';
import type { Source } from './data';
import { currentSource, refreshVinyl, savedHtv } from './handoff';
import s from './Registration.module.css';

function sample(p: Project, source: Source) {
  const scene = assemble({ ...p, garment: { ...p.garment, side: source.side } });
  const vinyl = scene.vinyl.filter((v) => source.ids.includes(v.owner));
  const box = bounds(vinyl.flatMap((v) => v.rings.flat()));
  return { vinyl, box, issue: scene.errors[0] };
}

type Preview = {
  base: Project;
  next: Project;
  link: Source;
  before: ReturnType<typeof sample>;
  after: ReturnType<typeof sample>;
};

function Compare({ before, after }: Preview) {
  const box = bounds([...before.vinyl, ...after.vinyl].flatMap((v) => v.rings.flat()));
  const view = [box.x - box.w / 2 - 2, box.y - box.h / 2 - 2, box.w + 4, box.h + 4].join(' ');
  return (
    <div className={s.compare}>
      {[before, after].map(({ vinyl, box }, i) => {
        const title = i === 0 ? 'Nuvarande kopia' : 'Ny HTV-version';
        return (
          <div key={title}>
            <strong>{title}</strong>
            <svg role="img" aria-label={title} viewBox={view}>
              {vinyl.map((layer) => (
                <path key={layer.owner} d={layer.path} fill={layer.color} fillRule="evenodd" />
              ))}
            </svg>
            <p>
              {vinyl.length} lager · {nice(box.w, 2)} × {nice(box.h, 2)} mm
            </p>
          </div>
        );
      })}
    </div>
  );
}

export default function SourceUpdate({
  p,
  source,
  design,
  change,
}: {
  p: Project;
  source: Source;
  design: HtvDesignEntry;
  change: (p: Project, id?: string) => boolean | void;
}) {
  const [pending, show] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [notice, tell] = useState('');
  const ready = pending?.base === p ? pending : undefined;
  if (currentSource(source, [design])) return null;
  if (Date.parse(design.updatedAt) < Date.parse(source.updatedAt))
    return <p>Den sparade HTV-versionen är äldre. Din kopia är oförändrad.</p>;
  async function prepare() {
    setBusy(true);
    tell('');
    try {
      const next = await refreshVinyl(p, source, design);
      const link = next.registration!.sources[p.registration!.sources.indexOf(source)];
      show({ base: p, next, link, before: sample(p, source), after: sample(next, link) });
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Kunde inte läsa HTV-lagren.');
    } finally {
      setBusy(false);
    }
  }
  function apply() {
    if (!ready) return;
    if (!currentSource(ready.link, savedHtv())) {
      tell('Källan ändrades igen. Jämför den nya versionen före uppdatering.');
      show(undefined);
      return;
    }
    if (change(ready.next, ready.link.ids[0]) !== false) show(undefined);
  }
  return (
    <div className={s.stack}>
      {!ready && (
        <button disabled={busy} onClick={prepare}>
          {busy ? 'Läser lager…' : 'Jämför med sparad HTV'}
        </button>
      )}
      {ready && (
        <>
          <Compare {...ready} />
          <p>
            Endast de kopierade vinyllagren ersätts. Egna ändringar i dessa lager försvinner. Zonens mitt och
            övriga lager ligger kvar. Du kan ångra.
          </p>
          {ready.after.issue && <p className={s.warn}>{ready.after.issue} Kontrollera detta före export.</p>}
          <button className={s.primary} onClick={apply}>
            Uppdatera HTV-kopian
          </button>
          <button onClick={() => show(undefined)}>Avbryt uppdatering</button>
        </>
      )}
      {notice && <p role="alert">{notice}</p>}
    </div>
  );
}
