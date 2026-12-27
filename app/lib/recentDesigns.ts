/**
 * "Pick up where you left off": the most recently changed saved designs, from both studios, in one list.
 * Pure: give it the saved designs, get back what to show.
 */

import type { SavedPlan } from '../garment/measuredPlans';
import type { Studio2Design } from './studio2Project';
import type { Studio2Local } from './studio2Local';
import type { TemplateLibraryEntry } from '@/src/lib/rhinestone-engine/index';
import type { HtvDesignEntry, PapercraftDesignEntry } from './workspaceVault';
import { savedDesignThumbnail } from '../papercraft/papercraftThumbnail';
import { sanitizePreviewRef } from './workspaceBackup';

export const DEFAULT_RECENT_DESIGN_LIMIT = 4;

export interface RecentDesign {
  /** Unique across both studios. */
  key: string;
  studio: 'rhinestone' | 'htv' | 'papercraft' | 'garment' | 'combine';
  id: string;
  name: string;
  updatedAt: string;
  /** Where "Open" goes: the studio with this design loaded. */
  href: string;
  /** A ready-to-show picture (a data: URI), or null when there is none. */
  thumbnail: string | null;
  /** Text to show in place of a picture. */
  placeholderText: string;
  /** Short facts, e.g. "120 stones · SS10". */
  details: string;
}

export function buildRecentDesigns(
  input: {
    rhinestoneDesigns: readonly TemplateLibraryEntry[];
    studio2Designs?: readonly Studio2Design[];
    studio2Local?: readonly Studio2Local[];
    studio3Drafts?: readonly { key: string; changed: number; project: {name: string} }[];
    layouts?: readonly { id:string; name:string; updatedAt:string }[];
    plans?: readonly Pick<SavedPlan, 'id' | 'name' | 'updatedAt' | 'stoneSize'>[];
    htvDesigns: readonly HtvDesignEntry[];
    papercraftDesigns?: readonly PapercraftDesignEntry[];
    /** Keys like `rhinestone:<id>` the user archived. HTV designs carry their own `archived` flag. */
    archivedKeys?: ReadonlySet<string>;
  },
  limit: number = DEFAULT_RECENT_DESIGN_LIMIT,
): RecentDesign[] {
  const archived = input.archivedKeys ?? new Set<string>();

  const rhinestone: RecentDesign[] = input.rhinestoneDesigns
    .filter((entry) => !archived.has(`rhinestone:${entry.templateId}`))
    .map((entry) => ({
      key: `rhinestone:${entry.templateId}`,
      studio: 'rhinestone' as const,
      id: entry.templateId,
      name: entry.name,
      updatedAt: entry.updatedAt,
      href: `/rhinestone?designId=${encodeURIComponent(entry.templateId)}`,
      thumbnail: sanitizePreviewRef(entry.previewRef),
      placeholderText: entry.name,
      details: `${entry.stoneCount.toLocaleString('en-US')} ${entry.stoneCount === 1 ? 'stone' : 'stones'}${entry.stoneSizes.length > 0 ? ` · ${entry.stoneSizes.join(', ')}` : ''}`,
    }));

  const htv: RecentDesign[] = input.htvDesigns
    .filter((entry) => !entry.archived)
    .map((entry) => ({
      key: `htv:${entry.designId}`,
      studio: 'htv' as const,
      id: entry.designId,
      name: entry.name,
      updatedAt: entry.updatedAt,
      href: `/htv?designId=${encodeURIComponent(entry.designId)}`,
      thumbnail: null,
      placeholderText: entry.previewText || entry.name,
      details: `${entry.layerCount} ${entry.layerCount === 1 ? 'layer' : 'layers'}${entry.garmentLabel ? ` · ${entry.garmentLabel}` : ''}`,
    }));

  const papercraft: RecentDesign[] = (input.papercraftDesigns ?? [])
    .filter((entry) => !entry.archived)
    .map((entry) => ({
      key: `papercraft:${entry.designId}`,
      studio: 'papercraft' as const,
      id: entry.designId,
      name: entry.name,
      updatedAt: entry.updatedAt,
      href: `/papercraft?designId=${encodeURIComponent(entry.designId)}`,
      thumbnail: savedDesignThumbnail(entry),
      placeholderText: entry.name,
      details: `${entry.sourceLabel} · ${entry.sizeLabel}`,
    }));

  // A local and a vaulted version can diverge. Show the freshest title only.
  // The editor resolves conflicts explicitly at open time, preserving both versions.
  const current = new Map<string, RecentDesign>();
  function include(entry: Studio2Design, preview?: string) {
    const { designId, updatedAt, snapshot: { doc } } = entry;
    const key = 'studio2:' + designId;
    const prior = current.get(key);
    if (archived.has(key) || (prior && Date.parse(prior.updatedAt) > Date.parse(updatedAt))) return;
    current.set(key, {
      key, studio: 'rhinestone', id: designId, updatedAt, name: doc.name,
      href: '/rhinestone?project=' + encodeURIComponent(designId),
      thumbnail: preview && /^data:image\/png;base64,[a-zA-Z0-9+/]+={0,2}$/.test(preview) ? preview : null,
      details: 'Rhinestone Studio 2.0', placeholderText: doc.name,
    });
  }
  input.studio2Designs?.forEach(entry => include(entry));
  input.studio2Local?.forEach(({ entry, preview }) => include(entry, preview));

  const plans = (input.plans ?? []).map(plan => ({
    key: 'garment:' + plan.id, studio: 'garment' as const, id: plan.id, updatedAt: plan.updatedAt,
    name: plan.name, details: plan.stoneSize, placeholderText: plan.name, thumbnail: null,
    href: '/garment?plan=' + encodeURIComponent(plan.id),
  }));
  const layouts = (input.layouts ?? []).map(row => ({
    key: 'combine:' + row.id, studio: 'combine' as const, id: row.id, updatedAt: row.updatedAt,
    name: row.name, details: 'HTV + SS', placeholderText: row.name, thumbnail: null,
    href: '/combine?layout=' + encodeURIComponent(row.id),
  }));
  const drafts: RecentDesign[] = (input.studio3Drafts ?? []).flatMap(({key,changed,project}) => {
    if (!key || typeof project?.name !== 'string' || !Number.isFinite(new Date(changed).getTime())) return [];
    return [{key: 'studio3:' + key, studio: 'rhinestone', id: key, name: project.name,
      updatedAt: new Date(changed).toISOString(), href: '/studio3?project=' + encodeURIComponent(key),
      thumbnail: null, placeholderText: 'Studio 3', details: 'Studio 3'}];
  });
  return [...drafts, ...current.values(), ...rhinestone, ...htv, ...papercraft, ...plans, ...layouts]
    // Newest first; the key breaks ties so the order never depends on how the lists were stored.
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.key.localeCompare(b.key))
    .slice(0, Math.max(0, limit));
}
