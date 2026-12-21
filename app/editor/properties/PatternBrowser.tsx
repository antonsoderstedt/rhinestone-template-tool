'use client';

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronUp, FlipHorizontal2, Search, X } from 'lucide-react';
import { useLanguage, useT } from '../../lib/i18n';
import {
  createAllOverTemplate,
  clampCustomSpacing,
  type PatternDensity,
  type StoneSizeId,
  type RhinestoneTemplate,
  type PatternPreset,
} from '@/src/lib/rhinestone-engine/index';
import { printDefaults } from '@/src/lib/rhinestone-engine/allOver/garmentPrints';
import { GARMENT_PRINTS, type PrintDesign, type PrintGroup } from '@/src/lib/rhinestone-engine/allOver/printLibrary';
import type { GridToolState } from '../editorState/types';
import { stoneColourOf } from '../stoneColours';
import { choosePrint } from './GarmentGallery';
import { MANUAL_PRESETS, patternLibraryUpdates } from './PatternLibrary';
import styles from './PatternBrowser.module.css';

type Entry = PrintDesign | PatternPreset;
type Group = PrintGroup | 'basic' | 'all';
const groups: Record<Group, [string, string]> = {
  all: ['All', 'Alla'],
  pocket: ['Back pockets', 'Bakfickor'],
  denim: ['All-over', 'Heltäckande'],
  repeat: ['Seamless', 'Sömlösa'],
  bandana: ['Bandana', 'Bandana'],
  trim: ['Borders', 'Bårder'],
  basic: ['Basics', 'Grundmönster'],
};
const sizes: StoneSizeId[] = ['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'];
const densities: PatternDensity[] = ['tight', 'standard', 'open'];
const featured = [
  'heart-net',
  'glasswing',
  'puppy',
  'visitor',
  'devil-heart',
  'satin-tail',
  'flower-check',
  'inferno',
  'pendant',
  'razor-wing',
  'zodiac-leo',
  'tongue',
  'wyrm',
  'melt',
  'puppy-duo',
  'magic-horse',
  'heart-on-fire',
  'seraph',
  'cherry-bomb',
  'clover',
  'wild',
  'corset',
  'swag',
  'surf',
  'quilt',
  'sugar',
  'lucky',
  'lace-bow',
];
const prints = [...GARMENT_PRINTS].sort((a, b) => {
  const rank = (p: PrintDesign) =>
    featured.includes(p.id) ? featured.indexOf(p.id) : p.draw ? featured.length : featured.length + 1;
  return rank(a) - rank(b);
});
const entries: Entry[] = [...prints, ...MANUAL_PRESETS];
function groupOf(item: Entry) {
  return 'group' in item ? item.group : 'basic';
}
const tags: Record<string, string> = {
  'heart-on-fire': 'y2k tattoo eld flammor flames',
  seraph: 'y2k tattoo wings vingar ängel',
  relic: 'goth tattoo y2k kors',
  'cherry-bomb': '90s 90-tal y2k retro rockabilly',
  orbit: 'y2k space saturnus',
  surf: '90s 90-tal y2k blomma flower hawaii',
  corset: 'y2k corset',
  speed: '90s 90-tal tattoo flames eld',
  twin: 'y2k tribal',
  lucky: '90s 90-tal retro',
  sugar: 'y2k punk döskalle',
  thorn: 'y2k tattoo',
  'lace-bow': 'y2k coquette',
  'heart-chain': 'y2k chain kedja',
  pins: 'coquette y2k',
  flight: 'fjäril butterfly butterflies',
  kiss: 'mun mouth lips',
  monarch: 'fjärilar butterfly butterflies',
  stellar: 'stjärna star',
  hearts: 'hjärta heart',
  love: 'hjärta heart',
  wild: 'animal djurmönster',
  zebra: 'animal djurmönster',
  leopard: 'animal djurmönster',
  soda: '90s 90-tal',
  'flame-hem': 'y2k flames eld flammor',
};
function norm(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f-]/g, '');
}
function plan(item: Entry, size: StoneSizeId, density: PatternDensity, thumb = false, mirror = false) {
  const updates = 'group' in item ? choosePrint(item, size, density) : patternLibraryUpdates(item, size, density, null);
  if (mirror && groupOf(item) === 'pocket') updates.areaStyle = { ...updates.areaStyle, printMirror: true };
  const width = Number(updates.areaWidthMm || 270),
    height = Number(updates.areaHeightMm || 270);
  const settings: Partial<GridToolState> = {
    ...updates,
    areaShape: 'rectangle',
    areaWidthMm: width,
    areaHeightMm: height,
    areaSeed: 1,
    stoneSize: size,
  };
  // Show a detail of plain grids in the card, and the complete sheet in the inspector.
  const detail = thumb && (!('group' in item) || (item.group === 'denim' && item.id !== 'fade'));
  const template = createAllOverTemplate({
    id: 'grid-preview',
    name: 'All over',
    widthMm: detail ? 140 : width,
    heightMm: detail ? 140 : height,
    stoneSize: size,
    pattern: updates.areaPattern!,
    style: updates.areaStyle,
    densityPreset: 'custom',
    customSpacingMm: clampCustomSpacing(size, Number(updates.customSpacingMm)),
    seed: 1,
  });
  return { settings, template };
}

