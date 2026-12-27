'use client';

import { useEffect, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, FlaskConical } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

type ProductionState = 'blocked' | 'trial' | 'ready';
export const CHECK_EVENT = 'studio-production-check';
export type CheckUpdate = { state: ProductionState; label: string; detail: string; path: string };

export function ProductionCheck({
  state,
  detail,
  action,
}: {
  state: ProductionState;
  detail: string;
  action?: ReactNode;
}) {
  const sv = useLanguage() === 'sv';
  const label = {
    blocked: sv ? 'Stopp' : 'Blocked',
    trial: sv ? 'Provfil' : 'Test file',
    ready: sv ? 'Klar för export' : 'Ready to export',
  }[state];
  const Icon = { blocked: AlertTriangle, trial: FlaskConical, ready: CheckCircle2 }[state];

  useEffect(() => {
    const update: CheckUpdate = { state, label, detail, path: location.pathname };
    const notify = () => window.dispatchEvent(new CustomEvent(CHECK_EVENT, { detail: update }));
    notify();
    window.addEventListener(CHECK_EVENT + '-request', notify);
    return () => {
      window.removeEventListener(CHECK_EVENT + '-request', notify);
      window.dispatchEvent(new CustomEvent(CHECK_EVENT, { detail: null }));
    };
  }, [state, label, detail]);

  return (
    <section
      data-production={state}
      data-no-translate=""
      aria-label={sv ? 'Produktionskontroll' : 'Production check'}
      className={`flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-3 py-2 text-sm leading-5 ${
        state === 'ready'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
          : state === 'trial'
            ? 'border-amber-200 bg-amber-50 text-amber-950'
            : 'border-rose-200 bg-rose-50 text-rose-950'
      }`}
    >
      <div className="min-w-0 flex-1 basis-60 [overflow-wrap:anywhere]" role="status" aria-atomic="true">
        <strong className="mr-2 inline-flex items-center gap-1.5 align-middle">
          <Icon size={16} aria-hidden="true" />
          {sv ? 'Produktionskontroll' : 'Production check'} · {label}
        </strong>
        <span className="align-middle">{detail}</span>
      </div>
      {action}
    </section>
  );
}
