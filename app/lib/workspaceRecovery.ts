import { calibrationFreshness, type CalibrationFreshness } from './calibrationFreshness';
import { hasCurrentApproval, type WorkspaceVault } from './workspaceVault';

export type WorkspaceRecoverySummary = {
  totalSavedDesigns: number;
  rhinestoneSavedCount: number;
  htvSavedCount: number;
  approvedCalibrationCount: number;
  activeCalibrationProfileName: string | null;
  hasAutosave: boolean;
  workflowStatus: 'Ready' | 'Warning' | 'Blocked';
};

export type CalibrationGateSummary = {
  activeProfileName: string | null;
  activeProfileApproved: boolean;
  approvedCalibrationCount: number;
  lastApprovedAt: string | null;
  workflowState: 'Ready' | 'Warning';
  nextStep: string;
  /** How old the active approval is, and whether a new test is due. */
  freshness: CalibrationFreshness;
};

export type RecoveryActionPlan = {
  label: string;
  description: string;
  href: string;
};

export function getCalibrationGateSummary(vault: WorkspaceVault, activeProfileId: string | null = null, now: Date = new Date()): CalibrationGateSummary {
  const profiles = [...vault.calibrationProfiles].sort((left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''));
  const activeProfile = profiles.find((profile) => profile.id === activeProfileId) ?? null;
  const approvedProfiles = profiles.filter(hasCurrentApproval);
  const lastApproved = approvedProfiles[0] ?? null;

  const ready = hasCurrentApproval(activeProfile);
  const workflowState: 'Ready' | 'Warning' = ready ? 'Ready' : 'Warning';

  return {
    activeProfileName: activeProfile?.name ?? null,
    activeProfileApproved: ready,
    approvedCalibrationCount: approvedProfiles.length,
    lastApprovedAt: lastApproved?.approvedAt ?? null,
    workflowState,
    freshness: calibrationFreshness(activeProfile, now),
    nextStep: ready
      ? 'Production is gated by an approved profile. Keep this setup visible before export.'
      : 'Approve the active calibration profile before the next production cut.',
  };
}

export function getRecoveryActionPlan(vault: WorkspaceVault, hasAutosave = false): RecoveryActionPlan {
  const hasApprovedProfile = vault.calibrationProfiles.some(hasCurrentApproval);

  if (hasAutosave) {
    return {
      label: 'Resume autosave',
      description: 'Jump back into the latest local draft before the next production pass.',
      href: '/rhinestone/recover/',
    };
  }

  if (!hasApprovedProfile) {
    return {
      label: 'Review calibration',
      description: 'Approve a material profile before export or production cut work begins.',
      href: '/setup',
    };
  }

  return {
    label: 'Open saved work',
    description: 'Return to the active saved design set and continue the most recent production workflow.',
    href: '/designs',
  };
}

export function getWorkspaceRecoverySummary(vault: WorkspaceVault, hasAutosave = false, activeId: string | null = null): WorkspaceRecoverySummary {
  const approved = vault.calibrationProfiles.filter(hasCurrentApproval);
  const approvedCalibrationCount = approved.length;
  const activeCalibrationProfile = approved.find(profile => profile.id === activeId);

  let workflowStatus: 'Ready' | 'Warning' | 'Blocked' = 'Ready';
  if (!activeCalibrationProfile) workflowStatus = 'Warning';
  else if (!hasAutosave && vault.designPreferences.length === 0 && vault.htvDesigns.length === 0) workflowStatus = 'Blocked';

  return {
    totalSavedDesigns: vault.htvDesigns.length + vault.designPreferences.length,
    rhinestoneSavedCount: vault.designPreferences.length,
    htvSavedCount: vault.htvDesigns.length,
    approvedCalibrationCount,
    activeCalibrationProfileName: activeCalibrationProfile?.name ?? null,
    hasAutosave,
    workflowStatus,
  };
}

/** The home page only shows its "pick up where you left off" card when there is something to pick up. */
export function hasAnythingToRecover(summary: Pick<WorkspaceRecoverySummary, 'totalSavedDesigns' | 'hasAutosave'>): boolean {
  return summary.hasAutosave || summary.totalSavedDesigns > 0;
}
