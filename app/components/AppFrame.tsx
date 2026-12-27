'use client';

import { usePathname } from 'next/navigation';
import { isStudioSurface } from '../lib/studioRoutes';
import GlobalTopNav from './GlobalTopNav';
import SkipLink from './SkipLink';
import LanguageSync from './LanguageSync';
import DomTranslator from './DomTranslator';
import { useT } from '../lib/i18n';

function isStudioRoute(pathname: string): boolean {
  return pathname === '/' || pathname.startsWith('/rhinestone') || pathname.startsWith('/htv') || pathname.startsWith('/papercraft');
}

/** Share links and the full-screen editor provide their own interface. */
function isBareRoute(pathname: string): boolean {
  return /^\/workspace\/?$/.test(pathname) || pathname.startsWith('/share') || isStudioSurface(pathname);
}

export default function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  const studioRoute = isStudioRoute(pathname);
  const bare = isBareRoute(pathname);
  if (/^\/studio3\/?$/.test(pathname)) return <>
    <LanguageSync />
    <SkipLink label="Till arbetsytan" />
    {children}
  </>;

  return (
    <div className={studioRoute ? 'flex h-dvh min-h-dvh flex-col overflow-hidden' : 'flex min-h-full flex-col'}>
      <LanguageSync />
      <DomTranslator />
      <SkipLink label={studioRoute ? t('Skip to editor') : t('Skip to main content')} />
      {!bare && <GlobalTopNav />}
      {studioRoute ? (
        // The studios render their own <main id="main-content"> around the canvas.
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
      ) : (
        <main id="main-content" tabIndex={-1} className="flex-1">{children}</main>
      )}
    </div>
  );
}
