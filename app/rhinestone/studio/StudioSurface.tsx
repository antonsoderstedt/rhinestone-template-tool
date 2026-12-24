'use client';

import { Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { useSearchParams } from 'next/navigation';
import { readActiveCalibrationProfile } from '@/app/lib/workspaceVault';
import { studio2Vault } from '@/app/lib/studio2Vault';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { needsProjectRecovery } from '@/app/lib/studioRoutes';
import { editorDocument } from './editorDocument';

// Boot reads the initial parent URL after recovery. Next can then change the
// query without remounting the editor. Keep the same iframe and in-memory edits.
function AtelierNavigation({ frame }: { frame: RefObject<HTMLIFrameElement | null> }) {
  const search = useSearchParams().toString();
  const previous = useRef(search);
  useEffect(() => {
    if (previous.current === search) return;
    previous.current = search;
    const query = new URLSearchParams(search);
    if (query.get('tool') !== 'atelier' || query.has('project') || needsProjectRecovery(search, location.hash)) return;
    frame.current?.contentWindow?.dispatchEvent(new Event('studio-atelier-route'));
  }, [frame, search]);
  return null;
}

export default function StudioSurface() {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [startup, setStartup] = useState<'loading' | 'stalled' | 'ready'>('loading');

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
    // Paint an immediate, accessible status in the host, including before the
    // editor script loads. Keep recovery available if that script never arrives.
    const timeout = window.setTimeout(() => setStartup('stalled'), 15000);
    let observer: MutationObserver | undefined;
    function onLoad() {
      const body = frame?.contentDocument?.body;
      if (!body?.querySelector('#app')) return;
      const check = () => {
        if (body.querySelector('#startup') && !body.querySelector('#startup a')) return;
        observer?.disconnect();
        window.clearTimeout(timeout);
        setStartup('ready');
      };
      observer?.disconnect();
      observer = new MutationObserver(check);
      observer.observe(body, { childList: true, subtree: true });
      check();
    }
    frame.addEventListener('load', onLoad);
    frame.srcdoc = editorDocument(
      base,
      process.env.NEXT_PUBLIC_STUDIO_PRIVATE === '1',
      process.env.NEXT_PUBLIC_SYNC_ENABLED === '1'
    );
    return () => {
      frame.removeEventListener('load', onLoad);
      observer?.disconnect();
      window.clearTimeout(timeout);
      Reflect.deleteProperty(host, 'Studio2Vault');
      Reflect.deleteProperty(host, 'studioCalibration');
    };
  }, []);

  return (
    <main className="relative flex min-h-0 flex-1 flex-col" id="main-content" tabIndex={-1}>
      {startup !== 'ready' && (
        <div lang="sv" role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-white px-6 text-center text-slate-950">
          <strong className="text-xl font-semibold tracking-tight">Rhinestone Studio 2.0</strong>
          {startup === 'loading' ? (
            <p className="text-sm text-slate-600">Öppnar din arbetsyta…</p>
          ) : (
            <>
              <p className="text-sm text-slate-600">Det tar längre tid än väntat att öppna studion.</p>
              <button type="button" className="rounded-lg bg-slate-950 px-4 py-2 text-sm text-white" onClick={() => window.location.reload()}>Försök igen</button>
              <a className="text-sm underline" href={withBasePath('/designs/')}>Öppna sparade projekt</a>
            </>
          )}
        </div>
      )}
      <Suspense fallback={null}><AtelierNavigation frame={iframe} /></Suspense>
      <iframe ref={iframe} title="Rhinestone Studio 2.0" className="min-h-0 w-full flex-1 border-0" />
    </main>
  );
}
