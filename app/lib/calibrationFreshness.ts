/**
 * How old a calibration is, and whether it is time to cut a new test (plan 2.1). A blade wears, a new roll of flock can differ, so an approval does not last for ever.
 * Advice only: the export is never blocked by an old approval, the owner decides. Pure.
 */

export const AGING_AFTER_DAYS = 120;
export const STALE_AFTER_DAYS = 180;
const DAY_MS = 86_400_000;

export type CalibrationFreshnessState = 'none' | 'fresh' | 'aging' | 'stale' | 'recheck';

export interface CalibrationFreshness {
  state: CalibrationFreshnessState;
  /** Days since the approval; null when there is no approval. */
  ageDays: number | null;
  /** A sentence for the person, or null when there is nothing to say (fresh, or no profile). */
  message: string | null;
}

interface ProfileDates {
  approvedAt?: string;
  /** The owner said the blade or the material changed after the approval. */
  recheckRequestedAt?: string;
}

/** English text; `SENTENCE_PATTERNS` in `domTranslation.ts` has the Swedish. */
export function calibrationFreshness(profile: ProfileDates | null | undefined, now: Date, limits: { agingAfterDays?: number; staleAfterDays?: number } = {}): CalibrationFreshness {
  const agingAfter = limits.agingAfterDays ?? AGING_AFTER_DAYS;
  const staleAfter = limits.staleAfterDays ?? STALE_AFTER_DAYS;
  const approved = profile?.approvedAt ? Date.parse(profile.approvedAt) : NaN;
  if (!Number.isFinite(approved)) return { state: 'none', ageDays: null, message: null };
  const ageDays = Math.max(0, Math.floor((now.getTime() - approved) / DAY_MS));

  const recheck = profile?.recheckRequestedAt ? Date.parse(profile.recheckRequestedAt) : NaN;
  if (Number.isFinite(recheck) && recheck > approved) {
    return { state: 'recheck', ageDays, message: 'You changed the blade or the material since this calibration was approved. Cut a new test and approve again.' };
  }
  if (ageDays >= staleAfter) {
    return { state: 'stale', ageDays, message: `This calibration is ${Math.round(ageDays / 30)} months old. A worn blade changes the holes: cut a new test patch before a big job.` };
  }
  if (ageDays >= agingAfter) {
    return { state: 'aging', ageDays, message: `This calibration is ${Math.round(ageDays / 30)} months old. Plan a new test patch soon.` };
  }
  return { state: 'fresh', ageDays, message: null };
}
