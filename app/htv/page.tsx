'use client';

import dynamic from 'next/dynamic';
import { useT } from '../lib/i18n';

// The language adapter can translate server HTML before this search-parameter
// dependent subtree hydrates. Mount the interactive shell with the client's locale.
const HtvShell = dynamic(() => import('./HtvShell'), { ssr: false, loading: HtvLoading });

function HtvLoading() {
  const t = useT();
  return <div role="status" className="flex min-h-full items-center justify-center bg-surface text-sm text-ink-secondary">{t('Loading HTV Studio…')}</div>;
}

export default function HtvPage() {
  return <HtvShell />;
}
