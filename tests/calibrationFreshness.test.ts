import { describe, expect, it } from 'vitest';
import { AGING_AFTER_DAYS, STALE_AFTER_DAYS, calibrationFreshness } from '../app/lib/calibrationFreshness';
import { getCalibrationGateSummary } from '../app/lib/workspaceRecovery';
import { EMPTY_WORKSPACE_VAULT, requestCalibrationRecheck, type CalibrationProfile, type WorkspaceVault } from '../app/lib/workspaceVault';
import { translateExact } from '../app/lib/domTranslation';

const DAY = 86_400_000;
const now = new Date('2026-12-01T12:00:00.000Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY).toISOString();

const profile = (over: Partial<CalibrationProfile> = {}): CalibrationProfile => ({ id: 'p1', name: 'Mine', materialProfileId: 'magic-flock-cricut-maker', createdAt: daysAgo(400), updatedAt: daysAgo(400), approvedAt: daysAgo(10), overrides: [], ...over });

describe('how old a calibration is (plan 2.1)', () => {
  it('says nothing without an approval, and nothing while it is fresh', () => {
    expect(calibrationFreshness(null, now)).toEqual({ state: 'none', ageDays: null, message: null });
    expect(calibrationFreshness(profile({ approvedAt: undefined }), now).state).toBe('none');
    expect(calibrationFreshness(profile({ approvedAt: daysAgo(10) }), now)).toEqual({ state: 'fresh', ageDays: 10, message: null });
    expect(calibrationFreshness(profile({ approvedAt: daysAgo(AGING_AFTER_DAYS - 1) }), now).state).toBe('fresh');
  });

  it('plans a new test when it is getting old, and says a worn blade matters when it is old', () => {
    const aging = calibrationFreshness(profile({ approvedAt: daysAgo(AGING_AFTER_DAYS) }), now);
    expect(aging.state).toBe('aging');
    expect(aging.message).toBe('This calibration is 4 months old. Plan a new test patch soon.');
    const stale = calibrationFreshness(profile({ approvedAt: daysAgo(STALE_AFTER_DAYS + 30) }), now);
    expect(stale.state).toBe('stale');
    expect(stale.message).toContain('7 months old');
    expect(stale.message).toContain('worn blade');
  });

  it('the limits can be changed, and an approval in the future is age 0', () => {
    expect(calibrationFreshness(profile({ approvedAt: daysAgo(40) }), now, { agingAfterDays: 30, staleAfterDays: 60 }).state).toBe('aging');
    expect(calibrationFreshness(profile({ approvedAt: daysAgo(70) }), now, { agingAfterDays: 30, staleAfterDays: 60 }).state).toBe('stale');
    expect(calibrationFreshness(profile({ approvedAt: new Date(now.getTime() + 5 * DAY).toISOString() }), now).ageDays).toBe(0);
  });

  it('a changed blade or material puts a fresh approval in doubt, until it is approved again', () => {
    const doubted = calibrationFreshness(profile({ approvedAt: daysAgo(10), recheckRequestedAt: daysAgo(2) }), now);
    expect(doubted.state).toBe('recheck');
    expect(doubted.message).toContain('blade or the material');
    // approved again after the doubt: fine
    expect(calibrationFreshness(profile({ approvedAt: daysAgo(1), recheckRequestedAt: daysAgo(2) }), now).state).toBe('fresh');
  });

  it('the vault marks a profile for a new check, and only that one', () => {
    const vault: WorkspaceVault = { ...EMPTY_WORKSPACE_VAULT, calibrationProfiles: [profile({ id: 'a' }), profile({ id: 'b' })] };
    const next = requestCalibrationRecheck(vault, 'a', daysAgo(0));
    expect(next.calibrationProfiles.find((p) => p.id === 'a')!.recheckRequestedAt).toBe(daysAgo(0));
    expect(next.calibrationProfiles.find((p) => p.id === 'b')!.recheckRequestedAt).toBeUndefined();
    expect(vault.calibrationProfiles[0]!.recheckRequestedAt).toBeUndefined();
  });

  it('the setup page summary carries it, for the active approved profile', () => {
    const vault: WorkspaceVault = { ...EMPTY_WORKSPACE_VAULT, calibrationProfiles: [profile({ approvedAt: daysAgo(200) })] };
    const gate = getCalibrationGateSummary(vault, 'p1', now);
    expect(gate.freshness.state).toBe('stale');
    expect(getCalibrationGateSummary(EMPTY_WORKSPACE_VAULT, null, now).freshness.state).toBe('none');
  });

  it('has the Swedish for every message', () => {
    expect(translateExact('sv', 'This calibration is 7 months old. A worn blade changes the holes: cut a new test patch before a big job.')).toContain('7 månader');
    expect(translateExact('sv', 'This calibration is 4 months old. Plan a new test patch soon.')).toContain('Planera en ny testbit');
    expect(translateExact('sv', 'You changed the blade or the material since this calibration was approved. Cut a new test and approve again.')).toContain('bytt kniv');
  });
});
