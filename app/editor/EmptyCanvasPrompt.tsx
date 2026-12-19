'use client';

import { Grid3X3, Type, Upload } from 'lucide-react';
import { useT } from '../lib/i18n';

const STARTS = [
  { tool: 'text', label: 'Write text', icon: Type },
  { tool: 'svg', label: 'Upload artwork', icon: Upload },
  { tool: 'grid', label: 'Create a pattern', icon: Grid3X3 },
] as const;

/** Keep text entry in the actual tool so focus is not lost after typing one character. */
export default function EmptyCanvasPrompt({ onStart }: { onStart: (tool: 'text' | 'svg' | 'grid') => void }) {
  const t = useT();
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-10 top-28 z-10 flex items-center justify-center px-6 lg:pl-8 lg:pr-16">
      <section className="pointer-events-auto max-h-full w-full max-w-sm overflow-y-auto rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 text-center shadow-lg">
        <h2 className="mb-3 text-base font-semibold text-[var(--studio-ink)]">{t('What do you want to make?')}</h2>
        <div className="flex flex-wrap justify-center gap-2">
          {STARTS.map(({ tool, label, icon: Icon }) => (
            <button key={tool} type="button" onClick={() => onStart(tool)}
              className="flex min-h-12 flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 py-3 text-xs font-medium text-[var(--studio-ink)] hover:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400">
              <Icon className="h-5 w-5" aria-hidden="true" />
              {t(label)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
