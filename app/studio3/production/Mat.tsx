import { RotateCcw } from 'lucide-react';
import { defaultMat, faceLabel, matUnit, type Mat, type ProductionPlan, type Sheet } from '../export';
import { nice, type Project } from '../project';
import { Field } from './Workshop';
import c from '../Studio.module.css';
import s from './Production.module.css';

type Props = {
  p: Project;
  mat: Mat;
  setMat: (m: Mat) => void;
  plan: ProductionPlan;
  copies: number;
  setCopies: (n: number) => void;
  series: boolean;
  setSeries: (b: boolean) => void;
  reuse: boolean;
  setReuse: (b: boolean) => void;
};
export function MatControls({
  p,
  mat,
  setMat,
  plan,
  copies,
  setCopies,
  series,
  setSeries,
  reuse,
  setReuse,
}: Props) {
  const units = new Map<string, string[]>();
  for (const l of p.layers) {
    if (l.hidden || l.material !== 'stone') continue;
    const key = matUnit(l);
    const names = units.get(key) ?? [];
    names.push(l.name);
    units.set(key, names);
  }
  const change = (patch: Partial<Mat>) => setMat({ ...mat, ...patch });
  const amount = plan.sheets.reduce(
    (sum, s) => sum + (series && (!reuse || s.material === 'vinyl') ? copies : 1),
    0
  );
  return (
    <div className={s.flow}>
      {!!units.size && (
        <>
          <div className={s.settings}>
            <label className={s.field}>
              Skäryta för flock
              <select
                value={mat.height}
                onChange={(e) => change({ height: +e.target.value as Mat['height'] })}
              >
                <option value="290">29 × 29 cm</option>
                <option value="590">29 × 59 cm</option>
              </select>
            </label>
            <label className={s.field}>
              Kantmarginal
              <select value={mat.pad} onChange={(e) => change({ pad: +e.target.value as Mat['pad'] })}>
                {[3, 5, 8, 10].map((n) => (
                  <option value={n} key={n}>
                    {n} mm
                  </option>
                ))}
              </select>
            </label>
            <label className={s.tick}>
              <input
                type="checkbox"
                checked={mat.pack}
                onChange={(e) => change({ pack: e.target.checked })}
              />
              Packa hela grupper
            </label>
            <button className={c.link} onClick={() => setMat(defaultMat)}>
              <RotateCcw size={14} />
              Återställ ark
            </button>
          </div>
          {mat.pack && p.layers.some((l) => !l.hidden && l.material === 'stone' && l.pair && !l.group) && (
            <label className={s.tick}>
              <input
                type="checkbox"
                checked={!!mat.splitPairs}
                onChange={(e) => change({ splitPairs: e.target.checked })}
              />
              Packa fria spegelkopior var för sig
            </label>
          )}
          {mat.pack ? (
            <details className={s.attachment}>
              <summary>Fäst lager ihop · {units.size} enheter</summary>
              <p>
                Välj samma nummer för lager som ska behålla avståndet mellan sig. Befintliga grupper och fästa
                spegelpar hålls ihop. Varje sida packas för sig. Färg och storlek får separata filer.
              </p>
              <div className={s.attachGrid}>
                {[...units].map(([key, names]) => {
                  const label =
                    faceLabel(key.startsWith('front/') ? 'front' : 'back') + ' · ' + names.join(' + ');
                  return (
                    <label key={key} className={s.field}>
                      <span>{label}</span>
                      <select
                        aria-label={'Fäst ' + label}
                        value={mat.together[key] ?? 0}
                        onChange={(e) => {
                          const together = { ...mat.together };
                          if (e.target.value === '0') delete together[key];
                          else together[key] = +e.target.value;
                          change({ together });
                        }}
                      >
                        <option value={0}>Egen grupp</option>
                        {Array.from({ length: Math.min(40, units.size) }, (_, i) => (
                          <option key={i} value={i + 1}>
                            Fäst ihop {i + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
            </details>
          ) : (
            <p>
              Strassmallarna behåller placeringen på plagget. Packa grupper om du vill spara flock och
              överföra delarna var för sig.
            </p>
          )}
        </>
      )}
      <details className={s.attachment}>
        <summary>
          Antal och kopior · {copies} plagg · {amount} skärfiler i ZIP
        </summary>
        <div className={s.attachGrid}>
          <Field
            label="Antal plagg i serien"
            value={copies}
            min={1}
            max={1000}
            integer
            set={(v) => setCopies(v!)}
          />
          <label className={s.tick}>
            <input type="checkbox" checked={series} onChange={(e) => setSeries(e.target.checked)} />
            Extra skärfiler per plagg
          </label>
          {!!units.size && (
            <label className={s.tick}>
              <input type="checkbox" checked={reuse} onChange={(e) => setReuse(e.target.checked)} />
              Återanvänd flockmallarna
            </label>
          )}
        </div>
        <p>
          Antalet uppdaterar även materialkalkylen.{' '}
          {series
            ? 'Extra filer hamnar i mappen Kopior. Återanvändbara flockmallar ingår en gång.'
            : 'En uppsättning ingår. Upprepa skärningen i skärprogrammet vid behov.'}
        </p>
      </details>
    </div>
  );
}

export function Transfers({
  sheet,
  active,
  focus,
}: {
  sheet: Sheet;
  active: number;
  focus: (n: number) => void;
}) {
  const parts = sheet.transfers!;
  const mm = (x: number, y: number) => 'X ' + nice(x, 2) + ' · Y ' + nice(y, 2) + ' mm';
  return (
    <div className={s.flow}>
      <strong>Dela efter skärning · {parts.length} överföringar</strong>
      <p>
        Välj en del. På arket mäts delens mitt från övre vänstra hörnet. På plagget mäts den från mittlinjen
        och överkanten.
      </p>
      <svg
        role="img"
        aria-label="Grupper på skärarket"
        className={s.cutMap}
        viewBox={'0 0 ' + sheet.w + ' ' + sheet.h}
      >
        <rect width={sheet.w} height={sheet.h} fill="#eeeef6" />
        {parts.map((t, i) => (
          <g key={i} onClick={() => focus(i)}>
            <rect
              x={t.cutX - t.w / 2}
              y={t.cutY - t.h / 2}
              width={t.w}
              height={t.h}
              fill={active === i ? '#674fd7' : '#66718e'}
            />
            <text
              x={t.cutX}
              y={t.cutY}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.min(t.h * 0.8, t.w * 0.65, sheet.w / 18)}
              fill="white"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      {parts.map((t, i) => (
        <button key={i} className={s.select} aria-pressed={active === i} onClick={() => focus(i)}>
          <strong>
            Del {i + 1} · {nice(t.w, 2)} × {nice(t.h, 2)} mm
          </strong>
          <span>Ark · {mm(t.cutX, t.cutY)}</span>
          <span>Plagg · {mm(t.x, t.y)}</span>
        </button>
      ))}
    </div>
  );
}
