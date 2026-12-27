/**
 * Link-less backup of everything in "My Designs" (ADR 0016).
 *
 * One JSON file holds every saved rhinestone design and every saved HTV design. There is no server:
 * the file is downloaded to the user's disk and can be restored in any browser. Reading a backup only
 * parses JSON and validates it; nothing in the file is executed. Pure apart from the helpers that are
 * handed `Date` strings, so the same input always gives the same output.
 *
 * Calibration profiles are included (they take minutes to measure and are lost with the browser's data too).
 * Papercraft models are included too (an imported model's mesh is inside the design). Not included: uploaded fonts, uploaded assets and settings. Those are large or
 * machine-specific; HTV designs that use an uploaded font fall back to a default one when restored on a
 * computer that does not have it (ADR 0010).
 */

import { readLayout, type SavedLayout } from '../combine/layoutStorage';
import { portablePlan, type SavedPlan } from '../garment/measuredPlans';
import { parseRhinestoneProject, type TemplateLibraryEntry } from '@/src/lib/rhinestone-engine/index';
import { isHtvDesignEntry, isPapercraftEntry, type CalibrationProfile, type HtvDesignEntry, type PapercraftDesignEntry } from './workspaceVault';
import { isStudio2Design, resetApprovals, restoresStudio2Photo, type Studio2Design } from './studio2Project';

export const WORKSPACE_BACKUP_KIND = 'rhinestone-studio-backup';
// Readers predating Studio 2 must refuse its backups, not claim a partial restore succeeded.
export const WORKSPACE_BACKUP_VERSION = 3;
export const WORKSPACE_BACKUP_EXTENSION = '.backup.json';
/** A backup is JSON of stones and layers; anything bigger than this is not one. */
export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024;

export interface WorkspaceBackup {
  kind: typeof WORKSPACE_BACKUP_KIND;
  version: 1 | 2 | typeof WORKSPACE_BACKUP_VERSION;
  layouts?: SavedLayout[];
  garmentPlans?: SavedPlan[];
  /** ISO 8601 time the backup was made. */
  createdAt: string;
  rhinestoneDesigns: TemplateLibraryEntry[];
  htvDesigns: HtvDesignEntry[];
  /** Optional: backups made before the Papercraft studio have none. */
  papercraftDesigns?: PapercraftDesignEntry[];
  /** Latest version, including any artwork embedded in that project. */
  studio2Designs?: Studio2Design[];
  /** Optional: older backups have none. */
  calibrationProfiles?: CalibrationProfile[];
}

export interface ParsedWorkspaceBackup {
  backup: WorkspaceBackup;
  /** Entries in the file that were unreadable and left out. */
  skippedCount: number;
}

export interface BackupMergeSummary {
  addedPlans?: number;
  addedLayouts?: number;
  addedRhinestone: number;
  addedHtv: number;
  addedPapercraft: number;
  addedStudio2?: number;
  /** Designs replaced because the backup copy is newer. */
  updatedRhinestone: number;
  updatedHtv: number;
  updatedPapercraft: number;
  updatedStudio2?: number;
  /** Designs left alone because the copy already here is the same age or newer. */
  keptNewer: number;
  addedCalibration: number;
  updatedCalibration: number;
}

export interface BackupMergeResult {
  rhinestoneDesigns: TemplateLibraryEntry[];
  htvDesigns: HtvDesignEntry[];
  papercraftDesigns: PapercraftDesignEntry[];
  studio2Designs: Studio2Design[];
  calibrationProfiles: CalibrationProfile[];
  summary: BackupMergeSummary;
  /** Only the rhinestone designs that must be written (added or replaced). */
  rhinestoneToSave: TemplateLibraryEntry[];
}

