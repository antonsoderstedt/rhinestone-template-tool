'use client';

import { useEffect, useRef } from 'react';
import { readActiveCalibrationProfile } from '@/app/lib/workspaceVault';
import { studio2Vault } from '@/app/lib/studio2Vault';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { needsProjectRecovery } from '@/app/lib/studioRoutes';
import { editorDocument } from './editorDocument';

export default function StudioSurface() {
  const iframe = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = iframe.current;
    if (!frame) return;
    const { pathname, search, hash } = window.location;
    if (/\/rhinestone\/?$/.test(pathname) && needsProjectRecovery(search, hash)) {
      window.location.replace(withBasePath('/rhinestone/recover/') + search + hash);
      return;
    }
    // The host owns account state. A fresh editing document owns all pointer,
    // keyboard, stylesheet and dialog lifetimes, including on client navigation.
    const host = Object.assign(window, {
      Studio2Vault: studio2Vault,
      studioCalibration: readActiveCalibrationProfile,
    });
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    frame.srcdoc = editorDocument(
      base,
      process.env.NEXT_PUBLIC_STUDIO_PRIVATE === '1',
      process.env.NEXT_PUBLIC_SYNC_ENABLED === '1'
    );
    return () => {
      Reflect.deleteProperty(host, 'Studio2Vault');
      Reflect.deleteProperty(host, 'studioCalibration');
    };
  }, []);

  return (
    <main className="flex min-h-0 flex-1 flex-col" id="main-content" tabIndex={-1}>
      <iframe ref={iframe} title="Rhinestone Studio 2.0" className="min-h-0 w-full flex-1 border-0" />
    </main>
  );
}
