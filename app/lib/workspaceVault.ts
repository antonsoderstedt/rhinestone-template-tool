import type { TemplateCoverageMode, TemplateFillMode } from '@/src/lib/rhinestone-engine/index';
import { isLegacyLibraryCopy } from '@/src/lib/rhinestone-engine/index';
import { writeStorageItem } from './storageQuota';
import { isStudio2Design, type Studio2Design } from './studio2Project';
import { normalizeGarmentType } from '../components/garmentPreview/garmentCatalog';
import { DEFAULT_PREVIEW_TEXT } from './fontLaunch';
import { validHtvSnapshot } from '../htv/htvDesignFile';
import type { HtvHistoryEntry, HtvState } from '../htv/HtvState';
import { findBuiltInModel } from '../papercraft/papercraftModels';
import { deserializePapercraft, serializePapercraft, type SerializedPapercraft } from '../papercraft/papercraftSnapshot';
import type { PapercraftState } from '../papercraft/papercraftState';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  sanitizeWorkspaceSettings,
  type WorkspaceSettings,
} from './workspaceSettings';

export { DEFAULT_WORKSPACE_SETTINGS, type WorkspaceSettings };

export const WORKSPACE_VAULT_STORAGE_KEY = 'rhinestone-workspace-vault';
// V1 tabs rewrite their entire key and drop collections they do not recognize.
export const STUDIO2_VAULT_STORAGE_KEY = 'rhinestone-studio2-vault';
// In a full store a second copy may not fit. Reserve a same-length format
// number that makes older tabs refuse writes until the copy can be verified.
const EMBEDDED_VAULT_VERSION = 2;
export const ACTIVE_CALIBRATION_PROFILE_STORAGE_KEY = 'rhinestone-active-calibration-profile';
const MACHINE_TOKEN_KEY = 'rhinestone-calibration-machine-token';

export interface WorkspaceAsset {
  assetId: string;
  name: string;
  fileName: string;
  kind: 'svg' | 'image';
  mimeType: string;
  sizeBytes: number;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  previewDataUrl: string;
  sourceDataUrl: string;
  svgText: string | null;
}

export interface UploadedWorkspaceFont {
  fontId: string;
  name: string;
  familyName?: string;
  variantName?: string;
  importSourceLabel?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sourceKind?: 'browser-uploaded' | 'workspace-installed';
  category: string;
  styleLabel: string;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  previewFamily: string;
  previewText: string;
  licenseSource: string;
  note: string;
  preferredTextCoverageMode: TemplateFillMode;
  supportedTextCoverageModes: TemplateCoverageMode[];
  sourceDataUrl?: string;
  assetUrl?: string;
  nodeFilePath?: string;
}

export interface FontPreference {
  fontKey: string;
  tags: string[];
  favorite: boolean;
  archived: boolean;
}

export interface DesignPreference {
  designKey: string;
  archived: boolean;
}

interface SerializedHtvHistoryEntry {
  layers: HtvHistoryEntry['layers'];
  selectedLayerIds: string[];
}

export interface SerializedHtvState {
  projectName: string;
  layers: HtvState['layers'];
  selectedLayerIds: string[];
  canvas: HtvState['canvas'];
  garment: HtvState['garment'];
  history: {
    past: SerializedHtvHistoryEntry[];
    future: SerializedHtvHistoryEntry[];
  };
}

export interface HtvDesignEntry {
  designId: string;
  name: string;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  previewText: string;
  layerCount: number;
  garmentLabel: string;
  snapshot: SerializedHtvState;
}

export interface PapercraftDesignEntry {
  designId: string;
  name: string;
  tags: string[];
  favorite: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  /** What the model is: the built-in model's name or the imported file's name. */
  sourceLabel: string;
  /** The size the model is built at, as text such as "100 mm (longest side)". */
  sizeLabel: string;
  snapshot: SerializedPapercraft;
}

export interface CalibrationProfileOverride {
  stoneSize: string;
  holeDiameterMm: number;
  notes?: string;
}

export interface CalibrationProfile {
  id: string;
  name: string;
  materialProfileId: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  /** When the owner said the blade or the material changed: the approval is then in doubt until it is approved again (plan 2.1). */
  recheckRequestedAt?: string;
  overrides: CalibrationProfileOverride[];
}

