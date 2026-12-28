import { useId, useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, Group, Trash2, Ungroup, X } from 'lucide-react';
import { nice, swatches, type Layer, type Project } from '../project';
import type { Scene } from '../scene';
import { arrange } from './arrange';
import { materialRows, type LayerSelection } from './layerSelection';
import c from '../Studio.module.css';
import styles from './LayerTabs.module.css';

const names = ['Kristall', 'Rosa', 'Rubin', 'Ametist', 'Safir', 'Mint', 'Guld', 'Jet'];
export const swatchName = (color: string) => names[swatches.indexOf(color)] ?? color.toUpperCase();

type Selection = {
  p: Project;
  ids: string[];
  select: (id: string) => void;
  pickMany?: LayerSelection['pickMany'];
};

function Materials({ p, scene, ids, select, pickMany }: Selection & { scene: Scene }) {
  const rows = useMemo(() => materialRows(p, scene.entries), [p, scene.entries]);
  if (!rows.length) return <p>Inga synliga stenar eller vinyllager på den här sidan.</p>;
  return (
    <div className={c.stackSm}>
      <p>Tryck på en färg för att markera hela lager på den här sidan.</p>
      <div className={c.layerList}>
        {rows.map(({ color, material, count, sizes, movable, ids: all }) => {
          const targets = all.length === 1 ? all : movable;
          const chosen = ids.length === targets.length && targets.every((id) => ids.includes(id));
          const excluded = all.length - targets.length;
          return (
            <button
              key={material + color}
              className={styles.color}
              aria-pressed={!!targets.length && chosen}
              title={color.toUpperCase()}
              disabled={!targets.length || (targets.length > 1 && !pickMany)}
              onClick={() => {
                if (targets.length === 1 && !movable.length) select(targets[0]);
                else if (pickMany) pickMany(targets);
                else select(targets[0]);
              }}
            >
              <span className={styles.swatch} style={{ backgroundColor: color }} />
              <span>
                <strong>
                  {swatchName(color)} · {material === 'stone' ? 'Strass' : 'Vinyl'}
                </strong>
                <small>
                  {all.length} lager
                  {material === 'stone' && ' · ' + nice(count) + ' st · ' + sizes.join(', ')}
                </small>
                {excluded > 0 && <small>Flerval hoppar över låsta och heltäckande lager ({excluded}).</small>}
              </span>
              {chosen && !!targets.length && <Check size={16} aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Tabs = Selection & {
  children: ReactNode;
  scene: Scene;
  count: number;
  close: () => void;
};

export function LayerTabs({ children, close, count, ...selection }: Tabs) {
  const key = useId();
  const [tab, choose] = useState(0);
  return (
    <>
      <div className={styles.header}>
        <div role="tablist" aria-label="Lager och färger" className={styles.tabs}>
          {['Lager · ' + count, 'Materialfärger'].map((label, i) => (
            <button
              key={i}
              id={key + '-tab-' + i}
              role="tab"
              aria-controls={key + '-panel-' + i}
              aria-selected={i === tab}
              tabIndex={i === tab ? 0 : -1}
              onClick={() => choose(i)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                e.preventDefault();
                e.stopPropagation();
                const next = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - i;
                choose(next);
                document.getElementById(key + '-tab-' + next)?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button className={c.icon} title="Stäng egenskaper" aria-label="Stäng egenskaper" onClick={close}>
          <X size={17} />
        </button>
      </div>
      <div hidden={tab !== 0} id={key + '-panel-0'} role="tabpanel" aria-labelledby={key + '-tab-0'}>
        {children}
      </div>
      <div hidden={tab !== 1} id={key + '-panel-1'} role="tabpanel" aria-labelledby={key + '-tab-1'}>
        {tab === 1 && <Materials {...selection} />}
      </div>
    </>
  );
}

type MultiProps = {
  p: Project;
  layers: Layer[];
  change: (next: Project) => void;
  copy: () => void;
  remove: () => void;
};

export function MultiProperties({ p, layers, change, copy, remove }: MultiProps) {
  const [error, report] = useState('');
  const invalid = layers.some((l) => l.locked || l.hidden || l.kind === 'fabric');
  const sameGroup = layers[0].group && layers.every((l) => l.group === layers[0].group);
  function group(type: 'group' | 'ungroup') {
    report('');
    try {
      change(
        arrange(
          p,
          layers.map((l) => l.id),
          { type }
        )
      );
    } catch (e) {
      report(e instanceof Error ? e.message : 'Kontrollera markeringen.');
    }
  }
  return (
    <section className={c.stackSm}>
      <div className={c.between}>
        <h3>{layers.length} lager markerade</h3>
        <div className={c.row}>
          <button
            className={c.icon}
            aria-label="Duplicera markerade lager"
            title="Duplicera"
            disabled={invalid}
            onClick={copy}
          >
            <Copy />
          </button>
          <button
            className={c.icon}
            aria-label="Ta bort markerade lager"
            title="Ta bort"
            disabled={invalid}
            onClick={remove}
          >
            <Trash2 />
          </button>
        </div>
      </div>
      <div className={c.cols + ' ' + styles.groups}>
        <button
          className={c.secondary}
          aria-label="Gruppera markerade lager"
          disabled={invalid || !!sameGroup}
          onClick={() => group('group')}
        >
          <Group size={15} />
          Gruppera
        </button>
        <button
          className={c.secondary}
          aria-label="Dela upp markerade lager"
          disabled={invalid || !layers.some((l) => l.group)}
          onClick={() => group('ungroup')}
        >
          <Ungroup size={15} />
          Dela upp
        </button>
      </div>
      <p>
        {invalid
          ? 'Välj synliga, olåsta motiv för att ändra flera samtidigt.'
          : 'Dra markeringen på plagget eller välj Ordna för att justera avståndet.'}
      </p>
      {error && (
        <p role="alert" className={c.warn}>
          {error}
        </p>
      )}
    </section>
  );
}