export function createWorkspaceBackup(input: {
  garmentPlans?: readonly SavedPlan[];
  layouts?: readonly SavedLayout[];
  rhinestoneDesigns: readonly TemplateLibraryEntry[];
  htvDesigns: readonly HtvDesignEntry[];
  papercraftDesigns?: readonly PapercraftDesignEntry[];
  studio2Designs?: readonly Studio2Design[];
  calibrationProfiles?: readonly CalibrationProfile[];
  createdAt: string;
}): WorkspaceBackup {
  const studio2Designs = structuredClone([...(input.studio2Designs ?? [])]);
  for (const entry of studio2Designs) if (isStudio2Design(entry)) resetApprovals(entry.snapshot);
  const extended = !!(input.garmentPlans?.length || input.layouts?.length);
  return {
    kind: WORKSPACE_BACKUP_KIND,
    version: extended ? WORKSPACE_BACKUP_VERSION : studio2Designs.length ? 2 : 1,
    ...(extended ? { layouts: (input.layouts ?? []).map(item => {
      const clean = readLayout(item);
      if (!clean) throw new Error('Invalid layout');
      return clean;
    }), garmentPlans: (input.garmentPlans ?? []).map(item => {
      const clean = portablePlan(item);
      if (!clean) throw new Error('Invalid plan');
      return clean;
    }) } : {}),
    createdAt: input.createdAt,
    rhinestoneDesigns: structuredClone([...input.rhinestoneDesigns]),
    htvDesigns: structuredClone([...input.htvDesigns]),
    ...(input.papercraftDesigns && input.papercraftDesigns.length > 0 ? { papercraftDesigns: structuredClone([...input.papercraftDesigns]) } : {}),
    ...(studio2Designs.length || extended ? { studio2Designs } : {}),
    ...(input.calibrationProfiles?.length ? {
      calibrationProfiles: structuredClone(input.calibrationProfiles.map(profile => ({ ...profile, approvedAt: undefined }))),
    } : {}),
  };
}

export function serializeWorkspaceBackup(backup: WorkspaceBackup): string {
  if (backup.version === 3 || backup.garmentPlans?.length || backup.layouts?.length)
    return JSON.stringify({ ...backup, version: 3, studio2Designs: backup.studio2Designs ?? [],
      garmentPlans: backup.garmentPlans ?? [], layouts: backup.layouts ?? [] });
  return JSON.stringify(backup.studio2Designs?.length ? { ...backup, version: 2 } : backup);
}

/** `rhinestone-studio-2026-11-19.backup.json`, from the ISO time of the backup. */
export function buildBackupFilename(createdAtIso: string): string {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(createdAtIso)?.[0] ?? 'backup';
  return `rhinestone-studio-${day}${WORKSPACE_BACKUP_EXTENSION}`;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Thumbnails are `data:image/` URIs the app made itself. A restored file must not be able to point an
 * <img> at a web address (which would make the browser contact it), so anything else is dropped.
 */
export function sanitizePreviewRef(value: unknown): string | null {
  return typeof value === 'string' && /^data:image\/(svg\+xml|png|jpeg|webp)[;,]/i.test(value) ? value : null;
}

function readRhinestoneEntry(value: unknown): TemplateLibraryEntry | null {
  if (!isRecord(value)) return null;
  if (!isNonEmptyString(value.templateId) || !isNonEmptyString(value.name)) return null;
  if (typeof value.updatedAt !== 'string' || typeof value.createdAt !== 'string') return null;
  const snapshot = value.snapshot;
  if (!isRecord(snapshot) || !isRecord(snapshot.project)) return null;

  // The project inside is checked by the same parser as "Open project file", so a bad one is skipped
  // here and never reaches the editor.
  try {
    parseRhinestoneProject(JSON.stringify(snapshot.project));
  } catch {
    return null;
  }

  return {
    ...(value as unknown as TemplateLibraryEntry),
    // A backup can never create a read-only or built-in entry; those only come from code.
    builtIn: false,
    readOnly: false,
    tags: Array.isArray(value.tags) ? value.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    favorite: value.favorite === true,
    previewRef: sanitizePreviewRef(value.previewRef),
  };
}

function readHtvEntry(value: unknown): HtvDesignEntry | null {
  return isHtvDesignEntry(value) ? value : null;
}

function readPapercraftEntry(value: unknown): PapercraftDesignEntry | null {
  if (!isRecord(value) || !isPapercraftEntry(value)) return null;
  return {
    ...(value as unknown as PapercraftDesignEntry),
    tags: Array.isArray(value.tags) ? value.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    favorite: value.favorite === true,
    archived: value.archived === true,
  };
}

function readCalibrationProfile(value: unknown): CalibrationProfile | null {
  if (!isRecord(value)) return null;
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.name) || !isNonEmptyString(value.materialProfileId)) return null;
  if (typeof value.createdAt !== 'string' || typeof value.updatedAt !== 'string') return null;
  if (value.approvedAt !== undefined && typeof value.approvedAt !== 'string') return null;
  if (!Array.isArray(value.overrides)) return null;
  const overrides: CalibrationProfile['overrides'] = [];
  for (const item of value.overrides) {
    if (!isRecord(item) || !isNonEmptyString(item.stoneSize)) return null;
    if (typeof item.holeDiameterMm !== 'number' || !Number.isFinite(item.holeDiameterMm) || item.holeDiameterMm <= 0 || item.holeDiameterMm > 20) return null;
    overrides.push({ stoneSize: item.stoneSize, holeDiameterMm: item.holeDiameterMm, ...(typeof item.notes === 'string' ? { notes: item.notes } : {}) });
  }
  return {
    id: value.id,
    name: value.name,
    materialProfileId: value.materialProfileId,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    ...(typeof value.approvedAt === 'string' ? { approvedAt: value.approvedAt } : {}),
    overrides,
  };
}