export interface WorkspaceVault {
  version: 1;
  assets: WorkspaceAsset[];
  uploadedFonts: UploadedWorkspaceFont[];
  fontPreferences: FontPreference[];
  htvDesigns: HtvDesignEntry[];
  /** Saved Papercraft models (missing in a vault written by an older version). */
  papercraftDesigns: PapercraftDesignEntry[];
  /** Latest Studio 2.0 snapshots. Older workspaces have no such collection. */
  studio2Designs?: Studio2Design[];
  designPreferences: DesignPreference[];
  settings: WorkspaceSettings;
  calibrationProfiles: CalibrationProfile[];
}

export const EMPTY_WORKSPACE_VAULT: WorkspaceVault = {
  version: 1,
  assets: [],
  uploadedFonts: [],
  fontPreferences: [],
  htvDesigns: [],
  papercraftDesigns: [],
  designPreferences: [],
  settings: { ...DEFAULT_WORKSPACE_SETTINGS },
  calibrationProfiles: [],
};

function getStorage(): Storage | null {
  const candidate = globalThis.localStorage as Partial<Storage> | undefined;
  return typeof candidate === 'object'
    && candidate !== null
    && typeof candidate.getItem === 'function'
    && typeof candidate.setItem === 'function'
    ? candidate as Storage
    : null;
}

/** A saved Papercraft model that can be opened: the right shape, and a design the studio can read. */
export function isPapercraftEntry(value: unknown): value is PapercraftDesignEntry {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Partial<PapercraftDesignEntry>;
  return typeof e.designId === 'string' && e.designId.length > 0 && typeof e.name === 'string' && typeof e.updatedAt === 'string' && typeof e.createdAt === 'string' && deserializePapercraft(e.snapshot) !== null;
}

function validMeasurement(value: CalibrationProfileOverride): boolean {
  return typeof value?.stoneSize === 'string' && value.stoneSize.length > 0 &&
    Number.isFinite(value.holeDiameterMm) && value.holeDiameterMm > 0;
}

function validMeasurements(profile: CalibrationProfile): boolean {
  return Array.isArray(profile?.overrides) && profile.overrides.every(validMeasurement);
}

