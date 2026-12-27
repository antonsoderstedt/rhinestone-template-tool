import { useMemo, useState } from 'react';
import { ArrowUpRight, Download, LocateFixed } from 'lucide-react';
import { faceLabel, type ProductionPlan, type Side, type SidePlan } from '../export';
import { nice, type Project } from '../project';
import { assemble, type Scene } from '../scene';
import { download } from '../storage';
import { Transfers } from './Mat';
import GroundArt from '../preview/GroundArt';
import c from '../Studio.module.css';
import s from './Production.module.css';

export type Locate = (side: Side, id?: string) => void;
type Base = { p: Project; scene: Scene; onLocate?: Locate };
type Box = { w: number; h: number; x: number; y: number };

export const size = (b: Box) => nice(b.w, 2) + ' × ' + nice(b.h, 2) + ' mm';
const centre = (b: Box) => 'X ' + nice(b.x, 1) + ' · Y ' + nice(b.y, 1) + ' mm';

// A lightweight positioning sketch. Only the dedicated cut exporter writes holes.
export function MapView({ p, scene, side, focus }: Base & { side: Side; focus?: Box }) {
  const garment = useMemo(() => ({ ...p.garment, side }), [p.garment, side]);
  const visible = useMemo(() =>
    p.garment.side === side ? scene : assemble({ ...p, garment }), [garment, p, scene, side]);
  const { face } = visible;
  const paths = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const dot of visible.dots) {
      const color = visible.bad.has(dot.id) ? '#f33434' : dot.color;
      let list = groups.get(color);
      if (!list) groups.set(color, list = []);
      const d = +dot.d.toFixed(3), r = d / 2;
      list.push('M' + (dot.x - r).toFixed(2) + ' ' + dot.y.toFixed(2) +
        'a' + r + ' ' + r + ' 0 1 0 ' + d + ' 0a' + r + ' ' + r + ' 0 1 0 -' + d + ' 0');
    }
    return Array.from(groups, ([color, list]) => <path key={color} fill={color} d={list.join('')} />);
  }, [visible]);
  const top = face.y - face.h / 2;
  return (
    <svg className={s.map} role="img" aria-label={'Placering · ' + faceLabel(side)}
      viewBox={[face.x - face.w * 0.56, top - face.h * 0.055, face.w * 1.12, face.h * 1.11].join(' ')}>
      <GroundArt garment={garment} />
      {visible.vinyl.map((v, i) => <path key={i} fill={v.color} fillRule="evenodd" d={v.path} />)}
      {paths}
      {focus && <g transform={`translate(${face.x} ${top})`} stroke="#7662ff" strokeWidth={2} fill="none">
        <path d={'M0 ' + focus.y + 'H' + focus.x + 'V0'} strokeDasharray="7 5" />
        <rect x={focus.x - focus.w / 2 - 3} y={focus.y - focus.h / 2 - 3}
          width={focus.w + 6} height={focus.h + 6} strokeWidth={3} />
        <circle cx={focus.x} cy={focus.y} r={5} fill="#fff" />
      </g>}
    </svg>
  );
}

