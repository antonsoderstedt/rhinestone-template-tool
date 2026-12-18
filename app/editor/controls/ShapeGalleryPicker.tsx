'use client';

import { useState } from 'react';
import { artworkGroups, artworkShapes } from '../../lib/artworkShapes';
import { GALLERY_SHAPES, type GalleryShape } from '../../lib/shapeGallery';
import { editorFieldLabelClassName } from './controlStyles';

import { useT } from '../../lib/i18n';
/** Ready-made shapes to start from, for people who have no file yet. */
export default function ShapeGalleryPicker({ onPick, selectedName, label, artwork = false, selectedSvg }: { artwork?: boolean; selectedSvg?: string | null; onPick: (shape: GalleryShape) => void; selectedName?: string | null; label?: string }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>(() => artworkShapes.find(s => s.svg === selectedSvg)?.group ??
    (GALLERY_SHAPES.some(s => s.svg === selectedSvg) ? 'Filled shapes' : artworkGroups[0]));
  const search = query.trim().toLowerCase();
  const matches = artworkShapes.filter(s => search
    ? [s.label, t(s.label), s.group, t(s.group)].some(term => term.toLowerCase().includes(search))
    : s.group === group);
  const shapes = !artwork || (!search && group === 'Filled shapes') ? GALLERY_SHAPES : matches;
  const selected = (shape: GalleryShape) => artwork ? selectedSvg === shape.svg : selectedName === shape.label;
  return (
    <div className="space-y-2" role="group" aria-label={t('Ready-made shapes')}>
      <span className={editorFieldLabelClassName}>{label ?? t('Or start from a shape')}</span>
      {artwork && <>
        <input type="search" aria-label={t('Search shapes')} placeholder={t('Search shapes')}
          value={query} onChange={event => setQuery(event.target.value)}
          className="w-full rounded-lg border border-border bg-surface px-2 py-2 text-sm text-ink" />
        <div role="group" aria-label={t('Shape category')} className="flex flex-wrap gap-1">
          {[...artworkGroups, 'Filled shapes'].map(item => (
            <button type="button" key={item} aria-pressed={!search && group === item}
              onClick={() => { setGroup(item); setQuery(''); }}
              className={`rounded-full border px-2 py-1 text-xs ${!search && group === item
                ? 'border-violet-400 bg-accent-500 text-white' : 'border-border text-ink-secondary'}`}>
              {!search && group === item && <span aria-hidden="true">✓ </span>}{t(item)}
            </button>
          ))}
        </div>
        {!shapes.length && <p role="status" className="text-sm text-ink-muted">{t('No matching shapes')}</p>}
      </>}
      <ul className="grid grid-cols-3 gap-1.5">
        {shapes.map((shape) => (
          <li key={shape.id}>
            <button
              type="button"
              onClick={() => onPick(shape)}
              aria-pressed={selected(shape)}
              aria-label={artwork ? t(shape.label) : shape.label}
              className={`flex w-full flex-col items-center gap-1 rounded-lg border px-1.5 py-2 text-xs transition focus:outline-none focus:ring-2 focus:ring-accent-400 ${
                selected(shape)
                  ? 'border-violet-500 bg-violet-500/10 text-[var(--studio-ink)]'
                  : 'border-[var(--studio-border)] bg-[var(--studio-well)] text-[var(--studio-ink-secondary)] hover:border-violet-400/50'
              }`}
            >
              {/* Our own constant SVG, never user input. */}
              <span aria-hidden="true" className="block h-9 w-9 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: shape.svg }} />
              <span className="max-w-full [overflow-wrap:anywhere]">{artwork ? t(shape.label) : shape.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
