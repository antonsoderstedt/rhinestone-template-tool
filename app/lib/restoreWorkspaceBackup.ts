import type { TemplateLibraryEntry } from '@/src/lib/rhinestone-engine/index';
import type { WorkspaceVault } from './workspaceVault';
import { mergeWorkspaceBackup, type WorkspaceBackup } from './workspaceBackup';

interface RestoreOps {
  repository: {
    get(id: string): Promise<TemplateLibraryEntry | null>;
    save(entry: TemplateLibraryEntry): Promise<TemplateLibraryEntry>;
  };
  read(): WorkspaceVault;
  write(next: WorkspaceVault, expected: WorkspaceVault): boolean;
}

/** The two stores have separate commit points. Report only completed writes so a partial restore is safe to retry. */
export async function restoreWorkspaceBackup(backup: WorkspaceBackup, ops: RestoreOps) {
  const failed: string[] = [];
  let added = 0, updated = 0, skipped = 0;
  for (const entry of backup.rhinestoneDesigns) {
    try {
      const current = await ops.repository.get(entry.templateId);
      if (current && current.updatedAt >= entry.updatedAt) {
        skipped++;
        continue;
      }
      await ops.repository.save(entry);
      const saved = await ops.repository.get(entry.templateId);
      if (!saved || saved.updatedAt !== entry.updatedAt || JSON.stringify(saved.snapshot) !== JSON.stringify(entry.snapshot)) {
        throw Error('Readback failed');
      }
      if (current) updated++;
      else added++;
    } catch {
      failed.push('Rhinestone · ' + entry.name);
    }
  }

  const latest = ops.read();
  // A transferred profile needs a test cut on this machine.
  const merged = mergeWorkspaceBackup({ ...latest, rhinestoneDesigns: [] }, {
    ...backup, rhinestoneDesigns: [],
    calibrationProfiles: backup.calibrationProfiles?.map(profile => ({ ...profile, approvedAt: undefined })),
  });
  const { htvDesigns, papercraftDesigns, studio2Designs, calibrationProfiles, summary } = merged;
  const changed = [
    ...htvDesigns.filter(e => !latest.htvDesigns.includes(e)).map(e => 'HTV · ' + e.name),
    ...papercraftDesigns.filter(e => !latest.papercraftDesigns.includes(e)).map(e => 'Papercraft · ' + e.name),
    ...studio2Designs.filter(e => !latest.studio2Designs?.includes(e)).map(e => 'Studio 2.0 · ' + e.snapshot.doc.name),
    ...calibrationProfiles.filter(e => !latest.calibrationProfiles.includes(e)).map(e => 'Calibration · ' + e.name),
  ];
  if (changed.length && !ops.write({ ...latest, htvDesigns, papercraftDesigns, ...(studio2Designs.length ? { studio2Designs } : {}), calibrationProfiles }, latest)) {
    failed.push(...changed);
    summary.addedHtv = summary.addedPapercraft = summary.addedCalibration = 0;
    summary.updatedHtv = summary.updatedPapercraft = summary.updatedCalibration = 0;
    summary.addedStudio2 = summary.updatedStudio2 = 0;
  }
  summary.addedRhinestone = added;
  summary.updatedRhinestone = updated;
  summary.keptNewer += skipped;
  return { summary, failed };
}
