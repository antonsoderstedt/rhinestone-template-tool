'use client';

import { useState } from 'react';
import { type WorkspaceVault, readWorkspaceVault, writeWorkspaceVault } from './workspaceVault';

/** Never publish an optimistic success. If another tab won, show its state and let the user retry. */
export function useVaultCommit(vault: WorkspaceVault, setVault: (vault: WorkspaceVault) => void) {
  const [saveError, setSaveError] = useState(false);
  function persistVault(next: WorkspaceVault, base = vault) {
    const ok = writeWorkspaceVault(next, base);
    setSaveError(!ok);
    setVault(ok ? next : readWorkspaceVault());
    return ok;
  }
  return { persistVault, saveError, setSaveError };
}
