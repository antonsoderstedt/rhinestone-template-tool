'use client';

import { useT } from '../lib/i18n';
import { CHECK_EVENT, type CheckUpdate } from './ProductionCheck';
import SyncStatusPill from './SyncStatusPill';
import LanguageSwitch from './LanguageSwitch';
import UnitSwitch from './UnitSwitch';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Box, CheckCircle2, FolderOpen, Gem, LibraryBig, Menu, Ruler, Settings2, ShieldAlert, Shirt, Sparkles, SwatchBook, Type, X } from 'lucide-react';
import { readActiveCalibrationProfile } from '@/app/lib/workspaceVault';
import { studioStart } from '../lib/studioRoutes';

export const NAV_ITEMS = [
  { href: '/workspace', label: 'Start page', shortLabel: 'Start', icon: Sparkles },
  { href: studioStart, label: 'Rhinestone Studio', shortLabel: 'Stone', icon: Gem },
  { href: '/combine', label: 'Vinyl and stones', shortLabel: 'Combine', icon: Sparkles },
  { href: '/garment', label: 'Cover a garment', shortLabel: 'Garment', icon: Shirt },
  { href: '/htv', label: 'HTV Studio', shortLabel: 'HTV', icon: SwatchBook },
  { href: '/papercraft', label: 'Papercraft Studio', shortLabel: 'Paper', icon: Box },
  { href: '/library', label: 'My uploads', shortLabel: 'My uploads', icon: LibraryBig },
  { href: '/fonts', label: 'Fonts', shortLabel: 'Fonts', icon: Type },
  { href: '/designs', label: 'My Designs', shortLabel: 'Designs', icon: FolderOpen },
  { href: '/setup', label: 'Setup & Calibration', shortLabel: 'Setup', icon: Ruler },
  { href: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings2 },
] as const;

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The status pill sits on the always-dark navigation bar. "Warning" in a bright amber pill read as an error
 * on a perfectly normal first visit, so it says what is actually wanted and uses a quiet tone; the full
 * sentence is in the tooltip.
 */
export function getNavStatusLabel(status: string, statusText: string): string {
  if (status !== 'Warning') return status;
  return /calibration/i.test(statusText) ? 'Not calibrated' : 'Review';
}

export function getNavStatusClassName(status: string): string {
  return status === 'Ready'
    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
    : 'border-amber-400/30 bg-amber-500/10 text-amber-200';
}

export function getModeMeta(pathname: string, activeCalibrationProfile: ReturnType<typeof readActiveCalibrationProfile> | null) {
  if (pathname.startsWith('/htv')) {
    return {
      studioLabel: 'HTV Studio',
      status: 'Check material',
      statusText: 'Check the material and press settings before cutting.',
      statusClassName: 'border-amber-200 bg-amber-50 text-amber-700',
      icon: Shirt,
    };
  }

  if (pathname.startsWith('/papercraft')) {
    return {
      studioLabel: 'Papercraft Studio',
      status: 'Ready',
      statusText: 'Paper models need no calibration',
      statusClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      icon: CheckCircle2,
    };
  }

  if (pathname.startsWith('/setup')) {
    return {
      studioLabel: 'Setup & Calibration',
      status: 'Warning',
      statusText: 'Calibration gate before production',
      statusClassName: 'border-amber-200 bg-amber-50 text-amber-700',
      icon: AlertTriangle,
    };
  }

  if (pathname.startsWith('/rhinestone')) {
    if (!activeCalibrationProfile) {
      return {
        studioLabel: 'Rhinestone Studio',
        status: 'Warning',
        statusText: 'Calibration required before production',
        statusClassName: 'border-amber-200 bg-amber-50 text-amber-700',
        icon: AlertTriangle,
      };
    }

    if (!activeCalibrationProfile.approvedAt || activeCalibrationProfile.recheckRequestedAt) {
      return {
        studioLabel: 'Rhinestone Studio',
        status: 'Warning',
        statusText: `Pending calibration: ${activeCalibrationProfile.name}`,
        statusClassName: 'border-amber-200 bg-amber-50 text-amber-700',
        icon: AlertTriangle,
      };
    }

    return {
      studioLabel: 'Rhinestone Studio',
      status: 'Profile active',
      statusText: 'Check the sizes used in Export.',
      statusClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      icon: CheckCircle2,
    };
  }

  if (pathname.startsWith('/library')) {
    return {
      studioLabel: 'Library',
      status: 'Ready',
      statusText: 'Asset workspace ready',
      statusClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      icon: CheckCircle2,
    };
  }

  if (pathname.startsWith('/fonts')) {
    return {
      studioLabel: 'Fonts',
      status: 'Ready',
      statusText: 'Font catalog loaded',
      statusClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      icon: CheckCircle2,
    };
  }

  if (pathname.startsWith('/designs')) {
    return {
      studioLabel: 'My Designs',
      status: 'Ready',
      statusText: 'Saved work visible',
      statusClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      icon: CheckCircle2,
    };
  }

  if (pathname.startsWith('/settings')) {
    return {
      studioLabel: 'Settings',
      status: 'Warning',
      statusText: 'Review production defaults',
      statusClassName: 'border-amber-200 bg-amber-50 text-amber-700',
      icon: ShieldAlert,
    };
  }

  return {
    studioLabel: 'Workspace Home',
    status: 'Ready',
    statusText: 'Workspace ready',
    statusClassName: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    icon: CheckCircle2,
  };
}

