'use client';

import { useState, useSyncExternalStore } from 'react';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { DEFAULT_EDITOR_STATE, type EditorAction } from '../EditorState';
import type { EditorState } from '../EditorState';
import EditorPropertiesPanel from '../EditorPropertiesPanel';
import type { OutlineFontStatus } from '../controls/FontPicker';
import { useIsMobileStudio } from '../../lib/useMediaQuery';
import { type ArtworkInfo } from '../artworkGeneration';
import { RAIL_TOOLS, getCanvasHint, railToolFor } from '../editorUi';
import type { ExportReadinessResult } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../../lib/i18n';

export type MobilePanel = 'none' | 'tools' | 'design' | 'inspect';

export function StudioToolRail({
  activeTool,
  mobileOpen,
  onSelectTool,
}: {
  activeTool: typeof DEFAULT_EDITOR_STATE.activeTool;
  /** Phones/tablets: the Tools tab is open, so the rail shows as a grid under the canvas. */
  mobileOpen: boolean;
  onSelectTool: (tool: typeof DEFAULT_EDITOR_STATE.activeTool) => void;
}) {
  const t = useT();
  return (
    <nav
      className={`order-2 shrink-0 border-[var(--studio-border)] bg-[var(--studio-well)] max-lg:max-h-[44dvh] max-lg:overflow-y-auto max-lg:border-t max-lg:p-3 ${mobileOpen ? 'max-lg:grid max-lg:grid-cols-3 max-lg:gap-2 sm:max-lg:grid-cols-5' : 'max-lg:hidden'} lg:order-none lg:flex lg:h-full lg:w-[68px] lg:flex-col lg:gap-1 lg:border-r lg:px-1.5 lg:py-2`}
      aria-label={t('Studio tools')}
    >
      {RAIL_TOOLS.map((tool) => {
        const Icon = tool.icon;
        const active = railToolFor(activeTool) === tool.id;
        return (
          <button
            key={tool.id}
            onClick={() => onSelectTool(tool.id)}
            title={tool.description}
            aria-label={tool.label}
            aria-pressed={active}
            className={`flex min-h-16 flex-col items-center justify-center rounded-md px-2 py-2 text-xs transition lg:min-h-0 ${active ? 'bg-violet-500/35 text-white shadow-sm' : 'text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]'}`}
          >
            <Icon className="h-5 w-5 lg:h-4 lg:w-4" />
            <span className="mt-1 truncate">{tool.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

// ─── Tabbed context panel ───────────────────────────────────────────────────

export function StudioContextPanel({
  state,
  dispatch,
  outlineFontStatus,
  artworkInfo,
  exportReadiness,
  stones,
  onQuickFix,
  canResize,
  overlapEnlargement,
  mobilePanel,
}: {
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
  outlineFontStatus: OutlineFontStatus;
  artworkInfo: ArtworkInfo | null;
  exportReadiness: ExportReadinessResult | null;
  stones?: ReadonlyArray<{ stoneSize: import('@/src/lib/rhinestone-engine/index').StoneSizeId; metadata?: Record<string, unknown>; center: { x: number; y: number }; holeDiameterMm: number }>;
  onQuickFix: (action: import('../quickFixItems').QuickFixAction) => void;
  canResize: boolean;
  overlapEnlargement: { scale: number; widthMm: number } | null;
  /** Phones/tablets: which bottom-bar panel is open. `'none'` on desktop, where both tabs are visible. */
  mobilePanel: 'none' | 'tools' | 'design' | 'inspect';
}) {
  const t = useT();
  // Auto-switch: Inspect when select tool is active, Design (source settings) for generators.
  const autoTab = state.activeTool === 'select' ? 'inspector' : 'source';
  const [manualTab, setManualTab] = useState<'source' | 'inspector' | null>(null);
  const [prevTool, setPrevTool] = useState(state.activeTool);
  if (prevTool !== state.activeTool) {
    setPrevTool(state.activeTool);
    setManualTab(null);
  }
  // On a phone the bottom bar picks the tab; on desktop the tab strip does.
  const isMobile = useIsMobileStudio();
  const tab = isMobile && mobilePanel === 'design' ? 'source' : isMobile && mobilePanel === 'inspect' ? 'inspector' : (manualTab ?? autoTab);
  const [collapsed, setCollapsed] = useState(false);
  if (!isMobile && collapsed) {
    return (
      <aside className="hidden shrink-0 border-l border-[var(--studio-border)] py-2 lg:block">
        <button type="button" className="p-2 text-[var(--studio-ink)]" aria-label={t('Open inspector')} title={t('Open inspector')} onClick={() => setCollapsed(false)}>
          <ChevronsLeft className="h-5 w-5" />
        </button>
      </aside>
    );
  }
  const mobileVisible = mobilePanel === 'design' || mobilePanel === 'inspect';

  return (
    <aside aria-label={t('Design and inspector')} className={`order-2 min-h-0 w-full shrink-0 flex-col overflow-hidden border-t border-[var(--studio-border)] max-lg:h-[44dvh] ${mobileVisible ? 'max-lg:flex' : 'max-lg:hidden'} lg:order-none lg:flex lg:h-full lg:max-h-none lg:w-[260px] lg:border-l lg:border-t-0`}>
      <div className="flex items-center border-b border-[var(--studio-border)] max-lg:hidden">
      <button type="button" className="p-2 text-[var(--studio-ink)]" aria-label={t('Close inspector')} title={t('Close inspector')} onClick={() => setCollapsed(true)}>
        <ChevronsRight className="h-4 w-4" />
      </button>
      <div role="tablist" aria-label={t('Panel')} className="flex flex-1 border-b max-lg:hidden border-[var(--studio-border)] bg-[var(--studio-well)]">
        {(['source', 'inspector'] as const).map((item) => (
          <button
            key={item}
            id={`studio-tab-${item}`}
            role="tab"
            aria-selected={tab === item}
            aria-controls="studio-panel"
            onClick={() => setManualTab(item === autoTab ? null : item)}
            className={`flex-1 py-2 text-xs font-semibold uppercase tracking-[0.16em] transition ${tab === item ? 'border-b-2 border-violet-400 bg-[var(--studio-surface)] text-violet-300' : 'text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]'}`}
          >
            {item === 'source' ? t('Design') : t('Inspect')}
          </button>
        ))}
      </div>
      </div>
      {/* Panel content */}
      <div id="studio-panel" role="tabpanel" aria-labelledby={`studio-tab-${tab}`} className="min-h-0 flex-1 overflow-hidden">
        <EditorPropertiesPanel
          state={state}
          dispatch={dispatch}
          mode={tab === 'source' && !isMobile ? 'layers' : tab}
          outlineFontStatus={outlineFontStatus}
          artworkInfo={artworkInfo}
          exportReadiness={tab === 'inspector' ? exportReadiness : null}
          stones={tab === 'inspector' ? stones : undefined}
          onQuickFix={onQuickFix}
          canResize={canResize}
          overlapEnlargement={overlapEnlargement}
        />
      </div>
    </aside>
  );
}

// ─── Tool settings drawer (left of the canvas, desktop) ─────────────────────

const DRAWER_COLLAPSED_KEY = 'rt-drawer-collapsed';
const drawerListeners = new Set<() => void>();
let drawerFallback = false;
const subscribeDrawer = (notify: () => void) => {
  drawerListeners.add(notify);
  return () => {
    drawerListeners.delete(notify);
  };
};
const readDrawerCollapsed = (): boolean => {
  try {
    const stored = window.localStorage.getItem(DRAWER_COLLAPSED_KEY);
    return stored === null ? drawerFallback : stored === '1';
  } catch {
    return drawerFallback;
  }
};

export function StudioToolDrawer({
  state,
  dispatch,
  outlineFontStatus,
  artworkInfo,
}: {
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
  outlineFontStatus: OutlineFontStatus;
  artworkInfo: ArtworkInfo | null;
}) {
  const t = useT();
  // Kept in this browser, so the settings drawer stays shut (or open) the way the person left it. The first render is the server's.
  const collapsed = useSyncExternalStore(subscribeDrawer, () => readDrawerCollapsed(), () => false);
  const setCollapsed = (next: boolean) => {
    try {
      window.localStorage.setItem(DRAWER_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // storage disabled: the drawer is remembered until the page is closed
      drawerFallback = next;
    }
    drawerListeners.forEach((notify) => notify());
  };
  // Select has no settings of its own, so the drawer stays closed and the canvas keeps the room.
  if (state.activeTool === 'select') return null;
  if (collapsed) {
    return (
      <aside aria-label={t('Tool settings')} className="order-1 hidden min-h-0 shrink-0 border-[var(--studio-border)] bg-[var(--studio-surface)] lg:order-none lg:flex lg:h-full lg:w-9 lg:flex-col lg:items-center lg:border-r lg:py-2">
        <button type="button" onClick={() => setCollapsed(false)} aria-label={t('Open tool settings')} title={t('Open tool settings')} className="rounded-md p-1.5 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]">
          <ChevronsRight className="h-4 w-4" />
        </button>
      </aside>
    );
  }
  return (
    <aside aria-label={t('Tool settings')} className="relative order-1 hidden min-h-0 shrink-0 overflow-hidden border-[var(--studio-border)] lg:order-none lg:flex lg:h-full lg:w-[280px] lg:border-r">
      <EditorPropertiesPanel state={state} dispatch={dispatch} mode="tool" outlineFontStatus={outlineFontStatus} artworkInfo={artworkInfo} />
      <button type="button" onClick={() => setCollapsed(true)} aria-label={t('Close tool settings')} title={t('Close tool settings')} className="absolute right-1.5 top-1.5 z-10 rounded-md p-1.5 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]">
        <ChevronsLeft className="h-4 w-4" />
      </button>
    </aside>
  );
}

// ─── Canvas action strip ────────────────────────────────────────────────────

export function CanvasActionStrip({
  activeTool,
  hasTemplate,
  isEditable,
  dispatch,
}: {
  activeTool: EditorState['activeTool'];
  hasTemplate: boolean;
  isEditable: boolean;
  dispatch: React.Dispatch<EditorAction>;
}) {
  const t = useT();
  const hint = getCanvasHint(activeTool);

  const primaryAction = !hasTemplate
    ? null
    : !isEditable && activeTool !== 'select' && activeTool !== 'manual'
      ? { label: 'Edit stones', onClick: () => dispatch({ type: 'CONVERT_TO_EDITABLE' }) }
      : null;

  // The row keeps the height it has with the button in it (39 px; 57 px where buttons are 44 px tall), so the canvas below does not jump when the button appears.
  return (
    <div className="flex min-h-[39px] shrink-0 items-center justify-between gap-3 border-b border-[var(--studio-border)] bg-[var(--studio-well)] px-3 py-1.5 max-lg:min-h-[57px] [@media(pointer:coarse)]:min-h-[57px]">
      <p className="min-w-0 truncate text-xs text-[var(--studio-ink-muted)]">{t(hint)}</p>
      {primaryAction && (
        <button
          onClick={primaryAction.onClick}
          className="shrink-0 rounded-md border border-violet-400/30 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-violet-300 transition hover:bg-violet-500/25"
        >
          {t(primaryAction.label)}
        </button>
      )}
    </div>
  );
}
