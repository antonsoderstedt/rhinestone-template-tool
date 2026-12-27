'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { privateStudioTarget } from '../lib/studioRoutes';

// Both entries are static exports. Only the browser sees old #share fragments.
export default function PrivateEntry() {
  useEffect(() => {
    window.location.replace(withBasePath(privateStudioTarget(location.search, location.hash)));
  }, []);

  return (
    <main id="main-content" tabIndex={-1} lang="sv" className="grid flex-1 place-content-center gap-3 text-center">
      <p role="status">Öppnar din arbetsyta…</p>
      <Link prefetch={false} className="text-violet-800 underline" href="/studio3">Öppna Rhinestone Studio 3</Link>
      <Link prefetch={false} className="text-violet-800 underline" href="/workspace">Alla verktyg och projekt</Link>
    </main>
  );
}