// Compact preview only. Cut export still gets the original, individually sized circles.
const Preview = memo(function Preview({ template }: { template: RhinestoneTemplate }) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const paths = new Map<string, string[]>();
  for (const {
    center: { x, y },
    holeDiameterMm: d,
    metadata,
  } of template.stones) {
    const r = d / 2;
    left = Math.min(left, x - r);
    top = Math.min(top, y - r);
    right = Math.max(right, x + r);
    bottom = Math.max(bottom, y + r);
    const colour = stoneColourOf({ metadata }) ?? '#fcfaff';
    if (!paths.has(colour)) paths.set(colour, []);
    paths.get(colour)!.push(`M${(x - r).toFixed(2)} ${y.toFixed(2)}a${r} ${r} 0 1 0 ${d} 0a${r} ${r} 0 1 0 ${-d} 0`);
  }
  if (!paths.size) return null;
  return (
    <svg aria-hidden="true" viewBox={[left - 3, top - 3, right - left + 6, bottom - top + 6].join(' ')}>
      {Array.from(paths, ([colour, dots]) => (
        <path key={colour} d={dots.join('')} fill={colour} />
      ))}
    </svg>
  );
});
const Sample = memo(function Sample({ item }: { item: Entry }) {
  const sample = useMemo(() => plan(item, 'SS10', 'standard', true), [item]);
  return <Preview template={sample.template} />;
});

function usePatternPlan(item: Entry | undefined, size: StoneSizeId, density: PatternDensity, mirror: boolean) {
  return useMemo(() => (item ? plan(item, size, density, false, mirror) : null), [item, size, density, mirror]);
}

