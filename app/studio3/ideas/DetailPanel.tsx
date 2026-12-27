import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type { FocusArea } from '@/src/lib/rhinestone-engine/studio3/portrait';
import type { Point } from '@/src/lib/rhinestone-engine/studio3/spacing';
import type { Picture } from './pictures';
import { featurePair, mapFace } from './detailTools';
import { localCall, localLandmarks } from './ideas';
import c from './ideas.module.css';
import d from './DetailPanel.module.css';

type Props = {
  picture: Picture;
  areas: FocusArea[];
  select: (a: FocusArea[]) => void;
  restored: boolean;
  toggle: () => void;
  url: string;
  scale: number;
  risks?: { lines: Point[]; gaps: Point[] };
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export default function DetailPanel({ picture, areas, select, restored, toggle, url, scale, risks }: Props) {
  const { widthPx: w, heightPx: h } = picture.image;
  const [note, say] = useState(''),
    [busy, wait] = useState(false);
  const [radius, setRadius] = useState(12);
  const [map, setMap] = useState(false);
  const marks = risks && (risks.lines.length || risks.gaps.length) ? risks : undefined;
  const [spot, locate] = useState({ x: 0.5, y: 0.5 });
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => controller.current?.abort(), [picture]);
  async function find() {
    const run = new AbortController();
    controller.current = run;
    wait(true);
    say('Letar på den här datorn…');
    let features: FocusArea[] = [];
    if (localLandmarks() && picture.reference) {
      try {
        const r = await localCall('landmarks', run.signal, { reference: picture.reference });
        features = mapFace(r.areas, w, h);
      } catch {
        /* Includes static/offline use without the Mac helper. */
      }
    }
    if (run.signal.aborted) return;
    const native = !!features.length;
    if (!native) features = featurePair(picture.image);
    wait(false);
    if (!features.length) {
      say('Inget tydligt ögonpar. Klicka där du vill behålla extra detaljer.');
      return;
    }
    select(features);
    say(
      (native ? 'Din Mac hittade ett ansikte. ' : 'Förslag från bildens kontraster. ') +
        'Kontrollera ringarna. Klicka på en ring för att ta bort den och klicka på bilden för att lägga till en ny.'
    );
  }
  function mark(x: number, y: number) {
    if (busy) return;
    const i = areas.findIndex((a) => ((a.x - x) / a.rx) ** 2 + ((a.y - y) / a.ry) ** 2 <= 1);
    if (i >= 0) {
      select(areas.filter((_, j) => j !== i));
      say('Markering borttagen.');
      return;
    }
    if (areas.length >= 12) {
      say('Högst tolv områden. Ta bort en ring först.');
      return;
    }
    const width = (radius / 100) * Math.min(w, h);
    select([...areas, { x, y, rx: width / w, ry: width / h }]);
    say('Markering tillagd. Klicka i ringen för att ta bort den.');
  }
  return (
    <div className={c.stack}>
      <label className={c.check}>
        <input type="checkbox" checked={restored} onChange={toggle} />
        Förstärk svaga detaljer
      </label>
      {restored && (
        <small>
          Kontrast och kanter har förstärkts{scale > 1 ? ' med ' + scale + '× förstoring' : ''}. Detaljer som
          saknas helt går inte att läsa av. Avmarkera för att återgå.
        </small>
      )}
      {marks && (
        <button type="button" className={c.secondary} aria-pressed={map} onClick={() => setMap(!map)}>
          {map ? 'Dölj riskmarkeringar' : 'Visa var detaljer kan försvinna'}
        </button>
      )}
      <details className={d.details} open={areas.length || (marks && map) ? true : undefined}>
        <summary>Prioritera ögon och små detaljer{areas.length ? ' · ' + areas.length : ''}</summary>
        <div className={c.stack}>
          {map && marks && (
            <small>
              {marks.lines.length > 0 && 'Orange rutor visar tunna streck som saknar en sten i närheten. '}
              {marks.gaps.length > 0 && 'Blå prickar visar smala glipor där ett hål skymmer mitten. '}
              Kartan visar ett urval för valt förslag. Klicka i bilden för att prioritera ett område i
              Detaljer.
            </small>
          )}
          <small>
            Klicka i bilden eller låt datorn föreslå områden för ett ansikte framifrån. Markeringarna styr
            läget Detaljer, även med en stengräns.
          </small>
          <button type="button" className={c.secondary} disabled={busy} onClick={find}>
            Hitta ögon och mun
          </button>
          <button
            type="button"
            className={d.map}
            disabled={busy}
            aria-label="Markera en detalj i bilden"
            style={{ aspectRatio: w / h, width: 'min(100%, ' + (36 * w) / h + 'dvh)' }}
            onKeyDown={(e) => {
              const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
                y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
              if (x || y) {
                e.preventDefault();
                e.stopPropagation();
                locate({ x: clamp(spot.x + x * 0.02), y: clamp(spot.y + y * 0.02) });
              }
            }}
            onClick={(e) => {
              if (e.detail === 0) return mark(spot.x, spot.y);
              const r = e.currentTarget.getBoundingClientRect();
              mark(clamp((e.clientX - r.x) / r.width), clamp((e.clientY - r.y) / r.height));
            }}
          >
            <Image src={url} width={w} height={h} unoptimized alt="" draggable={false} />
            {map &&
              marks &&
              [marks.lines, marks.gaps].map((points, type) =>
                points.map(({ x, y }, i) => (
                  <i
                    key={type + '-' + i}
                    aria-hidden="true"
                    className={type ? d.gap : d.missed}
                    style={{ left: 100 * x + '%', top: 100 * y + '%' }}
                  />
                ))
              )}
            {areas.map((a, i) => (
              <span
                key={i}
                style={{
                  left: 100 * a.x + '%',
                  top: 100 * a.y + '%',
                  width: a.rx * 200 + '%',
                  height: a.ry * 200 + '%',
                }}
              />
            ))}
            <b style={{ left: spot.x * 100 + '%', top: spot.y * 100 + '%' }}>+</b>
          </button>
          <small>Flytta krysset med piltangenterna och markera med Retur.</small>
          <label>
            Storlek på nästa markering · {radius}%
            <input
              type="range"
              min={3}
              max={30}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
            />
          </label>
          {note && <small role="status">{note}</small>}
          {!!areas.length && (
            <button
              disabled={busy}
              className={c.link}
              type="button"
              onClick={() => {
                select([]);
                say('Alla markeringar borttagna.');
              }}
            >
              Ta bort alla markeringar
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