function normalizeVault(raw: Partial<WorkspaceVault> | null | undefined): WorkspaceVault {
  // Imported library fonts used to be copied in here (thousands of them, about 4 MB). They now come from the font library's
  // catalog, so any copies left by an older version are dropped.
  const uploadedFonts: UploadedWorkspaceFont[] = Array.isArray(raw?.uploadedFonts)
    ? raw.uploadedFonts.filter((font) => !isLegacyLibraryCopy(font)).map((font): UploadedWorkspaceFont => ({
        ...font,
        familyName: typeof font.familyName === 'string' && font.familyName.length > 0 ? font.familyName : font.name,
        variantName: typeof font.variantName === 'string' && font.variantName.length > 0 ? font.variantName : font.styleLabel,
        importSourceLabel: typeof font.importSourceLabel === 'string' && font.importSourceLabel.length > 0 ? font.importSourceLabel : font.licenseSource,
        sourceKind: font.sourceKind === 'workspace-installed' ? 'workspace-installed' : 'browser-uploaded',
        category: typeof font.category === 'string' && font.category.length > 0 ? font.category : 'Display',
        styleLabel: typeof font.styleLabel === 'string' && font.styleLabel.length > 0 ? font.styleLabel : 'Uploaded',
        previewText: typeof font.previewText === 'string' && font.previewText.length > 0 ? font.previewText : DEFAULT_PREVIEW_TEXT,
        licenseSource: typeof font.licenseSource === 'string' && font.licenseSource.length > 0 ? font.licenseSource : 'User uploaded local workspace asset',
        note: typeof font.note === 'string' && font.note.length > 0 ? font.note : 'Review the generated outlines before production cutting.',
        preferredTextCoverageMode:
          font.preferredTextCoverageMode === 'fill' || font.preferredTextCoverageMode === 'outline-fill'
            ? font.preferredTextCoverageMode
            : 'outline',
        supportedTextCoverageModes: Array.isArray(font.supportedTextCoverageModes) && font.supportedTextCoverageModes.length > 0
          ? font.supportedTextCoverageModes.filter((mode): mode is TemplateCoverageMode =>
              mode === 'outline' || mode === 'fill' || mode === 'outline-fill' || mode === 'contour',
            )
          : ['outline', 'fill', 'outline-fill', 'contour'],
      }))
    : [];

  const calibrationProfiles: CalibrationProfile[] = Array.isArray(raw?.calibrationProfiles)
    ? raw.calibrationProfiles
        .filter((profile): profile is CalibrationProfile => !!profile && typeof profile === 'object')
        .map((profile) => ({
          id: typeof profile.id === 'string' ? profile.id : makeWorkspaceId('calibration-profile'),
          name: typeof profile.name === 'string' && profile.name.trim().length > 0 ? profile.name.trim() : 'Calibrated profile',
          materialProfileId: typeof profile.materialProfileId === 'string' ? profile.materialProfileId : 'magic-flock-cricut-maker',
          createdAt: typeof profile.createdAt === 'string' ? profile.createdAt : new Date().toISOString(),
          updatedAt: typeof profile.updatedAt === 'string' ? profile.updatedAt : new Date().toISOString(),
          approvedAt: typeof profile.approvedAt === 'string' && Number.isFinite(Date.parse(profile.approvedAt)) &&
            typeof profile.materialProfileId === 'string' && validMeasurements(profile) && profile.overrides.length
            ? profile.approvedAt : undefined,
          recheckRequestedAt: typeof profile.recheckRequestedAt === 'string' ? profile.recheckRequestedAt : undefined,
          overrides: Array.isArray(profile.overrides)
            ? profile.overrides
                .filter(validMeasurement)
                .map(override => ({
                  stoneSize: override.stoneSize,
                  holeDiameterMm: override.holeDiameterMm,
                  notes: typeof override.notes === 'string' ? override.notes : undefined,
                }))
            : [],
        }))
    : [];

  return {
    version: 1,
    assets: Array.isArray(raw?.assets) ? raw.assets : [],
    uploadedFonts,
    fontPreferences: Array.isArray(raw?.fontPreferences) ? raw.fontPreferences : [],
    htvDesigns: Array.isArray(raw?.htvDesigns) ? raw.htvDesigns : [],
    papercraftDesigns: Array.isArray(raw?.papercraftDesigns) ? raw.papercraftDesigns.filter(isPapercraftEntry) : [],
    ...(Array.isArray(raw?.studio2Designs) ? { studio2Designs: raw.studio2Designs.filter(isStudio2Design) } : {}),
    designPreferences: Array.isArray(raw?.designPreferences) ? raw.designPreferences : [],
    settings: sanitizeWorkspaceSettings(raw?.settings),
    calibrationProfiles,
  };
}

export function mergeInstalledWorkspaceFonts(
  vault: WorkspaceVault,
  installedFonts: UploadedWorkspaceFont[],
): WorkspaceVault {
  const browserFonts = vault.uploadedFonts.filter((font) => font.sourceKind !== 'workspace-installed');
  const existingInstalledById = new Map(
    vault.uploadedFonts
      .filter((font) => font.sourceKind === 'workspace-installed')
      .map((font) => [font.fontId, font]),
  );
  const normalizedInstalledFonts = installedFonts.map((font) => {
    const existing = existingInstalledById.get(font.fontId);
    return {
      ...font,
      sourceKind: 'workspace-installed' as const,
      sourceDataUrl: undefined,
      favorite: existing?.favorite ?? font.favorite,
      archived: existing?.archived ?? font.archived,
      tags: existing?.tags ?? font.tags,
      category: existing?.category ?? font.category,
      styleLabel: existing?.styleLabel ?? font.styleLabel,
      previewText: existing?.previewText ?? font.previewText,
      note: existing?.note ?? font.note,
      licenseSource: existing?.licenseSource ?? font.licenseSource,
      preferredTextCoverageMode: existing?.preferredTextCoverageMode ?? font.preferredTextCoverageMode,
      supportedTextCoverageModes: existing?.supportedTextCoverageModes ?? font.supportedTextCoverageModes,
      familyName: existing?.familyName ?? font.familyName,
      variantName: existing?.variantName ?? font.variantName,
      importSourceLabel: existing?.importSourceLabel ?? font.importSourceLabel,
      createdAt: existing?.createdAt ?? font.createdAt,
    };
  });
  return {
    ...vault,
    uploadedFonts: [...browserFonts, ...normalizedInstalledFonts],
  };
}