export function SideCard({ p, scene, row, choose, onLocate }: Base & { row: SidePlan; choose: () => void }) {
  const side = faceLabel(row.side);
  const hasArt = row.placements.length > 0;
  return (
    <div className={s.card}>
      <button className={s.view} disabled={!hasArt} onClick={choose} aria-label={'Se placering · ' + side}>
        <MapView p={p} scene={scene} side={row.side} />
        {hasArt && <LocateFixed size={16} />}
      </button>
      <div className={s.text}>
        <h3>{side}</h3>
        <p>{hasArt ? nice(row.stoneCount) + ' stenar · ' + nice(row.vinylCount) + ' vinyldelar' : 'Inga synliga motiv'}</p>
        {row.errors.map((error, i) => <p className={s.danger} key={i}>{error}</p>)}
        {onLocate && row.issueIds.map(id => (
          <button key={id} className={c.link} onClick={() => onLocate(row.side, id)}>
            Visa {p.layers.find(l => l.id === id)?.name ?? 'lager'} <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function Placement({ p, scene, row, plan, select, onLocate }: Base & {
  row: SidePlan; plan: ProductionPlan; select: (side: Side) => void;
}) {
  const [active, set] = useState(0);
  const measure = p.garment.photos?.[row.side] ?? p.garment.measurement;
  const focus = row.placements[active] ?? row.placements[0];
  const guide = plan.files.find(f => f.name === faceLabel(row.side) + '/guide/placering-ej-skarfil.svg');
  return (
    <div className={s.grid}>
      <MapView p={p} scene={scene} side={row.side} focus={focus} />
      <div className={s.flow}>
        <div className={s.bar}>
          {plan.sides.map(({ side }) => (
            <button className={c.secondary} key={side} aria-pressed={row.side === side} onClick={() => {
              set(0);
              select(side);
            }}>{faceLabel(side)}</button>
          ))}
          {guide && <button className={c.link} onClick={() =>
            download(guide.data, 'image/svg+xml', faceLabel(row.side) + '-placering-ej-skarfil.svg')}>
            <Download size={14} />Hämta guide
          </button>}
        </div>
        {measure && <strong>Egna plaggmått · {size({ ...measure, x:0, y:0 })}</strong>}
        <p>Måtten anger motivets mitt. X mäts från mittlinjen, med minus åt vänster i bilden.
          Y mäts nedåt från plaggets överkant. Mät plagget och kontrollera sömmarna före överföring.</p>
        {!focus && <p>Inga synliga motiv på den här sidan.</p>}
        {row.placements.map((item, i) => (
          <div className={s.line} key={i}>
            <button className={s.select} aria-pressed={item === focus} onClick={() => set(i)}>
              <strong>{item.label}{item.mirrored && ' · spegelkopia'}</strong>
              <span>{size(item)} · {centre(item)}</span>
            </button>
            {onLocate && <button className={c.icon} aria-label={'Redigera ' + item.label}
              onClick={() => onLocate(row.side, item.id)}><ArrowUpRight /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Sheets({ p, scene, plan }: Base & { plan: ProductionPlan }) {
  const [index, select] = useState(0);
  const active = plan.sheets[index] ?? plan.sheets[0];
  const [transfer, focus] = useState(0);
  const part = active?.transfers?.[transfer] ? transfer : 0;
  if (!active) return <p>Skärarken blir tillgängliga när alla synliga lager klarar kontrollen.</p>;
  return (
    <div className={s.grid}>
      <MapView p={p} scene={scene} side={active.side} focus={active.transfers?.[part] ?? active} />
      <div className={s.flow}>
        <h3>Skärark för ett plagg</h3>
        <p>Fäst varje ark som en enhet i skärprogrammet. Kontrollera måtten efter import.
          Behåll strassmallarna rättvända. Vinylen är redan speglad.</p>
        {!active.transfers && <p>X mäts från plaggets mitt och Y från överkanten till arkets mitt.</p>}
        {plan.sheets.map((item, i) => {
          const file = plan.files.find(f => f.name === item.name)!;
          return (
            <div className={s.flow} key={item.name}>
            <div className={s.line}>
              <button className={s.select} aria-pressed={item === active} onClick={() => { select(i); focus(0); }}>
                <strong><i style={{ background: item.color }} />{i + 1} · {faceLabel(item.side)} · {item.ss ?? 'Vinyl'} · {item.color}</strong>
                <span>{size(item)} · {item.count} {item.ss ? 'hål' : 'delar'}</span>
                <span>{item.transfers ? item.transfers.length + ' packade delar' : centre(item)}</span>
              </button>
              <button className={c.secondary} aria-label={'Hämta SVG · ark ' + (i + 1)} onClick={() =>
                download(file.data, 'image/svg+xml', item.name.replaceAll('/', '-'))}>
                <Download size={14} /> SVG
              </button>
            </div>
            {item === active && item.transfers && <Transfers sheet={item} active={part} focus={focus}/>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