/** Reads a backup file's text. Throws an Error with a message fit to show the user. */
export function parseWorkspaceBackup(json: string): ParsedWorkspaceBackup {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('This file is not a backup (it is not valid JSON).');
  }

  if (!isRecord(data) || data.kind !== WORKSPACE_BACKUP_KIND) {
    throw new Error('This file is not a Rhinestone Studio backup. Backups are made with "Back up all designs".');
  }
  if (data.version !== 1 && data.version !== 2 && data.version !== WORKSPACE_BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app and cannot be read here.');
  }
  if (!Array.isArray(data.rhinestoneDesigns) || !Array.isArray(data.htvDesigns) ||
      ((data.version === 3 || 'garmentPlans' in data) && !Array.isArray(data.garmentPlans)) ||
      ((data.version === 3 || 'layouts' in data) && !Array.isArray(data.layouts)) ||
      ((data.version >= 2 || 'studio2Designs' in data) && !Array.isArray(data.studio2Designs))) {
    throw new Error('This backup file is damaged: its design lists are missing.');
  }

  const rhinestoneDesigns = data.rhinestoneDesigns.map(readRhinestoneEntry);
  const htvDesigns = data.htvDesigns.map(readHtvEntry);
  const papercraftDesigns = Array.isArray(data.papercraftDesigns) ? data.papercraftDesigns.map(readPapercraftEntry) : [];
  const studio2Designs = Array.isArray(data.studio2Designs) ? data.studio2Designs.map(item => isStudio2Design(item) ? item : null) : [];
  const calibrationProfiles = Array.isArray(data.calibrationProfiles) ? data.calibrationProfiles.map(readCalibrationProfile) : [];
  const garmentPlans = Array.isArray(data.garmentPlans) ? data.garmentPlans.map(portablePlan) : [];
  const layouts = Array.isArray(data.layouts) ? data.layouts.map(readLayout) : [];
  const skippedCount = [...layouts, ...garmentPlans, ...rhinestoneDesigns, ...htvDesigns, ...papercraftDesigns, ...studio2Designs, ...calibrationProfiles].filter((entry) => entry === null).length;

  return {
    backup: {
      kind: WORKSPACE_BACKUP_KIND,
      version: data.version,
      ...(data.version === 3 || layouts.length ? { layouts: layouts.filter((p): p is SavedLayout => !!p) } : {}),
      ...(data.version === 3 || garmentPlans.length ? { garmentPlans: garmentPlans.filter((plan): plan is SavedPlan => !!plan) } : {}),
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : '',
      rhinestoneDesigns: rhinestoneDesigns.filter((entry): entry is TemplateLibraryEntry => entry !== null),
      htvDesigns: htvDesigns.filter((entry): entry is HtvDesignEntry => entry !== null),
      ...(papercraftDesigns.length > 0 ? { papercraftDesigns: papercraftDesigns.filter((entry): entry is PapercraftDesignEntry => entry !== null) } : {}),
      ...(data.version >= 2 || studio2Designs.length ? { studio2Designs: studio2Designs.filter((entry): entry is Studio2Design => entry !== null) } : {}),
      ...(calibrationProfiles.length > 0 ? { calibrationProfiles: calibrationProfiles.filter((entry): entry is CalibrationProfile => entry !== null) } : {}),
    },
    skippedCount,
  };
}

