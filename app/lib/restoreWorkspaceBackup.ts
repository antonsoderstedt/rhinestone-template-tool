import { storeLayout } from '../combine/layoutStorage';
import { loadPlansStrict, portablePlan, updatePlans } from '../garment/measuredPlans';
import type { TemplateLibraryEntry } from '@/src/lib/rhinestone-engine/index';
import type { WorkspaceVault } from './workspaceVault';
import { mergeWorkspaceBackup, type WorkspaceBackup } from './workspaceBackup';
import { readStudio2Project } from './studio2Project';

interface RestoreOps {
  repository: {
    get(id: string): Promise<TemplateLibraryEntry | null>;
    save(entry: TemplateLibraryEntry): Promise<TemplateLibraryEntry>;
  };
  read(): WorkspaceVault;
  write(next: WorkspaceVault, expected: WorkspaceVault): boolean;
}

/** The stores have separate commit points. Report only completed writes so a partial restore is safe to retry. */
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
    studio2Designs: backup.studio2Designs?.map(entry => ({
      ...entry, snapshot: { ...entry.snapshot, doc: readStudio2Project(entry.snapshot).doc },
    })),
    calibrationProfiles: backup.calibrationProfiles?.map(profile => ({ ...profile, approvedAt: undefined })),
  });
  const { htvDesigns, papercraftDesigns, studio2Designs, calibrationProfiles, summary } = merged;
  const changed = [
    ...htvDesigns.filter(e => !latest.htvDesigns.includes(e)).map(e => 'HTV · ' + e.name),
    ...papercraftDesigns.filter(e => !latest.papercraftDesigns.includes(e)).map(e => 'Papercraft · ' + e.name),
    ...calibrationProfiles.filter(e => !latest.calibrationProfiles.includes(e)).map(e => 'Calibration · ' + e.name),
  ];
  if (changed.length && !ops.write({ ...latest, htvDesigns, papercraftDesigns, calibrationProfiles }, latest)) {
    failed.push(...changed);
    summary.addedHtv = summary.addedPapercraft = summary.addedCalibration = 0;
    summary.updatedHtv = summary.updatedPapercraft = summary.updatedCalibration = 0;
  }
  const projects = studio2Designs.filter(e => !latest.studio2Designs?.includes(e));
  if (projects.length) {
    const current = ops.read();
    if (JSON.stringify(current.studio2Designs) !== JSON.stringify(latest.studio2Designs) ||
        !ops.write({ ...current, studio2Designs }, current) ||
        JSON.stringify(ops.read().studio2Designs) !== JSON.stringify(studio2Designs)) {
      failed.push(...projects.map(e => 'Studio 2.0 · ' + e.snapshot.doc.name));
      summary.addedStudio2 = summary.updatedStudio2 = 0;
    }
  }
  // A plan always receives a fresh ID when edited. Never replace a local copy on an ID clash.
  for (const incoming of backup.garmentPlans ?? []) {
    try {
      const plan = portablePlan(incoming);
      if (!plan) throw Error('Invalid plan');
      const current = loadPlansStrict().find(p => p.id === plan.id);
      if (current) {
        if (JSON.stringify(portablePlan(current)) !== JSON.stringify(plan)) throw Error('Plan conflict');
        skipped++;
        continue;
      }
      if (!updatePlans(plan) || !loadPlansStrict().some(p => JSON.stringify(p) === JSON.stringify(plan))) {
        throw Error('Plan readback failed');
      }
      summary.addedPlans = (summary.addedPlans ?? 0) + 1;
    } catch {
      failed.push(incoming.name);
    }
  }
  for (const layout of backup.layouts ?? []) {
    const result = storeLayout(layout);
    if (result === 'saved') summary.addedLayouts = (summary.addedLayouts ?? 0) + 1;
    else if (result === 'same') skipped++;
    else failed.push(layout.name);
  }
  summary.addedRhinestone = added;
  summary.updatedRhinestone = updated;
  summary.keptNewer += skipped;
  return { summary, failed };
}
