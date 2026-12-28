import { useEffect, useMemo, useRef, useState } from 'react';
import type { DotCandidate, DotBackground } from '@/src/lib/rhinestone-engine/studio3/dotPattern';
import { analyzeDotPattern } from '@/src/lib/rhinestone-engine/studio3/dotPattern';
import { rescan, scanDifference, correctDot, type DotScan, type Picture, type ScanBox } from './pictures';
import c from './ideas.module.css';
import styles from './DotMap.module.css';

type Point = { x: number; y: number };
export function initialScan(picture: Picture): DotScan {
  if (picture.scan) return picture.scan;
  const pattern = picture.pattern;
  if (!pattern) {
    const { widthPx, heightPx } = picture.image;
    return { widthPx, heightPx, ...analyzeDotPattern(picture.raw ?? picture.image) };
  }
  const { widthPx, heightPx, diameter } = pattern;
  const candidates = pattern.points.map(
    (p): DotCandidate => ({ ...p, diameter, uncertain: false, rgb: [255, 255, 255] })
  );
  return { widthPx, heightPx, pattern, reason: null, candidates };
}

type Props = {
  picture: Picture;
  scan: DotScan;
  previous?: DotScan;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  revise: (data: DotScan) => void;
  undo: () => void;
};
const reasons = {
  few: 'Bara ett fåtal prickar hittades. Kontrollera varje markering.',
  limit: 'Bilden är för tät för en helanalys. Markera ett utsnitt.',
  empty: 'Inga tydliga prickar hittades. Prova högre känslighet eller markera prickar själv.',
  ambiguous: 'Osäker tolkning. Kontrollera vilka markeringar som hör till motivet.',
};
export default function DotMap({ picture, scan, previous, revise, undo, busy, setBusy }: Props) {
  const { widthPx: w, heightPx: h, candidates } = scan;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [show, setShow] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [tool, choose] = useState<'view' | 'edit' | 'box'>('view');
  const [erase, setErase] = useState(false);
  const [anchor, setAnchor] = useState<Point>();
  const [area, setArea] = useState<ScanBox>();
  const [cursor, setCursor] = useState<Point>();
  const [background, setBackground] = useState<DotBackground>('auto');
  const changes = useMemo(
    () => (previous ? scanDifference(previous.candidates, candidates) : undefined),
    [previous, candidates]
  );
  const [sensitivity, setSensitivity] = useState(50);
  const [warning, setWarning] = useState('');
  const [status, setStatus] = useState('');
  const uncertain = candidates.filter((p) => p.uncertain).length;
  const scale = Math.min(4, (820 * zoom) / Math.max(w, h));
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const url = picture.file ? URL.createObjectURL(picture.file) : undefined;
    node.style.backgroundImage = 'url("' + (url ?? picture.preview) + '")';
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [picture.file, picture.preview]);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    ctx.clearRect(0, 0, node.width, node.height);
    const sx = node.width / w,
      sy = node.height / h;
    if (show)
      for (const p of candidates) {
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, Math.max(3, (p.diameter / 2) * sx + 1), 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#122336';
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.uncertain ? '#ffc83b' : '#48ffcf';
        ctx.stroke();
        if (p.uncertain) {
          ctx.fillStyle = '#ffc83b';
          ctx.fillRect(p.x * sx - 1.75, p.y * sy - 1.75, 3.5, 3.5);
        }
      }
    if (show && changes) {
      for (const [list, regained] of [
        [changes.gained, true],
        [changes.lost, false],
      ] as const) {
        for (const point of list) {
          const x = point.x * sx,
            y = point.y * sy,
            r = Math.max(5, point.diameter * sx * 0.5 + 2);
          ctx.beginPath();
          if (regained) {
            ctx.moveTo(x - r, y);
            ctx.lineTo(x + r, y);
            ctx.moveTo(x, y - r);
            ctx.lineTo(x, y + r);
          } else {
            ctx.moveTo(x - r, y - r);
            ctx.lineTo(x + r, y + r);
            ctx.moveTo(x + r, y - r);
            ctx.lineTo(x - r, y + r);
          }
          ctx.strokeStyle = '#142341';
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.strokeStyle = regained ? '#54d8ff' : '#ff658e';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }
    if (area) {
      ctx.strokeStyle = '#7859ff';
      ctx.lineWidth = 4;
      ctx.strokeRect(
        area.left * sx,
        area.top * sy,
        (area.right - area.left) * sx,
        (area.bottom - area.top) * sy
      );
    }
    for (const p of [anchor, cursor])
      if (p) {
        ctx.strokeStyle = '#ff4fa8';
        ctx.lineWidth = 3;
        ctx.strokeRect(p.x * sx - 6, p.y * sy - 6, 12, 12);
      }
  }, [w, h, scale, candidates, area, show, anchor, cursor, changes]);
  function select(next: typeof tool) {
    choose(next);
    setShow(true);
    setCursor(undefined);
    setAnchor(undefined);
    setWarning('');
    if (next === 'box') setArea(undefined);
  }
  function act(p: Point) {
    if (busy || !show) return;
    setWarning('');
    if (tool === 'box') {
      if (!anchor) {
        setAnchor(p);
        return;
      }
      const box = {
        left: Math.floor(Math.min(anchor.x, p.x)),
        top: Math.floor(Math.min(anchor.y, p.y)),
        right: Math.ceil(Math.max(anchor.x, p.x)),
        bottom: Math.ceil(Math.max(anchor.y, p.y)),
      };
      select('view');
      if (box.right - box.left < 3 || box.bottom - box.top < 3) return setWarning('Välj ett större utsnitt.');
      setArea(box);
      return;
    }
    if (tool !== 'edit') return;
    let nearest: DotCandidate | undefined,
      distance = Infinity;
    for (const point of candidates) {
      const d = Math.hypot(point.x - p.x, point.y - p.y);
      if (d < distance) {
        nearest = point;
        distance = d;
      }
    }
    const radius = Math.max((nearest?.diameter ?? 0) * 0.6, (4 * w) / (canvas.current?.clientWidth || w));
    if (erase && (!nearest || distance >= radius))
      return setWarning('Klicka närmare pricken du vill ta bort.');
    if (!erase && nearest && distance < nearest.diameter * 0.45)
      return setWarning('Här finns redan en prick.');
    const removing = erase;
    if (!removing && candidates.length >= 40000) return setWarning('Du har nått gränsen på 40 000 stenar.');
    const point: DotCandidate = {
      ...p,
      diameter: nearest?.diameter ?? 4,
      rgb: nearest?.rgb ?? [255, 255, 255],
      uncertain: true,
    };
    revise(correctDot(scan, removing ? nearest! : point, removing));
    setStatus(
      removing ? 'En prick togs bort.' : 'En prick lades till i närmaste grupp. Kontrollera färg och storlek.'
    );
  }
  async function run() {
    setBusy(true);
    setWarning('');
    setStatus('');
    try {
      const next = await rescan(picture, sensitivity, scan, area, background);
      setShow(true);
      revise(next);
      setStatus(area ? 'Utsnittet är avläst. Övriga prickar är kvar.' : 'Hela bilden är avläst.');
    } catch (e) {
      setWarning(e instanceof Error ? e.message : 'Bilden kunde inte läsas.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={c.stack}>
      <div className={c.row}>
        <strong>1 · Granska {candidates.length.toLocaleString('sv-SE')} prickar</strong>
        <button
          type="button"
          className={c.link}
          onClick={() => {
            select('view');
            setShow(!show);
          }}
        >
          {show ? 'Visa original' : 'Visa träffar'}
        </button>
      </div>
      {scan.reason && <small className={c.alert}>{reasons[scan.reason]}</small>}
      <div className={styles.viewport}>
        <canvas
          ref={canvas}
          width={Math.max(1, Math.round(w * scale))}
          height={Math.max(1, Math.round(h * scale))}
          className={styles.map}
          data-edit={tool !== 'view'}
          style={{ width: zoom * 100 + '%' }}
          role={tool === 'view' ? 'img' : 'button'}
          tabIndex={tool === 'view' ? -1 : 0}
          aria-label={
            tool === 'box'
              ? 'Markera två motsatta hörn'
              : tool === 'edit'
                ? erase
                  ? 'Ta bort prick i bilden'
                  : 'Lägg till prick i bilden'
                : 'Prickar över originalet'
          }
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (!r.width || !r.height) return;
            setCursor(undefined);
            act({ x: ((e.clientX - r.left) * w) / r.width, y: ((e.clientY - r.top) * h) / r.height });
          }}
          onKeyDown={(e) => {
            const d = e.shiftKey ? 10 : 1;
            const p = cursor ?? { x: w / 2, y: h / 2 };
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              act(p);
              return;
            }
            if (!e.key.startsWith('Arrow')) return;
            e.preventDefault();
            setCursor({
              x: Math.max(
                0,
                Math.min(w, p.x + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0))
              ),
              y: Math.max(0, Math.min(h, p.y + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0))),
            });
          }}
        />
      </div>
      <div className={c.row}>
        <small className={styles.legend}>
          Säkra {candidates.length - uncertain} · <b>Osäkra {uncertain}</b>
        </small>
        <div className={c.examples}>
          {[1, 2, 4, 8].map((z) => (
            <button
              key={z}
              type="button"
              className={c.chip}
              aria-pressed={zoom === z}
              onClick={() => setZoom(z)}
            >
              {z}×
            </button>
          ))}
        </div>
      </div>
      {changes && (
        <small role="status">
          Mot föregående markeringar · rosa × {changes.lost.length} bortfall · blå + {changes.gained.length}{' '}
          nya. Verifiera mot originalet. En förflyttning över en bildpunkt visas som två markeringar.
        </small>
      )}
      <div className={c.cols}>
        <button
          type="button"
          className={c.chip}
          disabled={busy}
          aria-pressed={tool === 'edit'}
          onClick={() => select(tool === 'edit' ? 'view' : 'edit')}
        >
          Rätta prickar
        </button>
        <button
          type="button"
          className={c.chip}
          disabled={busy}
          aria-pressed={tool === 'box' || !!area}
          onClick={() => {
            if (area) setArea(undefined);
            else select(tool === 'box' ? 'view' : 'box');
          }}
        >
          {area ? 'Hela bilden' : 'Välj utsnitt'}
        </button>
      </div>
      {tool === 'edit' && (
        <>
          <div className={c.cols}>
            <button type="button" className={c.chip} aria-pressed={!erase} onClick={() => setErase(false)}>
              Lägg till prick
            </button>
            <button type="button" className={c.chip} aria-pressed={erase} onClick={() => setErase(true)}>
              Ta bort prick
            </button>
          </div>
          <small>
            {erase
              ? 'Klicka på en markering för att ta bort den.'
              : 'Klicka på en tom plats för att lägga till en prick.'}{' '}
            Du kan också använda piltangenterna och Enter. Grupperna beräknas om.
          </small>
        </>
      )}
      {tool === 'box' && (
        <small>
          {anchor
            ? 'Klicka på det motsatta hörnet.'
            : 'Klicka på två motsatta hörn runt det du vill läsa om.'}
        </small>
      )}
      <label>
        Bakgrund vid nästa avläsning
        <select
          value={background}
          disabled={busy}
          onChange={(e) => setBackground(e.target.value as DotBackground)}
        >
          <option value="auto">Automatisk · upptäck ram</option>
          <option value="edge">Bildens ytterkant</option>
          <option value="inside">Innanför ramen</option>
          <option value="local">Lokalt · ojämnt ljus och veck</option>
        </select>
      </label>
      <label>
        Känslighet · {sensitivity}
        <input
          type="range"
          min={0}
          max={100}
          value={sensitivity}
          disabled={busy}
          onChange={(e) => setSensitivity(Number(e.target.value))}
        />
      </label>
      <small>
        Höj känsligheten för bleka prickar. En ny avläsning räknar om grupperna{' '}
        {area ? 'i utsnittet' : 'i hela bilden'}. Dina tillagda och borttagna prickar behålls.
      </small>
      <button type="button" className={c.secondary} disabled={busy || tool === 'box'} onClick={run}>
        {busy ? 'Läser…' : area ? 'Läs om utsnittet' : 'Läs om hela bilden'}
      </button>
      {previous && (
        <button
          type="button"
          className={c.link}
          disabled={busy}
          onClick={() => {
            undo();
            setStatus('Senaste ändringen ångrad.');
            setWarning('');
          }}
        >
          Ångra senaste rättningen
        </button>
      )}
      {status && <small role="status">{status}</small>}
      {warning && (
        <small className={c.alert} role="alert">
          {warning}
        </small>
      )}
    </div>
  );
}