/**
 * Combines a backup with the designs already here. Nothing is deleted: a design that exists in both
 * places is replaced only when the backup's copy is newer; everything else in the backup is added.
 */
export function mergeWorkspaceBackup(
  existing: { rhinestoneDesigns: readonly TemplateLibraryEntry[]; htvDesigns: readonly HtvDesignEntry[]; papercraftDesigns?: readonly PapercraftDesignEntry[]; studio2Designs?: readonly Studio2Design[]; calibrationProfiles?: readonly CalibrationProfile[] },
  backup: WorkspaceBackup,
): BackupMergeResult {
  const summary: BackupMergeSummary = { addedRhinestone: 0, addedHtv: 0, addedPapercraft: 0, updatedRhinestone: 0, updatedHtv: 0, updatedPapercraft: 0, keptNewer: 0, addedCalibration: 0, updatedCalibration: 0 };

  const rhinestoneById = new Map(existing.rhinestoneDesigns.map((entry) => [entry.templateId, entry]));
  const rhinestoneToSave: TemplateLibraryEntry[] = [];
  for (const incoming of backup.rhinestoneDesigns) {
    const current = rhinestoneById.get(incoming.templateId);
    if (!current) {
      rhinestoneById.set(incoming.templateId, incoming);
      rhinestoneToSave.push(incoming);
      summary.addedRhinestone += 1;
    } else if (incoming.updatedAt > current.updatedAt) {
      rhinestoneById.set(incoming.templateId, incoming);
      rhinestoneToSave.push(incoming);
      summary.updatedRhinestone += 1;
    } else {
      summary.keptNewer += 1;
    }
  }

  const htvById = new Map(existing.htvDesigns.map((entry) => [entry.designId, entry]));
  for (const incoming of backup.htvDesigns) {
    const current = htvById.get(incoming.designId);
    if (!current) {
      htvById.set(incoming.designId, incoming);
      summary.addedHtv += 1;
    } else if (incoming.updatedAt > current.updatedAt) {
      htvById.set(incoming.designId, incoming);
      summary.updatedHtv += 1;
    } else {
      summary.keptNewer += 1;
    }
  }

  const papercraftById = new Map((existing.papercraftDesigns ?? []).map((entry) => [entry.designId, entry]));
  for (const incoming of backup.papercraftDesigns ?? []) {
    const current = papercraftById.get(incoming.designId);
    if (!current) {
      papercraftById.set(incoming.designId, incoming);
      summary.addedPapercraft += 1;
    } else if (incoming.updatedAt > current.updatedAt) {
      papercraftById.set(incoming.designId, incoming);
      summary.updatedPapercraft += 1;
    } else {
      summary.keptNewer += 1;
    }
  }

  const studio2ById = new Map((existing.studio2Designs ?? []).map(entry => [entry.designId, entry]));
  for (const incoming of backup.studio2Designs ?? []) {
    const current = studio2ById.get(incoming.designId);
    if (!current) {
      studio2ById.set(incoming.designId, incoming);
      summary.addedStudio2 = (summary.addedStudio2 ?? 0) + 1;
    } else if (Date.parse(incoming.updatedAt) > Date.parse(current.updatedAt) || restoresStudio2Photo(current, incoming)) {
      studio2ById.set(incoming.designId, incoming);
      summary.updatedStudio2 = (summary.updatedStudio2 ?? 0) + 1;
    } else summary.keptNewer++;
  }

  const profilesById = new Map((existing.calibrationProfiles ?? []).map((profile) => [profile.id, profile]));
  for (const incoming of backup.calibrationProfiles ?? []) {
    const current = profilesById.get(incoming.id);
    if (!current) {
      profilesById.set(incoming.id, incoming);
      summary.addedCalibration += 1;
    } else if (incoming.updatedAt > current.updatedAt) {
      profilesById.set(incoming.id, incoming);
      summary.updatedCalibration += 1;
    } else {
      summary.keptNewer += 1;
    }
  }

  return {
    rhinestoneDesigns: [...rhinestoneById.values()],
    htvDesigns: [...htvById.values()],
    papercraftDesigns: [...papercraftById.values()],
    studio2Designs: [...studio2ById.values()],
    calibrationProfiles: [...profilesById.values()],
    summary,
    rhinestoneToSave,
  };
}