/** Just the settings, for studios that only need new-project defaults. */
export function readWorkspaceSettings(): WorkspaceSettings {
  return readWorkspaceVault().settings;
}

function storeStudio2(storage: Storage, designs: Studio2Design[]): boolean {
  const next = JSON.stringify({ version: 1, studio2Designs: designs });
  return writeStorageItem(storage, STUDIO2_VAULT_STORAGE_KEY, next) === 'ok' &&
    storage.getItem(STUDIO2_VAULT_STORAGE_KEY) === next;
}

/** Missing data is a first visit. A read failure must never authorize writes or a deletion. */
export function inspectWorkspaceVault(): { status: 'empty' | 'ok' | 'damaged' | 'unavailable'; vault: WorkspaceVault } {
  const empty = normalizeVault(null);
  try {
    const storage = getStorage();
    if (!storage) return { status: 'unavailable', vault: empty };
    const raw = storage.getItem(WORKSPACE_VAULT_STORAGE_KEY);
    const separate = storage.getItem(STUDIO2_VAULT_STORAGE_KEY);
    if (raw === null && separate === null) return { status: 'empty', vault: empty };
    const parsed = raw === null ? { version: 1 } : JSON.parse(raw);
    if (parsed?.version !== 1 && !(parsed?.version === EMBEDDED_VAULT_VERSION && Array.isArray(parsed.studio2Designs)))
      return { status: 'damaged', vault: empty };
    for (const key of ['assets','uploadedFonts','htvDesigns','papercraftDesigns','studio2Designs','fontPreferences','designPreferences','calibrationProfiles']) {
      if (key in parsed && !Array.isArray(parsed[key])) return { status: 'damaged', vault: empty };
    }
    const embedded = parsed.studio2Designs;
    if (separate !== null) {
      const saved = JSON.parse(separate);
      if (saved?.version !== 1 || !Array.isArray(saved.studio2Designs)) return { status: 'damaged', vault: empty };
      // If two builds wrote independently, don't discard either collection.
      if (embedded?.length && JSON.stringify(embedded) !== JSON.stringify(saved.studio2Designs))
        return { status: 'damaged', vault: normalizeVault({ ...parsed, studio2Designs: saved.studio2Designs }) };
      parsed.studio2Designs = saved.studio2Designs;
    }
    const normalized = normalizeVault(parsed);
    if (normalized.papercraftDesigns.length !== (parsed.papercraftDesigns?.length ?? 0) ||
        new Set(normalized.studio2Designs?.map(item => item.designId)).size !== (parsed.studio2Designs?.length ?? 0) ||
        normalized.calibrationProfiles.length !== (parsed.calibrationProfiles?.length ?? 0) ||
        parsed.calibrationProfiles?.some((p: CalibrationProfile) => !validMeasurements(p))) {
      return { status: 'damaged', vault: normalized };
    }
    if (embedded) {
      // Copy first, verify, then remove only the collection from an unchanged
      // legacy record. A full store still permits reading and file backup.
      const copied = separate !== null ||
        (storage.getItem(STUDIO2_VAULT_STORAGE_KEY) === null && storeStudio2(storage, embedded));
      if (storage.getItem(WORKSPACE_VAULT_STORAGE_KEY) === raw) {
        if (copied) {
          delete parsed.studio2Designs;
          parsed.version = 1;
          writeStorageItem(storage, WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify(parsed));
        } else if (parsed.version === 1) {
          parsed.version = EMBEDDED_VAULT_VERSION;
          writeStorageItem(storage, WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    }
    return { status: 'ok', vault: normalized };
  } catch {
    return { status: 'damaged', vault: empty };
  }
}

export function readWorkspaceVault(): WorkspaceVault {
  return inspectWorkspaceVault().vault;
}

/** Studio 2.0 autosaves must leave legacy records exactly as stored, including unknown fields.
 * Only replace this collection after comparing the revision the caller actually read. */
export function writeStudio2Designs(designs: Studio2Design[], expected: WorkspaceVault): boolean {
  try {
    const storage = getStorage();
    if (!storage || !designs.every(isStudio2Design) || new Set(designs.map(d => d.designId)).size !== designs.length) return false;
    const current = inspectWorkspaceVault();
    const raw = storage.getItem(STUDIO2_VAULT_STORAGE_KEY);
    if (current.status === 'damaged' || current.status === 'unavailable' ||
        JSON.stringify(current.vault.studio2Designs) !== JSON.stringify(expected.studio2Designs)) return false;
    if (JSON.parse(storage.getItem(WORKSPACE_VAULT_STORAGE_KEY) ?? '{}').studio2Designs) return false;
    return JSON.stringify(raw === null ? undefined : JSON.parse(raw).studio2Designs) === JSON.stringify(expected.studio2Designs) &&
      storage.getItem(STUDIO2_VAULT_STORAGE_KEY) === raw && storeStudio2(storage, designs);
  } catch {
    return false;
  }
}

/** Pass expected when the caller edits a snapshot that may have gone stale in another tab. */
export function writeWorkspaceVault(vault: WorkspaceVault, expected?: WorkspaceVault): boolean {
  try {
    const storage = getStorage();
    if (!storage) return false;
    const current = inspectWorkspaceVault();
    if (current.status === 'damaged' || current.status === 'unavailable') return false;
    if (expected && JSON.stringify(current.vault) !== JSON.stringify(normalizeVault(expected))) return false;
    if (!vault.calibrationProfiles.every(validMeasurements) || vault.studio2Designs?.some(d => !isStudio2Design(d))) return false;
    // A restore commits the two independent stores separately so each can be retried.
    const { studio2Designs, ...legacy } = vault;
    if (JSON.stringify(studio2Designs) !== JSON.stringify(current.vault.studio2Designs)) {
      if (!expected || !studio2Designs ||
          JSON.stringify(legacy) !== JSON.stringify({ ...expected, studio2Designs: undefined })) return false;
      return writeStudio2Designs(studio2Designs, expected);
    }
    const raw = storage.getItem(WORKSPACE_VAULT_STORAGE_KEY);
    const base = raw === null ? {} : JSON.parse(raw);
    // Let users free space by removing an unrelated legacy design. Preserve
    // the embedded collection and the version that protects it from old tabs.
    if (base.studio2Designs && (base.version !== EMBEDDED_VAULT_VERSION ||
        JSON.stringify(base.studio2Designs) !== JSON.stringify(studio2Designs))) return false;
    const data = JSON.stringify({ ...base, ...legacy, version: base.version ?? 1 });
    // Revoke project-specific tests too, even before the UI deselects the
    // current profile. A new approval must never revive an older test.
    const active = readActiveCalibrationProfileId();
    const previous = current.vault.calibrationProfiles;
    if (vault.calibrationProfiles.some(p => p.recheckRequestedAt &&
          p.recheckRequestedAt !== previous.find(old => old.id === p.id)?.recheckRequestedAt) ||
        previous.find(p => p.id === active)?.approvedAt !== vault.calibrationProfiles.find(p => p.id === active)?.approvedAt) {
      storage.removeItem(MACHINE_TOKEN_KEY);
    }
    return storage.getItem(WORKSPACE_VAULT_STORAGE_KEY) === raw &&
      writeStorageItem(storage, WORKSPACE_VAULT_STORAGE_KEY, data) === 'ok'
      && storage.getItem(WORKSPACE_VAULT_STORAGE_KEY) === data;
  } catch {
    return false;
  }
}

export function readActiveCalibrationProfileId(): string | null {
  const storage = getStorage();
  if (!storage) return null;
  const value = storage.getItem(ACTIVE_CALIBRATION_PROFILE_STORAGE_KEY);
  return value && value.trim().length > 0 ? value : null;
}

export function readActiveCalibrationProfile(): CalibrationProfile | null {
  const activeId = readActiveCalibrationProfileId();
  if (!activeId) return null;
  return readWorkspaceVault().calibrationProfiles.find((profile) => profile.id === activeId) ?? null;
}

/** A local test belongs to one uninterrupted machine setup. Never sync this key. */
export function studioMachineToken(): string {
  try {
    const storage = getStorage();
    if (!storage) return '';
    const token = storage.getItem(MACHINE_TOKEN_KEY);
    if (token) return token;
    const next = crypto.randomUUID?.() ?? makeWorkspaceId('machine');
    storage.setItem(MACHINE_TOKEN_KEY, next);
    return storage.getItem(MACHINE_TOKEN_KEY) === next ? next : '';
  } catch {
    return '';
  }
}

export function setActiveCalibrationProfile(profileId: string | null): boolean {
  try {
    const storage = getStorage();
    if (!storage) return false;
    const value = profileId?.trim() ? profileId : null;
    if (readActiveCalibrationProfileId() !== value) storage.removeItem(MACHINE_TOKEN_KEY);
    if (value) storage.setItem(ACTIVE_CALIBRATION_PROFILE_STORAGE_KEY, value);
    else storage.removeItem(ACTIVE_CALIBRATION_PROFILE_STORAGE_KEY);
    return storage.getItem(ACTIVE_CALIBRATION_PROFILE_STORAGE_KEY) === value;
  } catch {
    return false;
  }
}

export function hasCurrentApproval(profile: CalibrationProfile | null | undefined): boolean {
  return Boolean(profile?.approvedAt && !profile.recheckRequestedAt);
}

export function isApprovedCalibrationProfileActive(): boolean {
  return hasCurrentApproval(readActiveCalibrationProfile());
}

export function upsertCalibrationProfile(
  vault: WorkspaceVault,
  profile: CalibrationProfile,
): WorkspaceVault {
  const normalizedProfile: CalibrationProfile = {
    ...profile,
    overrides: profile.overrides.filter((override) => typeof override.stoneSize === 'string' && override.holeDiameterMm > 0),
  };

  const nextProfiles = [...vault.calibrationProfiles.filter((item) => item.id !== normalizedProfile.id), normalizedProfile]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));

  return {
    ...vault,
    calibrationProfiles: nextProfiles,
  };
}

/** Marks an approved profile as in doubt (the blade or the material changed); approving it again clears the mark. */
export function requestCalibrationRecheck(vault: WorkspaceVault, profileId: string, nowIso: string): WorkspaceVault {
  return {
    ...vault,
    calibrationProfiles: vault.calibrationProfiles.map((profile) => (profile.id === profileId ? { ...profile, recheckRequestedAt: nowIso, updatedAt: nowIso } : profile)),
  };
}

export function deleteCalibrationProfile(vault: WorkspaceVault, profileId: string): WorkspaceVault {
  return {
    ...vault,
    calibrationProfiles: vault.calibrationProfiles.filter((profile) => profile.id !== profileId),
  };
}

export function makeWorkspaceId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.round(Math.random() * 1_000_000)}`;
}

export function isHtvDesignEntry(value: unknown): value is HtvDesignEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<HtvDesignEntry>;
  return typeof entry.designId === 'string' && !!entry.designId.trim() &&
    typeof entry.name === 'string' && !!entry.name.trim() &&
    typeof entry.updatedAt === 'string' && Number.isFinite(Date.parse(entry.updatedAt)) &&
    typeof entry.createdAt === 'string' && Number.isFinite(Date.parse(entry.createdAt)) &&
    Array.isArray(entry.tags) && entry.tags.every(tag => typeof tag === 'string') &&
    typeof entry.favorite === 'boolean' && typeof entry.archived === 'boolean' &&
    typeof entry.previewText === 'string' && typeof entry.garmentLabel === 'string' &&
    validHtvSnapshot(entry.snapshot) && entry.layerCount === entry.snapshot?.layers.length;
}

export function serializeHtvState(state: HtvState): SerializedHtvState {
  return {
    projectName: state.projectName,
    layers: structuredClone(state.layers),
    selectedLayerIds: [...state.selectedLayerIds],
    canvas: structuredClone(state.canvas),
    garment: structuredClone(state.garment),
    history: {
      past: state.history.past.map((entry) => ({
        layers: structuredClone(entry.layers),
        selectedLayerIds: [...entry.selectedLayerIds],
      })),
      future: state.history.future.map((entry) => ({
        layers: structuredClone(entry.layers),
        selectedLayerIds: [...entry.selectedLayerIds],
      })),
    },
  };
}

export function deserializeHtvState(snapshot: SerializedHtvState): HtvState {
  const normalizedType = normalizeGarmentType(snapshot.garment.type);
  const placementZone = snapshot.garment.placementZone ?? 'full-front';
  const activePlacementZones = Array.isArray((snapshot.garment as Partial<typeof snapshot.garment> & { activePlacementZones?: string[] }).activePlacementZones)
    ? (snapshot.garment as Partial<typeof snapshot.garment> & { activePlacementZones?: string[] }).activePlacementZones!.filter((value): value is HtvState['garment']['placementZone'] => typeof value === 'string')
    : [placementZone];
  return {
    projectName: snapshot.projectName,
    layers: structuredClone(snapshot.layers),
    selectedLayerIds: new Set(snapshot.selectedLayerIds),
    canvas: structuredClone(snapshot.canvas),
    garment: {
      ...structuredClone(snapshot.garment),
      type: normalizedType,
      placementZone,
      activePlacementZones: activePlacementZones.length > 0 ? activePlacementZones : [placementZone],
    },
    history: {
      past: snapshot.history.past.map((entry) => ({
        layers: structuredClone(entry.layers),
        selectedLayerIds: new Set(entry.selectedLayerIds),
      })),
      future: snapshot.history.future.map((entry) => ({
        layers: structuredClone(entry.layers),
        selectedLayerIds: new Set(entry.selectedLayerIds),
      })),
    },
  };
}

export function buildHtvDesignEntry(state: HtvState, existing?: HtvDesignEntry | null): HtvDesignEntry {
  const now = new Date().toISOString();
  const firstTextLayer = state.layers.find((layer) => layer.type === 'text');
  const previewText = firstTextLayer?.type === 'text'
    ? firstTextLayer.text.trim() || state.projectName
    : state.layers[0]?.name ?? state.projectName;

  return {
    designId: existing?.designId ?? makeWorkspaceId('htv-design'),
    name: state.projectName.trim() || existing?.name || 'Untitled HTV Design',
    tags: existing?.tags ?? [],
    favorite: existing?.favorite ?? false,
    archived: existing?.archived ?? false,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    previewText,
    layerCount: state.layers.length,
    garmentLabel: `${state.garment.type} · ${state.garment.size} · ${state.garment.activePlacementZones.length} placement${state.garment.activePlacementZones.length === 1 ? '' : 's'}`,
    snapshot: serializeHtvState(state),
  };
}

const SIZE_BY_LABEL = { largest: 'longest side', height: 'height', width: 'width', depth: 'depth' } as const;

export function buildPapercraftDesignEntry(state: PapercraftState, existing?: PapercraftDesignEntry | null): PapercraftDesignEntry {
  const now = new Date().toISOString();
  const builtIn = state.source.kind === 'builtin' ? findBuiltInModel(state.source.id) : null;
  return {
    designId: existing?.designId ?? makeWorkspaceId('papercraft-design'),
    name: state.projectName.trim() || existing?.name || 'Untitled model',
    tags: existing?.tags ?? [],
    favorite: existing?.favorite ?? false,
    archived: existing?.archived ?? false,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    sourceLabel: builtIn ? builtIn.name : state.source.kind === 'file' ? state.source.fileName : 'Model',
    sizeLabel: `${Math.round(state.size.mm * 10) / 10} mm (${SIZE_BY_LABEL[state.size.by]})`,
    snapshot: serializePapercraft(state),
  };
}

export function findPapercraftDesignById(designId: string): PapercraftDesignEntry | null {
  return readWorkspaceVault().papercraftDesigns.find((design) => design.designId === designId) ?? null;
}

export function findAssetById(assetId: string): WorkspaceAsset | null {
  return readWorkspaceVault().assets.find((asset) => asset.assetId === assetId) ?? null;
}

export function findUploadedFontById(fontId: string): UploadedWorkspaceFont | null {
  return readWorkspaceVault().uploadedFonts.find((font) => font.fontId === fontId) ?? null;
}

export function findHtvDesignById(designId: string): HtvDesignEntry | null {
  return readWorkspaceVault().htvDesigns.find((design) => design.designId === designId) ?? null;
}

export function getFontPreference(vault: WorkspaceVault, fontKey: string): FontPreference {
  return vault.fontPreferences.find((item) => item.fontKey === fontKey) ?? {
    fontKey,
    tags: [],
    favorite: false,
    archived: false,
  };
}

export function getDesignArchived(vault: WorkspaceVault, designKey: string): boolean {
  return vault.designPreferences.find((item) => item.designKey === designKey)?.archived ?? false;
}
