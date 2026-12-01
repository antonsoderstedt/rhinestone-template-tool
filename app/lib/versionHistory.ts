/**
 * Version history of a saved design: the last few versions, kept in this browser, so a change that turned out worse can be
 * undone after saving. A version is recorded just before it is replaced by a save, or before an older one is restored.
 *
 * Storage is small (everything is in localStorage), so a design that is large as text is not kept, only a few versions are
 * kept and an identical version is not kept twice. Pure apart from the read and write functions, which take a `Storage`.
 */

export const MAX_VERSIONS_PER_DESIGN = 5;
/** A version larger than this (characters of project JSON) is not kept: hand-edited designs with thousands of stones. */
export const MAX_VERSION_CHARS = 150_000;
const KEY_PREFIX = 'rhinestone-design-versions:';

export interface DesignVersion {
  /** ISO time the version was current. */
  savedAt: string;
  name: string;
  stoneCount: number;
  projectJson: string;
  /** A name the owner gave this version ("before spacing change"). Optional. */
  label?: string;
}

export type RecordResult = { kept: true; versions: DesignVersion[] } | { kept: false; reason: 'too-big' | 'same-as-latest'; versions: DesignVersion[] };

/** Newest first. */
export function addVersion(existing: readonly DesignVersion[], version: DesignVersion, max: number = MAX_VERSIONS_PER_DESIGN): RecordResult {
  const versions = [...existing];
  if (version.projectJson.length > MAX_VERSION_CHARS) return { kept: false, reason: 'too-big', versions };
  if (versions[0]?.projectJson === version.projectJson) return { kept: false, reason: 'same-as-latest', versions };
  return { kept: true, versions: [version, ...versions].slice(0, Math.max(1, max)) };
}

const storageKey = (designId: string) => `${KEY_PREFIX}${designId}`;

export function readVersions(storage: Pick<Storage, 'getItem'> | null | undefined, designId: string): DesignVersion[] {
  try {
    const raw = storage?.getItem(storageKey(designId));
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (item): item is DesignVersion =>
        typeof item === 'object' && item !== null &&
        typeof (item as DesignVersion).savedAt === 'string' &&
        typeof (item as DesignVersion).name === 'string' &&
        typeof (item as DesignVersion).stoneCount === 'number' &&
        typeof (item as DesignVersion).projectJson === 'string',
    );
  } catch {
    return [];
  }
}

export function writeVersions(storage: Pick<Storage, 'setItem' | 'removeItem'> | null | undefined, designId: string, versions: readonly DesignVersion[]): boolean {
  try {
    if (versions.length === 0) storage?.removeItem(storageKey(designId));
    else storage?.setItem(storageKey(designId), JSON.stringify(versions));
    return true;
  } catch {
    return false; // storage full: the history just stops growing; the design itself is saved separately
  }
}

/** Adds a version to a design's history in storage. Returns what happened. */
export function recordVersion(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null | undefined, designId: string, version: DesignVersion): RecordResult {
  const result = addVersion(readVersions(storage, designId), version);
  if (result.kept) writeVersions(storage, designId, result.versions);
  return result;
}

export function removeVersions(storage: Pick<Storage, 'removeItem'> | null | undefined, designId: string): void {
  try {
    storage?.removeItem(storageKey(designId));
  } catch {
    // nothing to do
  }
}

export const MAX_LABEL_CHARS = 60;

/** A copy of the list where the version saved at `savedAt` has this label (blank removes it). Other versions are untouched. */
export function labelVersion(versions: readonly DesignVersion[], savedAt: string, label: string): DesignVersion[] {
  const clean = label.trim().slice(0, MAX_LABEL_CHARS);
  return versions.map((version) => {
    if (version.savedAt !== savedAt) return version;
    const { label: _old, ...rest } = version;
    void _old;
    return clean ? { ...rest, label: clean } : rest;
  });
}

/** Stones added (+) or taken away (-) compared with the next older version; null for the oldest one. */
export function stoneChange(versions: readonly DesignVersion[], index: number): number | null {
  const older = versions[index + 1];
  const here = versions[index];
  if (!here || !older) return null;
  return here.stoneCount - older.stoneCount;
}

export interface VersionThumbnail {
  /** `minX minY width height` for an SVG viewBox, in mm. */
  viewBox: string;
  dots: Array<{ x: number; y: number; r: number }>;
  /** Stones in the design (the dots are a sample when there are many). */
  total: number;
}

/**
 * A small picture of a version for the list: its stones as dots. Read straight from the saved project text so nothing extra is stored;
 * a sample of at most `maxDots` stones is drawn. Null when the text holds no stones. Pure.
 */
export function versionThumbnail(projectJson: string, maxDots = 400): VersionThumbnail | null {
  try {
    const project = JSON.parse(projectJson) as { editableState?: { stones?: unknown }; generatorState?: { stones?: unknown } };
    const raw = project.editableState?.stones ?? project.generatorState?.stones;
    if (!Array.isArray(raw)) return null;
    const stones = raw.filter((s): s is { x: number; y: number; holeDiameterMm?: unknown } =>
      typeof s === 'object' && s !== null && Number.isFinite((s as { x: unknown }).x) && Number.isFinite((s as { y: unknown }).y));
    if (stones.length === 0) return null;
    const step = Math.max(1, Math.ceil(stones.length / Math.max(1, maxDots)));
    const sample = stones.filter((_, i) => i % step === 0);
    const minX = Math.min(...stones.map((s) => s.x));
    const maxX = Math.max(...stones.map((s) => s.x));
    const minY = Math.min(...stones.map((s) => s.y));
    const maxY = Math.max(...stones.map((s) => s.y));
    const pad = 2;
    const hole = stones[0]!.holeDiameterMm;
    const r = Math.max(0.5, (typeof hole === 'number' && Number.isFinite(hole) && hole > 0 ? hole : 3) / 2);
    return {
      viewBox: `${minX - pad - r} ${minY - pad - r} ${maxX - minX + 2 * (pad + r)} ${maxY - minY + 2 * (pad + r)}`,
      dots: sample.map((s) => ({ x: s.x, y: s.y, r })),
      total: stones.length,
    };
  } catch {
    return null;
  }
}