/** One sentence describing what a restore did. */
export function describeMergeSummary(summary: BackupMergeSummary, skippedCount: number): string {
  const parts: string[] = [];
  const added = summary.addedRhinestone + summary.addedHtv + summary.addedPapercraft + (summary.addedStudio2 ?? 0);
  const updated = summary.updatedRhinestone + summary.updatedHtv + summary.updatedPapercraft + (summary.updatedStudio2 ?? 0);
  if (added > 0) parts.push(`added ${added} ${added === 1 ? 'design' : 'designs'}`);
  if (updated > 0) parts.push(`updated ${updated} to the newer copy`);
  const profiles = summary.addedCalibration + summary.updatedCalibration;
  if (profiles > 0) parts.push(`restored ${profiles} calibration ${profiles === 1 ? 'profile' : 'profiles'}`);
  if (summary.keptNewer > 0) parts.push(`kept ${summary.keptNewer} that ${summary.keptNewer === 1 ? 'is' : 'are'} already up to date here`);
  if (skippedCount > 0) parts.push(`skipped ${skippedCount} that could not be read`);
  return parts.length > 0 ? `Restored: ${parts.join(', ')}.` : 'The backup had no designs in it.';
}

/** Package readable conflict versions as a normal backup. Assign new ids once
 * at download time so restoring the file twice never replaces an original. */
export function createConflictBackup(
  versions: Record<string, string>, createdAt: string, label: string, nextId: () => string,
) {
  const backup = createWorkspaceBackup({ createdAt, rhinestoneDesigns: [], htvDesigns: [] });
  let count = 0;
  for (const [key, data] of Object.entries(versions)) {
    let value: unknown;
    try {
      value = JSON.parse(data);
    } catch {
      continue;
    }
    const kind = key.split(':', 1)[0];
    if (kind === 'template') {
      const entry = readRhinestoneEntry(value);
      if (!entry) continue;
      backup.rhinestoneDesigns.push({ ...entry, templateId: nextId(), name: label + ' · ' + entry.name });
    } else if (kind === 'htv') {
      const entry = readHtvEntry(value);
      if (!entry) continue;
      backup.htvDesigns.push({ ...entry, designId: nextId(), name: label + ' · ' + entry.name, archived: false });
    } else if (kind === 'papercraft') {
      const entry = readPapercraftEntry(value);
      if (!entry) continue;
      (backup.papercraftDesigns ??= []).push({ ...entry, designId: nextId(), name: label + ' · ' + entry.name, archived: false });
    } else if (kind === 'studio2') {
      if (!isStudio2Design(value)) continue;
      const copy = structuredClone(value);
      resetApprovals(copy.snapshot);
      copy.designId = nextId();
      copy.snapshot.doc.name = label + ' · ' + copy.snapshot.doc.name;
      backup.version = WORKSPACE_BACKUP_VERSION;
      (backup.studio2Designs ??= []).push(copy);
    } else if (kind === 'calibration') {
      const profile = readCalibrationProfile(value);
      if (!profile) continue;
      (backup.calibrationProfiles ??= []).push({ ...profile, id: nextId(), name: label + ' · ' + profile.name, approvedAt: undefined });
    } else continue;
    count++;
  }
  return { backup, count, skipped: Object.keys(versions).length - count };
}
