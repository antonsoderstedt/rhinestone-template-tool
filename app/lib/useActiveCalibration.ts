'use client';
import { useEffect, useState } from 'react';
import { readActiveCalibrationProfile, type CalibrationProfile } from './workspaceVault';

/** React to a switch in Setup, another tab, or a completed sync. */
export function useActiveCalibration() {
  const [profile, setProfile] = useState<CalibrationProfile|null>(null);
  useEffect(() => {
    const read = () => {
      const current = readActiveCalibrationProfile();
      setProfile(previous => JSON.stringify(previous) === JSON.stringify(current) ? previous : current);
    };
    queueMicrotask(read);
    window.addEventListener('storage', read);
    window.addEventListener('focus', read);
    return () => {
      window.removeEventListener('storage', read);
      window.removeEventListener('focus', read);
    };
  }, []);
  return profile;
}
