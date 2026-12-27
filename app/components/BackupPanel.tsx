'use client';

import { useEffect, useRef, useState } from 'react';
import { DatabaseBackup, Download, Upload } from 'lucide-react';
import { LocalStorageTemplateLibraryRepository } from '@/src/lib/rhinestone-engine/index';
import { readWorkspaceVault, writeWorkspaceVault } from '../lib/workspaceVault';
import { restoreWorkspaceBackup } from '../lib/restoreWorkspaceBackup';
import { storesReadable } from '../lib/sync/localItems';
import { savedConflicts } from '../lib/sync/syncJournal';
import { downloadJson } from '../lib/projectUtils';
import {
  MAX_BACKUP_FILE_BYTES,
  buildBackupFilename,
  createWorkspaceBackup,
  createConflictBackup,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from '../lib/workspaceBackup';
import { LOCAL_STORAGE_LIMIT_CHARS, getStorageStatus, measureLocalStorage, requestPersistentStorage } from '../lib/storageQuota';
import { getBackupStatus, readLastBackupAt, writeLastBackupAt } from '../lib/backupReminder';
import { WorkspaceSurface } from './workspace/WorkspaceChrome';

import { loadLayoutsStrict } from '../combine/layoutStorage';
import { loadPlansStrict } from '../garment/measuredPlans';
import { useT } from '../lib/i18n';
interface BackupPanelProps {
  /** Called after a restore wrote something, so the page can reload its lists. */
  onRestored: () => void;
}

type Notice = { tone: 'success' | 'error' | 'info'; text: string } | null;

/** Link-less backup: one file with every saved design, and a way to put it back. No server involved. */
export default function BackupPanel({ onRestored }: BackupPanelProps) {
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [conflicts, setConflicts] = useState(false);
  useEffect(() => {
    const refresh = () => {
      try { setConflicts(Object.keys(savedConflicts()).length > 0); } catch { /* inaccessible storage */ }
    };
    queueMicrotask(refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('rhinestone-sync-applied', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('rhinestone-sync-applied', refresh);
    };
  }, []);
  const [busy, setBusy] = useState(false);
  // When the last backup was made and how many designs there are, read after load (they live in this browser).
  const [backupState, setBackupState] = useState<{ lastBackupAt: string | null; designCount: number; now: Date } | null>(null);

  const [storageUsed, setStorageUsed] = useState<number | null>(null);
  useEffect(() => {
    let used: number;
    try {
      used = measureLocalStorage(window.localStorage);
    } catch {
      return;
    }
    queueMicrotask(() => setStorageUsed(used));
    void requestPersistentStorage();
  }, []);

  const refreshBackupState = async () => {
    const record = await new LocalStorageTemplateLibraryRepository().list();
    const vault = readWorkspaceVault();
    const designCount = record.userTemplates.length + vault.htvDesigns.length + vault.papercraftDesigns.length + (vault.studio2Designs?.length ?? 0) + loadPlansStrict().length + loadLayoutsStrict().length;
    setBackupState({ lastBackupAt: readLastBackupAt(window.localStorage), designCount, now: new Date() });
  };
  useEffect(() => {
    let cancelled = false;
    void new LocalStorageTemplateLibraryRepository().list().then((record) => {
      if (cancelled) return;
      const vault = readWorkspaceVault();
      const designCount = record.userTemplates.length + vault.htvDesigns.length + vault.papercraftDesigns.length + (vault.studio2Designs?.length ?? 0) + loadPlansStrict().length + loadLayoutsStrict().length;
      setBackupState({ lastBackupAt: readLastBackupAt(window.localStorage), designCount, now: new Date() });
    }).catch(() => {
      if (!cancelled) setNotice({tone: 'error', text: t('Local storage is unreadable. Open your backup in a separate browser profile.')});
    });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const handleConflicts = (raw: boolean) => {
    try {
      const versions = savedConflicts();
      if (raw) return downloadJson('sync-conflicts.json', JSON.stringify(versions));
      const { backup, count, skipped } = createConflictBackup(versions, new Date().toISOString(), t('Recovered'), () => crypto.randomUUID());
      if (!count) {
        setNotice({ tone: 'info', text: t('No readable designs or profiles were found. Download the raw sync conflicts for other data.') });
        return;
      }
      downloadJson('recovered-designs.backup.json', serializeWorkspaceBackup(backup));
      setNotice({ tone: 'info', text: [
        t('Downloaded {count} copies. Use Restore from backup to add them.', { count }),
        skipped ? t('Other items remain in the sync conflict file.') : '',
      ].join(' ') });
    } catch {
      setNotice({tone: 'error', text: t('Local storage is unreadable. Open your backup in a separate browser profile.')});
    }
  };

  const handleBackup = async () => {
    setBusy(true);
    try {
      if (!storesReadable()) throw Error(t('Local storage is unreadable. Open your backup in a separate browser profile.'));
      const record = await new LocalStorageTemplateLibraryRepository().list();
      const vault = readWorkspaceVault();
      const total = record.userTemplates.length + vault.htvDesigns.length + vault.papercraftDesigns.length + (vault.studio2Designs?.length ?? 0) + loadPlansStrict().length + loadLayoutsStrict().length;
      if (total === 0 && !vault.calibrationProfiles.length) {
        setNotice({ tone: 'info', text: t('Save a design before making a backup.') });
        return;
      }
      const createdAt = new Date().toISOString();
      const backup = createWorkspaceBackup({ layouts: loadLayoutsStrict(), garmentPlans: loadPlansStrict(), rhinestoneDesigns: record.userTemplates, htvDesigns: vault.htvDesigns, papercraftDesigns: vault.papercraftDesigns, studio2Designs: vault.studio2Designs, calibrationProfiles: vault.calibrationProfiles, createdAt });
      const serialized = serializeWorkspaceBackup(backup);
      downloadJson(buildBackupFilename(createdAt), serialized);
      if (parseWorkspaceBackup(serialized).skippedCount > 0) {
        setNotice({ tone: 'error', text: t('Some designs could not be verified. Keep this file and export those designs separately.') });
        return;
      }
      writeLastBackupAt(window.localStorage, createdAt);
      await refreshBackupState();
      setNotice({
        tone: 'success',
        text: t('Backup requested for {count} designs and {profiles} calibration profiles. Check your downloads.', { count: total, profiles: vault.calibrationProfiles.length }),
      });
    } catch (error) {
      setNotice({ tone: 'error', text: `Could not make the backup: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      if (!storesReadable()) throw Error(t('Local storage is unreadable. Open your backup in a separate browser profile.'));
      if (file.size > MAX_BACKUP_FILE_BYTES) throw new Error('This file is too large to be a backup.');
      const { backup, skippedCount } = parseWorkspaceBackup(await file.text());

      const { summary, failed } = await restoreWorkspaceBackup(backup, {
        repository: new LocalStorageTemplateLibraryRepository(),
        read: readWorkspaceVault,
        write: writeWorkspaceVault,
      });
      const restored = summary.addedCalibration + summary.updatedCalibration + summary.addedHtv + summary.updatedHtv +
        summary.addedPapercraft + summary.updatedPapercraft + summary.addedRhinestone + summary.updatedRhinestone +
        (summary.addedLayouts ?? 0) + (summary.addedPlans ?? 0) + (summary.addedStudio2 ?? 0) + (summary.updatedStudio2 ?? 0);
      const report = restored || summary.keptNewer || skippedCount ? t('Restored {count}. Kept {kept} existing items. Skipped {skipped} unreadable items.', { count: restored, kept: summary.keptNewer, skipped: skippedCount }) : '';
      const issue = failed.length ? t('Could not restore {count} items. Free space and retry.', { count: failed.length }) + ' ' + failed.join(', ') : '';
      const calibration = summary.addedCalibration + summary.updatedCalibration ? t('Activate a profile in Setup after a test cut.') : '';
      setNotice({tone: failed.length || skippedCount ? 'error' : 'success', text: [report,issue,calibration].filter(Boolean).join(' ') || t('The backup was empty.')});
      await refreshBackupState();
      onRestored();
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const noticeClass = notice?.tone === 'error'
    ? 'border-danger-500/30 bg-danger-50 text-danger-600'
    : notice?.tone === 'success'
      ? 'border-success-500/30 bg-success-50 text-success-600'
      : 'border-border bg-surface text-ink-secondary';

  return (
    <WorkspaceSurface className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">
            <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
            {t('Backup')}
          </div>
          <h2 id="workspace-backup" className="mt-2 text-lg font-semibold text-ink">{t('Back up all designs to a file')}</h2>
          <p className="mt-1 text-sm leading-6 text-ink-secondary">
            {t('This file includes Rhinestone, HTV, Papercraft and calibration profiles. Restoring keeps the newest copy. Back up uploaded fonts, separate assets and settings separately.')}
          </p>
          <p className="mt-1 text-sm leading-6 text-ink-secondary">
            {t('Saved plans are included in this file without photos. They are not synced automatically.')} {t('For combined designs, transfer checked stone sheets again after restoring.')} {' '}
            {t('Studio 2 backups contain the workspace version, including garment photos. Automatic sync only transfers artwork. Download local-only versions separately.')}
          </p>
          {storageUsed !== null && (() => {
            const storage = getStorageStatus(storageUsed, LOCAL_STORAGE_LIMIT_CHARS);
            return (
              <p role="status" className={`mt-2 text-sm ${storage.level === 'ok' ? 'text-ink-secondary' : storage.level === 'warning' ? 'font-medium text-amber-600' : 'font-semibold text-danger-600'}`}>
                {storage.label}.{storage.advice ? ` ${t(storage.advice)}` : ''}
              </p>
            );
          })()}
          {backupState && (() => {
            const status = getBackupStatus(backupState);
            return (
              <p
                role="status"
                className={`mt-2 text-sm font-medium ${status.due ? 'text-amber-600' : 'text-ink-secondary'}`}
              >
                {t(status.label)}
                {status.due ? '. ' + t('Time for a new backup.') : '.'}
              </p>
            );
          })()}
        </div>
        <div className="flex flex-wrap gap-3">

          <button
            type="button"
            onClick={() => void handleBackup()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-ink-inverse disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('Back up all designs')}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink-secondary transition hover:text-ink disabled:opacity-60"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {t('Restore from backup…')}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label={t('Choose a backup file to restore')}
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
        </div>
      </div>
      {conflicts && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4 text-sm">
          <button type="button" disabled={busy} className="font-semibold underline" onClick={() => handleConflicts(false)}>
            {t('Recover design copies')}
          </button>
          <button type="button" disabled={busy} className="underline" onClick={() => handleConflicts(true)}>
            {t('Download sync conflicts')}
          </button>
          <p className="text-ink-secondary">{t('Download the copies, then use Restore from backup to add them with new names. The originals stay in place.')}</p>
        </div>
      )}
      <div role="status" aria-live="polite">
        {notice && <p className={`mt-4 rounded-xl border px-4 py-3 text-sm ${noticeClass}`}>{notice.text}</p>}
      </div>
    </WorkspaceSurface>
  );
}
