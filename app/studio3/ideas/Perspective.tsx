import { useId, useRef, useState } from 'react';
import Image from 'next/image';
import { Scan, Undo2, X } from 'lucide-react';
import { correctedPicture, type Picture } from './pictures';
import { measureInput, projection, rectangle, unbow, type Bow } from './rectify';
import c from './ideas.module.css';

const labels = ['Övre vänstra hörnet', 'Övre högra hörnet', 'Nedre högra hörnet', 'Nedre vänstra hörnet'];
const clamp = (value: number) => Math.min(1, Math.max(0, value));
type Props = { picture: Picture; onPick: (p: Picture) => void };
function Editor({ picture, onPick, exit }: Props & { exit: () => void }) {
  const base = picture.correction?.original ?? picture;
  const { widthPx: w, heightPx: h } = base.image;
  const positionId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const [corners, setCorners] = useState(picture.correction?.corners ?? rectangle);
  const [width, setWidth] = useState(String(picture.correction?.measure?.width ?? ''));
  const [height, setHeight] = useState(String(picture.correction?.measure?.height ?? ''));
  const [bow, setBow] = useState<Bow>(picture.correction?.bow ?? { axis: 'y', offset: 0 });
  const [warp, setWarp] = useState(!!picture.correction?.bow?.offset);
  const [working, setWorking] = useState(false);
  const [copy, setCopy] = useState<Picture>();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const oldCount = base.pattern?.points.length,
    newCount = copy?.pattern?.points.length;
  const changed = !!oldCount && oldCount !== newCount;
  const outline = 'M' + corners.map((p) => p.x * 100 + ' ' + p.y * 100).join(' L') + ' Z';
  let warning = '',
    mesh = '';
  try {
    const { project } = projection(w, h, corners, measureInput(width, height));
    if (warp)
      for (const line of [0.25, 0.5, 0.75])
        for (let i = 0; i <= 32; i++) {
          const p = bow.axis === 'x' ? unbow(line, i / 32, bow) : unbow(i / 32, line, bow);
          const q = project(p.x, p.y);
          mesh += (i ? 'L' : 'M') + q.x * 100 + ' ' + q.y * 100 + ' ';
        }
  } catch (e) {
    warning = e instanceof Error ? e.message : 'Kontrollera hörnen och måtten.';
  }
  function move(index: number, x: number, y: number) {
    if (working) return;
    setCorners((points) => points.map((p, i) => (i === index ? { x: clamp(x), y: clamp(y) } : p)));
    setError('');
  }
  async function preview() {
    setError('');
    setChecked(false);
    setWorking(true);
    try {
      setCopy(await correctedPicture(base, corners, measureInput(width, height), warp ? bow : undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Prova en mindre yta.');
    } finally {
      setWorking(false);
    }
  }
  return (
    <>
      <div className={c.row}>
        <strong>{copy ? 'Granska kopian' : 'Räta upp och beskär'}</strong>
        <button type="button" className={c.chip} onClick={exit} aria-label="Stäng beskärning">
          <X size={16} />
        </button>
      </div>
      {copy ? (
        <>
          <div className={c.cols}>
            {[base, copy].map((item, i) => (
              <div key={i} className={c.stack}>
                <strong>{i ? 'Kopia' : 'Original'}</strong>
                <Image
                  className={c.compareCopy}
                  unoptimized
                  src={item.preview}
                  width={item.image.widthPx}
                  height={item.image.heightPx}
                  alt={i ? 'Upprätad kopia' : 'Obeskuret original'}
                />
                <small>
                  {item.pattern
                    ? item.pattern.points.length.toLocaleString('sv-SE') + ' prickar hittades'
                    : 'Inget tydligt prickmönster'}
                </small>
              </div>
            ))}
          </div>
          {changed ? (
            <div className={c.alert}>
              Antalet hittade prickar har ändrats. En del kan ha hamnat utanför eller smält ihop.{' '}
              {newCount ? '' : 'Kopian tolkas nu som en vanlig bild.'}
              <label className={c.check}>
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
                Jag har granskat skillnaden och vill använda kopian.
              </label>
            </div>
          ) : (
            <small>
              Kontrollera att alla viktiga detaljer finns med. Du kan alltid gå tillbaka till originalet i den
              här vyn.
            </small>
          )}
          <div className={c.cols}>
            <button type="button" className={c.secondary} onClick={() => setCopy(undefined)}>
              Ändra hörn
            </button>
            <button
              type="button"
              className={c.primary}
              disabled={changed && !checked}
              onClick={() => {
                exit();
                onPick(copy);
              }}
            >
              Använd kopian
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Dra de fyra hörnen runt motivet på en plan yta. Finjustera med piltangenterna. Håll skift för
            större steg.
          </p>
          <div className={c.workArea}>
            <div
              ref={stage}
              className={c.fourPoints}
              style={{ aspectRatio: String(w / h), width: 'min(100%, ' + (46 * w) / h + 'dvh)' }}
            >
              <Image
                unoptimized
                src={base.preview}
                width={w}
                height={h}
                draggable={false}
                alt="Original med flyttbara hörn"
              />
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d={'M0 0 H100 V100 H0 Z ' + outline} fillRule="evenodd" fill="#15112699" />
                <path
                  d={outline}
                  stroke="white"
                  strokeWidth={4}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={outline}
                  stroke="#5842d9"
                  strokeWidth={2}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
                {mesh && (
                  <g fill="none">
                    <path d={mesh} strokeWidth={3} stroke="#202033" vectorEffect="non-scaling-stroke" />
                    <path d={mesh} strokeWidth={1.5} stroke="#88f4dd" vectorEffect="non-scaling-stroke" />
                  </g>
                )}
              </svg>
              {corners.map(({ x, y }, i) => (
                <button
                  key={i}
                  type="button"
                  className={c.corner}
                  disabled={working}
                  aria-label={labels[i]}
                  aria-describedby={positionId + i}
                  style={{ left: x * 100 + '%', top: y * 100 + '%' }}
                  onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                  onPointerMove={(e) => {
                    if (!stage.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                    const box = stage.current.getBoundingClientRect();
                    if (box.width && box.height)
                      move(i, (e.clientX - box.x) / box.width, (e.clientY - box.y) / box.height);
                  }}
                  onKeyDown={(e) => {
                    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
                    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
                    if (!dx && !dy) return;
                    e.preventDefault();
                    const step = e.shiftKey ? 10 : 1;
                    move(i, x + (dx * step) / w, y + (dy * step) / h);
                  }}
                >
                  {i + 1}
                  <span hidden id={positionId + i}>
                    {Math.round(x * 100)} % från vänster, {Math.round(y * 100)} % från toppen
                  </span>
                </button>
              ))}
            </div>
          </div>
          <label className={c.check}>
            <input
              type="checkbox"
              checked={warp}
              disabled={working}
              onChange={(e) => setWarp(e.target.checked)}
            />
            Räta ut ett tygveck
          </label>
          {warp && (
            <>
              <small>
                Följ böjningen i trycket med stödlinjerna. På kopian blir de raka. Använd för en jämn böjning
                där hela motivet syns.
              </small>
              <label>
                Linjer i motivet
                <select
                  disabled={working}
                  value={bow.axis}
                  onChange={(e) => setBow({ ...bow, axis: e.target.value === 'y' ? 'y' : 'x' })}
                >
                  <option value="y">Vågräta</option>
                  <option value="x">Lodräta</option>
                </select>
              </label>
              <label>
                Böjning · {Math.round(bow.offset * 100)} %
                <input
                  type="range"
                  min={-18}
                  max={18}
                  disabled={working}
                  value={Math.round(bow.offset * 100)}
                  onChange={(e) => setBow({ ...bow, offset: Number(e.target.value) / 100 })}
                />
              </label>
              <button
                type="button"
                className={c.link}
                disabled={working}
                onClick={() => setBow({ ...bow, offset: 0 })}
              >
                Nollställ böjning
              </button>
            </>
          )}
          <div className={c.row}>
            <strong>Ytans verkliga mått · valfritt</strong>
            <button
              type="button"
              disabled={working}
              className={c.link}
              onClick={() => {
                setCorners(rectangle);
                setError('');
              }}
            >
              <Undo2 size={14} />
              Återställ hörn
            </button>
          </div>
          <div className={c.cols}>
            <label>
              Bredd (mm)
              <input
                disabled={working}
                inputMode="decimal"
                placeholder="Automatisk"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </label>
            <label>
              Höjd (mm)
              <input
                disabled={working}
                inputMode="decimal"
                placeholder="Automatisk"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
          </div>
          <small>
            Utan mått uppskattas proportionerna. Veck och ojämnt tyg kan förvränga bilden. Originalet förblir
            oförändrat.
          </small>
          {(warning || error) && (
            <p role="alert" className={c.alert}>
              {warning || error}
            </p>
          )}
          <button type="button" className={c.primary} disabled={working || !!warning} onClick={preview}>
            {working ? 'Rätar upp bilden…' : 'Förhandsvisa kopia'}
          </button>
        </>
      )}
    </>
  );
}
export default function Perspective({ picture, onPick }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const measure = picture.correction?.measure;
  return (
    <>
      <div className={c.row}>
        <button
          className={c.link}
          type="button"
          onClick={() => {
            setOpen(true);
            dialog.current?.showModal();
          }}
        >
          <Scan size={15} />
          Räta upp och beskär
        </button>
        {picture.correction && (
          <button className={c.link} type="button" onClick={() => onPick(picture.correction!.original)}>
            Återställ original
          </button>
        )}
      </div>
      {picture.correction && (
        <small>
          Du använder en upprätad kopia{measure ? ' · ' + measure.width + ' × ' + measure.height + ' mm' : ''}
          .
        </small>
      )}
      <dialog
        ref={dialog}
        aria-label="Räta upp och beskär"
        className={c.straighten}
        onClose={() => setOpen(false)}
        onKeyDown={(e) => e.stopPropagation()}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onPaste={(e) => e.stopPropagation()}
      >
        {open && <Editor picture={picture} onPick={onPick} exit={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}
