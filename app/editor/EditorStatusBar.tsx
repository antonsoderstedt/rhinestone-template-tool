'use client';

import { CheckCircle2, Clock3, PenSquare, WandSparkles } from 'lucide-react';
import SyncStatusPill from '../components/SyncStatusPill';
import { RhinestoneTemplate, getTemplatePhysicalSize } from '@/src/lib/rhinestone-engine/index';
import { getEditableStatusCopy } from './editorUi';
import { useIsMobileStudio } from '../lib/useMediaQuery';

import { useT } from '../lib/i18n';
import { formatSize, useUnit } from '../lib/units';
interface EditorStatusBarProps {
  template: RhinestoneTemplate | null;
  exportReady: boolean;
  exportErrorCount: number;
  exportWarningCount: number;
  needsCalibration?: boolean;
  spacingAdjustmentNote?: string | null;
  isEditable: boolean;
  autosaveUpdatedAt: string | null;
  activeLibraryName: string | null;
  onReportProblem?: () => void;
  onShowVersions?: () => void;
}

export default function EditorStatusBar({
  template,
  exportReady,
  exportErrorCount,
  exportWarningCount,
  needsCalibration = false,
  spacingAdjustmentNote,
  isEditable,
  autosaveUpdatedAt,
  activeLibraryName,
  onReportProblem,
  onShowVersions,
}: EditorStatusBarProps) {
  const t = useT();
  const unit = useUnit();
  // On a phone this bar scrolls sideways; a scrollable region has to be reachable with the keyboard.
  const isMobile = useIsMobileStudio();
  const stoneCount = template?.stones.length ?? 0;
  const statusCopy = getEditableStatusCopy(isEditable);
  const autosaveLabel = autosaveUpdatedAt
    ? t('Autosaved {time}', { time: new Date(autosaveUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })
    : t('Autosave on');
  
  const physicalSize = template && template.stones.length > 0
    ? (() => {
        const bounds = getTemplatePhysicalSize(template);
        return formatSize(bounds.widthMm, bounds.heightMm, unit);
      })()
    : formatSize(0, 0, unit);

  const workflowStateLabel = !template
    ? 'No template'
    : exportReady
    ? 'Ready to export'
    : exportErrorCount > 0
      ? (exportErrorCount === 1 ? t('{n} error', { n: exportErrorCount }) : t('{n} errors', { n: exportErrorCount }))
      : needsCalibration
        ? 'Needs calibration'
      : template
        ? (exportWarningCount === 1 ? t('{n} warning', { n: exportWarningCount }) : t('{n} warnings', { n: exportWarningCount }))
        : 'No template';

  const workflowToneClass = !template
    ? 'border-[var(--studio-border)] bg-[var(--studio-hover-overlay-soft)] text-[var(--studio-ink-muted)]'
    : exportReady
    ? 'border-success-500/30 bg-success-50 text-success-600'
    : exportErrorCount > 0
      ? 'border-danger-500/30 bg-danger-50 text-danger-600'
      : needsCalibration
        ? 'border-warning-500/30 bg-warning-50 text-warning-700'
      : template
        ? 'border-warning-500/30 bg-warning-50 text-warning-600'
        : 'border-[var(--studio-border)] bg-[var(--studio-hover-overlay-soft)] text-[var(--studio-ink-muted)]';

  return (
    <footer tabIndex={isMobile ? 0 : undefined} aria-label={t('Design status')} className="flex shrink-0 items-center justify-between gap-3 overflow-x-auto whitespace-nowrap max-lg:px-3 border-t border-[var(--studio-border)] bg-[var(--studio-well)] px-4 py-1.5 text-xs text-[var(--studio-ink-muted)]">
      <div className="flex items-center gap-3">
        <span className="font-medium">{stoneCount === 1 ? t('{n} stone', { n: stoneCount }) : t('{n} stones', { n: stoneCount })}</span>
        <span className="font-mono">{physicalSize}</span>
        {spacingAdjustmentNote && (
          <span className="rounded-full border border-warning-500/30 bg-warning-50 px-2.5 py-1 font-medium text-warning-700">
            {spacingAdjustmentNote}
          </span>
        )}
        <span className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 lg:flex ${isEditable ? 'border-info-500/30 bg-info-500/15 text-info-700' : 'border-accent-300 bg-accent-50 text-accent-700'}`} title={t(statusCopy.actionHint)}>
          {isEditable ? <PenSquare className="h-3.5 w-3.5" /> : <WandSparkles className="h-3.5 w-3.5" />}
          <span className="font-medium">{t(statusCopy.label)}</span>
        </span>
      </div>

      <div className="flex items-center gap-2">
        {isMobile && <SyncStatusPill className="!bg-transparent" />}
        <div className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${workflowToneClass}`}>
          {exportReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : exportErrorCount > 0 ? <div className="h-2 w-2 rounded-full bg-danger-500" /> : needsCalibration ? <div className="h-2 w-2 rounded-full bg-warning-500" /> : template ? <div className="h-2 w-2 rounded-full bg-warning-500" /> : <Clock3 className="h-3.5 w-3.5" />}
          <span className="font-medium">{t(workflowStateLabel)}</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className={`max-lg:hidden inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${activeLibraryName ? 'border-success-500/30 bg-success-50 text-success-600' : 'border-[var(--studio-border)] bg-[var(--studio-hover-overlay-soft)] text-[var(--studio-ink-muted)]'}`}>
          <Clock3 className="h-3.5 w-3.5" />
          <span>{autosaveLabel}</span>
        </span>
        {activeLibraryName && (
          <span title={activeLibraryName} className="hidden xl:block">{t('Saved in My Designs')}</span>
        )}
        {onShowVersions && (
          <button type="button" onClick={onShowVersions} className="underline-offset-2 hover:text-[var(--studio-ink)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
            {t('Earlier versions')}
          </button>
        )}
        {onReportProblem && (
          <button type="button" onClick={onReportProblem} className="underline-offset-2 hover:text-[var(--studio-ink)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
            {t('Report a problem')}
          </button>
        )}
      </div>
    </footer>
  );
}