export default function GlobalTopNav() {
  const t = useT();
  const pathname = usePathname();
  const [check, setCheck] = useState<CheckUpdate | null>(null);
  const productionPage = /^\/(garment|combine|papercraft|htv)(\/|$)/.test(pathname);
  useEffect(() => {
    const receive = (e: Event) => setCheck((e as CustomEvent<CheckUpdate | null>).detail);
    window.addEventListener(CHECK_EVENT, receive);
    window.dispatchEvent(new Event(CHECK_EVENT + '-request'));
    return () => window.removeEventListener(CHECK_EVENT, receive);
  }, [pathname]);
  const [activeCalibrationProfile, setActiveCalibrationProfile] = useState<ReturnType<typeof readActiveCalibrationProfile> | null>(null);
  // The menu is open only for the page it was opened on, so navigating closes it without an effect.
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null);
  const menuOpen = menuOpenFor === pathname;
  const studioRoute = pathname.startsWith('/rhinestone') || pathname.startsWith('/htv') || pathname.startsWith('/papercraft');

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpenFor(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const syncProfile = () => setActiveCalibrationProfile(readActiveCalibrationProfile());
    syncProfile();
    window.addEventListener('storage', syncProfile);
    window.addEventListener('focus', syncProfile);
    return () => {
      window.removeEventListener('storage', syncProfile);
      window.removeEventListener('focus', syncProfile);
    };
  }, [pathname]);

  const modeMeta = useMemo(
    () => getModeMeta(pathname, activeCalibrationProfile),
    [activeCalibrationProfile, pathname],
  );
  const StatusIcon = modeMeta.icon;

  return (
    <header data-focus-surface="dark" className={`sticky top-0 z-50 border-b border-zinc-200/80 bg-[#1b1a1d]/95 text-zinc-200 backdrop-blur-xl `}>
      <div className="mx-auto flex w-full max-w-[2000px] items-center justify-between gap-3 px-3 py-1.5 md:px-5">
        <Link href="/workspace" title={t('Start page')} className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-400/40 bg-violet-500/20 text-xs font-black text-violet-100 shadow-md shadow-black/20">
            {t('RT')}
          </div>
          {pathname.startsWith('/rhinestone') && (
            <span className="hidden text-sm font-semibold text-zinc-100 lg:block">{t('Rhinestone Studio')}</span>
          )}
          {/* The name has no room next to nine menu items: only the logo there. */}
          <div className="min-w-0 max-w-[16rem] lg:hidden">
            <div className="text-xs font-medium tracking-[0.18em] text-zinc-400 uppercase">{t('Rhinestone Studio')}</div>
            <div className="truncate text-sm font-medium text-zinc-200">{t('Rhinestone and HTV templates')}</div>
          </div>
        </Link>

        {/^\/rhinestone\/recover\/?$/.test(pathname) && (
          <Link href={studioStart} className="shrink-0 rounded-md bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-950 hover:bg-white focus-visible:outline-2">
            {studioStart === '/studio3' ? 'Studio 3' : 'Studio 2.0'}
          </Link>
        )}
        <nav aria-label={t('Main')} className={`hidden items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1 shadow-sm ${studioRoute ? '' : 'min-[1860px]:flex'}`}>
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                title={t(item.label)}
                aria-label={t(item.label)}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium transition  ${
                  active
                    ? 'bg-violet-500/35 text-white shadow-sm'
                    : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {/* Nine places do not fit in one row, not even on a wide screen (the bar is at most 1600 px): short names, the full name is the tooltip. */}
                <span>{t(item.shortLabel)}</span>
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setMenuOpenFor(menuOpen ? null : pathname)}
          aria-expanded={menuOpen}
          aria-controls="global-nav-menu"
          className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm font-medium text-zinc-200 transition hover:bg-white/10 ${studioRoute ? 'lg:mr-auto' : 'min-[1860px]:hidden'}`}
        >
          {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          {t('Menu')}
        </button>

        <div className="hidden items-center gap-2 whitespace-nowrap lg:flex">
          <SyncStatusPill />

          {productionPage ? (check && check.path.replace(/\/$/, '').endsWith(pathname.replace(/\/$/, '')) &&
            <span title={check.detail} data-no-translate="" className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${getNavStatusClassName(check.state === 'ready' ? 'Ready' : 'Warning')}`}>{check.label}</span>
          ) : modeMeta.status !== 'Ready' && <span className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${getNavStatusClassName(modeMeta.status)}`} title={t(modeMeta.statusText)}>
            <StatusIcon className="h-3.5 w-3.5" />
            {t(getNavStatusLabel(modeMeta.status, modeMeta.statusText))}
          </span>}

          <UnitSwitch />
          <LanguageSwitch />
          {/* Pointless on the studio page itself. */}
          {!pathname.startsWith('/rhinestone') && (
            <Link
              href="/workspace"
              className="rounded-md bg-violet-600 px-3.5 py-1.5 text-sm font-semibold text-white shadow-lg shadow-black/20 transition hover:bg-violet-500"
            >
              {t('Start page')}
            </Link>
          )}
        </div>
      </div>

      {menuOpen && (
        <nav id="global-nav-menu" aria-label={t('Main')} className="absolute inset-x-0 max-h-[80dvh] overflow-y-auto border-t border-white/10 bg-[#121215] px-3 py-2">
          <div className="flex items-center justify-between py-2 lg:hidden"><UnitSwitch /><LanguageSwitch /></div>
          <ul className="mx-auto grid max-w-[2000px] gap-1 sm:grid-cols-2">
            {NAV_ITEMS.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-12 items-center gap-3 rounded-md px-3 text-base font-medium transition ${
                      active ? 'bg-violet-500/35 text-white' : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    {t(item.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
