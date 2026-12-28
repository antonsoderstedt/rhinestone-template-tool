import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { CutArea, ProfileNote, useCutProfile } from '../production/CutProfile';
import { archive, faceLabel } from '../export';
import { download, filename } from '../storage';
import { nice, profile, type Project } from '../project';
import { savedHtv, sourceWarnings } from './handoff';
import { centre, dimensions, registrationKit, sheetLabel, shortName, type RegistrationFace } from './kit';
import styles from './Registration.module.css';

function Alignment({ face, tone }: { face: RegistrationFace; tone: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { frame, marks, vinyl, dots, sheets } = face;
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const unit = 1200 / Math.max(frame.w, frame.h);
    ctx.canvas.width = Math.ceil(unit * frame.w);
    ctx.canvas.height = Math.ceil(unit * frame.h);
    ctx.scale(unit, unit);
    ctx.translate(frame.w / 2 - frame.x, frame.h / 2 - frame.y);
    for (const item of vinyl) {
      ctx.fillStyle = item.color;
      ctx.fill(new Path2D(item.path), 'evenodd');
    }
    for (const d of dots) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.d / 2, 0, Math.PI * 2);
      ctx.fillStyle = d.color;
      ctx.fill();
    }
    for (const { x, y } of marks) {
      ctx.beginPath();
      ctx.moveTo(x - 2.5, y);
      ctx.lineTo(x + 2.5, y);
      ctx.moveTo(x, y - 2.5);
      ctx.lineTo(x, y + 2.5);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = '#181431';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }, [frame, marks, vinyl, dots]);
  return (
    <section className={styles.face}>
      <h3>
        {faceLabel(face.side)} · {sheets.length} ark
      </h3>
      <canvas
        ref={ref}
        role="img"
        aria-label={'Rättvänd passning, ' + faceLabel(face.side)}
        style={{ background: tone }}
      />
      <details>
        <summary>Tre passmärken · 1:1</summary>
        {marks.map((m, i) => (
          <p key={i}>
            {['Uppe till vänster', 'Uppe till höger', 'Nere till vänster'][i]} · {centre(m)}
          </p>
        ))}
      </details>
      <ol>
        {sheets.map((s) => (
          <li key={s.name}>
            <span className={styles.swatch} style={{ background: s.color }} />
            <b>{sheetLabel(s)}</b>
            <small>
              {dimensions(s)} · mitt {centre(s)}
            </small>
            <small>
              {s.count} {s.material === 'flock' ? 'hål' : 'objekt'} · {shortName(s)}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Results({
  p,
  blocked = [],
  verify,
}: {
  p: Project;
  blocked?: string[];
  verify?: () => Promise<boolean>;
}) {
  const { measured, setMeasured, mat, setMat } = useCutProfile();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const kit = useMemo(() => registrationKit(p, measured, mat), [p, measured, mat]);
  const current = useRef(kit);
  useEffect(() => {
    current.current = kit;
  }, [kit]);
  const errors = [...new Set([...blocked, ...kit.errors])];
  async function save() {
    setBusy(true);
    setNotice('');
    try {
      if (errors.length || !kit.files.length) return;
      if (verify && !(await verify())) throw Error('Projektet har ändrats. Läs in den senaste versionen.');
      if (current.current !== kit) throw Error('Passningen har ändrats. Kontrollera arken igen.');
      const warnings = sourceWarnings(p, savedHtv());
      if (warnings.length) throw Error(warnings[0]);
      download(archive(kit.files), 'application/zip', filename(p.name) + '-passning-prov.zip');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Kunde inte skapa provpaketet.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.stack}>
      <h3>Passning efter vändning</h3>
      <p>
        Mät X från plaggets mittlinje och Y nedåt från överkanten. Plusen finns på passmallarna. Skriv ut i
        100 %.
      </p>
      <ProfileNote mat={mat} measured={measured} />
      <CutArea mat={mat} setMat={setMat} />
      {mat.pack && <p>Passning behåller placeringen på plagget. Packning gäller bara i Skärark.</p>}
      {errors.length > 0 && (
        <div role="alert" className={styles.warn}>
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
      {kit.faces.length > 0 && (
        <div className={styles.faces}>
          {kit.faces.map((face) => (
            <Alignment key={face.side} face={face} tone={p.garment.tone} />
          ))}
        </div>
      )}
      <details>
        <summary>Håldiameter från provbit</summary>
        <p>Välj bara ett mått som du har provskurit. Båda sidorna kontrolleras igen.</p>
        {(profile.holePresets ?? []).map((preset) => (
          <label key={preset.stoneSize}>
            {preset.stoneSize}
            <select
              value={measured[preset.stoneSize] ?? ''}
              onChange={(e) => {
                const next = { ...measured };
                if (e.target.value) next[preset.stoneSize] = Number(e.target.value);
                else delete next[preset.stoneSize];
                setMeasured(next);
              }}
            >
              <option value="">Projektets hålmått</option>
              {preset.calibrationValuesMm?.map((n) => (
                <option key={n} value={n}>
                  {nice(n, 3)} mm
                </option>
              ))}
            </select>
          </label>
        ))}
      </details>
      <button className={styles.primary} disabled={busy || !!errors.length} onClick={save}>
        <Download size={16} />
        Hämta provpaket · ZIP
      </button>
      <p>
        Välj tryckoriginal eller färgvis vinyl. Vänd vinylen en gång efter skärning. Lägg sedan på strass.
        Kontrollera måtten i PASSNING.txt och provskär först.
      </p>
      {notice && (
        <p role="alert" className={styles.warn}>
          {notice}
        </p>
      )}
    </div>
  );
}
