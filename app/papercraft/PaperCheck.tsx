'use client';

import { ProductionCheck } from '../components/ProductionCheck';
import { useLanguage, useT } from '../lib/i18n';
import { formatLength, formatSize, useUnit } from '../lib/units';
import type { PapercraftResult } from '@/src/lib/papercraft-engine';
import type { PapercraftAction, PapercraftState } from './papercraftState';
import { largestFittingSize, type PaperIssue } from './papercraftPreflight';
import { describeMeshWarning, describePatternWarning, describeSizeWarnings } from './papercraftWarnings';
import { paperPresetLabel } from './papercraftCover';

export default function PaperCheck({ state, run, issue, dispatch, notify, busy }: {
  state: PapercraftState;
  run: PapercraftResult | null;
  issue: PaperIssue | null;
  dispatch: React.Dispatch<PapercraftAction>;
  notify: (message: string) => void;
  busy: boolean;
}) {
  const unit = useUnit();
  const t = useT();
  const sv = useLanguage() === 'sv';
  if (busy || !run) return <ProductionCheck state="blocked" detail={busy ? t('Working…') : t('Choose a model to see its pattern.')} />;
  const { pageWidthMm, pageHeightMm, marginMm } = run.pageSettings;
  const sheet = paperPresetLabel(t, state.paper.preset);
  const area = formatSize(pageWidthMm - 2 * marginMm, pageHeightMm - 2 * marginMm, unit);
  if (issue) {
    const number = state.pattern.numberPartsBy === 'build'
      ? run.pattern.buildOrder.find(step => step.partId === issue.partId)?.step ?? issue.partId : issue.partId;
    const where = number ? (sv ? `Del ${number} på sida ${issue.page + 1}` : `Part ${number} on page ${issue.page + 1}`) : '';
    const description = issue.kind === 'outside'
      ? sv ? `${issue.count} ${issue.count === 1 ? 'del ryms' : 'delar ryms'} inte. ${where} går utanför tryckytan.` : `${issue.count} ${issue.count === 1 ? 'part does' : 'parts do'} not fit. ${where} exceeds the print area.`
      : issue.kind === 'overlap'
        ? sv ? `${where} överlappar en annan del eller kontrollrutan.` : `${where} overlaps a part or the test square.`
        : sv ? `Kontrollera linjerna på sida ${issue.page + 1}. Välj större papper eller minska siffrorna.` : `Check the lines on page ${issue.page + 1}. Use a larger sheet or smaller numbers.`;
    const fit = () => {
      const mm = largestFittingSize(state);
      if (mm === null) return notify(sv ? 'Välj ett större ark eller minska marginalen.' : 'Choose a larger sheet or reduce the margin.');
      dispatch({ type: 'SET_SIZE', size: { mm } });
      notify(sv ? `Ny storlek ${formatLength(mm, unit)}` : `New size ${formatLength(mm, unit)}`);
    };
    return <ProductionCheck state="blocked" detail={`${description} ${sheet} · ${area} · ${sv ? 'marginal' : 'margin'} ${formatLength(marginMm, unit)}`} action={
      <div className="flex flex-wrap gap-3 text-xs font-semibold underline underline-offset-2">
        {Object.keys(state.layout.pins).length > 0
          ? <button type="button" onClick={() => dispatch({ type: 'RESET_LAYOUT' })}>{sv ? 'Placera om automatiskt' : 'Repack automatically'}</button>
          : issue.kind === 'outside' && <button type="button" onClick={fit}>{sv ? 'Anpassa storleken till arket' : 'Fit model to sheet'}</button>}
        {['a4', 'a5', 'letter'].includes(state.paper.preset) && <button type="button" onClick={() => dispatch({ type: 'SET_PAPER', paper: { preset: 'a3' } })}>{sv ? 'Prova A3' : 'Try A3'}</button>}
      </div>
    } />;
  }
  const warning = [
    ...run.solid.warnings.map(w => describeMeshWarning(t, w)),
    ...run.pattern.warnings.map(w => describePatternWarning(t, w)),
    ...describeSizeWarnings(t, run.solid, mm => formatLength(mm, unit)),
  ].find(w => w?.tone === 'warning');
  const summary = `${sheet} · ${formatSize(pageWidthMm, pageHeightMm, unit)} · ${run.layout.pages.length} ${sv ? 'ark' : run.layout.pages.length === 1 ? 'sheet' : 'sheets'}`;
  const hint = sv ? 'Skriv ut i 100 %. Skär svart, biga rött och limma ihop lika nummer.' : 'Print at 100%. Cut black, score red and glue matching numbers.';
  return <ProductionCheck state={warning ? 'trial' : 'ready'} detail={`${summary}. ${warning?.text ?? hint}`} />;
}