type Props = {
  grid: GridToolState;
  replacesDraft: boolean;
  onClose: () => void;
  onChoose: (updates: Partial<GridToolState>, template: RhinestoneTemplate) => void;
};
export default function PatternBrowser({ grid, replacesDraft, onClose, onChoose }: Props) {
  const sv = useLanguage() === 'sv';
  const tr = (en: string, se: string) => (sv ? se : en);
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState<Group>('all');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [selected, pick] = useState<Entry>(
    () => entries.find((d) => d.id === (grid.areaStyle?.printId ?? grid.areaPreset?.id)) ?? entries[0]!,
  );
  const [size, setSize] = useState(grid.stoneSize);
  const [mirror, setMirror] = useState(!!grid.areaStyle?.printMirror);
  const [density, setDensity] = useState<PatternDensity>(() =>
    'group' in selected && grid.areaStyle?.printId === selected.id
      ? (densities.find((k) => printDefaults(selected, size, k).pitch === grid.customSpacingMm) ?? 'standard')
      : (grid.areaPreset?.density ?? 'standard'),
  );
  const title = (item: Entry) => ('group' in item ? tr(item.en, item.sv) : t(item.label));
  const groupName = (g: Group) => groups[g][sv ? 1 : 0];
  const terms = norm(search.trim()).split(/\s+/);
  const matches = entries.filter((item) => {
    const words = norm(
      [
        item.id,
        title(item),
        'group' in item ? [item.en, item.sv, item.keywords].join(' ') : item.label,
        ...groups[groupOf(item)],
        tags[item.id] ?? '',
      ].join(' '),
    );
    return terms.every((s) => words.includes(s));
  });
  const shown = matches.filter((d) => group === 'all' || group === groupOf(d));
  const current = shown.includes(selected) ? selected : shown[0];
  const result = usePatternPlan(current, size, density, mirror);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [search, group]);
  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gallery-title"
      className={styles.browser}
      onCancel={onClose}
    >
      <header>
        <h2 tabIndex={-1} id="gallery-title">
          {t('Pattern library')}
        </h2>
        <label className={styles.search}>
          <Search size={17} />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setExpanded(false);
            }}
            aria-label={tr('Search patterns', 'Sök mönster')}
            placeholder={tr('Butterflies, zodiac, Y2K…', 'Fjärilar, stjärntecken, Y2K…')}
          />
        </label>
        <button type="button" aria-label={tr('Close library', 'Stäng bibliotek')} onClick={onClose}>
          <X size={21} />
        </button>
      </header>
      <nav aria-label={tr('Filter by use', 'Filtrera efter användningsområde')}>
        {(Object.keys(groups) as Group[]).map((g) => (
          <button
            type="button"
            key={g}
            aria-pressed={g === group}
            onClick={() => {
              setGroup(g);
              setExpanded(false);
            }}
          >
            {groupName(g)} <span>{g === 'all' ? matches.length : matches.filter((i) => groupOf(i) === g).length}</span>
          </button>
        ))}
      </nav>
      <div className={styles.body}>
        <div className={styles.list} ref={list} data-testid="pattern-results">
          {shown.map((item) => (
            <button
              type="button"
              key={item.id}
              data-testid={'pattern-card-' + item.id}
              aria-pressed={current === item}
              onClick={() => pick(item)}
            >
              <div className={styles.fabric}>
                <Sample item={item} />
                {current === item && (
                  <span className={styles.check}>
                    <Check size={15} />
                  </span>
                )}
              </div>
              <strong>{title(item)}</strong>
              <small>{groupName(groupOf(item))}</small>
            </button>
          ))}
          {!shown.length && (
            <div className={styles.empty}>
              <p>{tr('No matching patterns', 'Inga matchande mönster')}</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setGroup('all');
                }}
              >
                {tr('Show all patterns', 'Visa alla mönster')}
              </button>
            </div>
          )}
        </div>
        {current && result && (
          <aside data-expanded={expanded}>
            <div className={styles.fabric}>
              <Preview template={result.template} />
            </div>
            <div className={styles.info} aria-live="polite">
              {groupOf(current) === 'pocket' && (
                <button
                  className={styles.mirror}
                  type="button"
                  aria-pressed={mirror}
                  onClick={() => setMirror(!mirror)}
                >
                  <FlipHorizontal2 size={15} />
                  {tr('Mirror', 'Spegelvänd')}
                </button>
              )}
              <strong>{title(current)}</strong>
              <p>
                {result.settings.areaWidthMm} × {result.settings.areaHeightMm} mm · {result.template.stones.length}{' '}
                {tr('stones', 'stenar')}
              </p>
            </div>
            <button
              className={styles.expand}
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? tr('Less', 'Dölj') : size}
              {expanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>
            <div className={styles.controls}>
              <fieldset>
                <legend>{tr('Stone size', 'Stenstorlek')}</legend>
                <div>
                  {sizes.map((s) => (
                    <button type="button" key={s} onClick={() => setSize(s)} aria-pressed={size === s}>
                      {s}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>{tr('Density', 'Täthet')}</legend>
                <div>
                  {densities.map((d, i) => (
                    <button type="button" key={d} onClick={() => setDensity(d)} aria-pressed={density === d}>
                      {[tr('Tight', 'Tät'), 'Standard', tr('Open', 'Gles')][i]}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            {replacesDraft && (
              <p className={styles.note}>
                {tr('Replaces the current draft. You can undo this.', 'Ersätter aktuellt utkast. Du kan ångra bytet.')}
              </p>
            )}
            <button
              className={styles.apply}
              data-testid="use-pattern"
              type="button"
              onClick={() => onChoose(result.settings, result.template)}
            >
              {tr('Use pattern', 'Använd mönster')}
              <ArrowRight size={17} />
            </button>
          </aside>
        )}
      </div>
    </dialog>
  );
}
