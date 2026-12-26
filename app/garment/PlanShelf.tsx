'use client';

import { toolLink } from '../components/StudioToolSearch';

import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, RotateCcw, Trash2 } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { PLAN_STORAGE_KEY, readPlans, updatePlans, type PlanSettings, type SavedPlan } from './measuredPlans';

export default function PlanShelf({ settings, title, enabled, load }: {
  settings: PlanSettings;
  title: string;
  enabled: boolean;
  load: (state: PlanSettings) => void;
}) {
  const sv = useLanguage() === 'sv';
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<'loaded' | 'saved' | 'error' | 'missing' | 'deleted' | ''>('');
  const checked = useRef(false);

  function open(plan: SavedPlan) {
    const { id, name, updatedAt, ...options } = plan;
    setName(name);
    setSelected(id);
    setResult('loaded');
    if (!Number.isNaN(Date.parse(updatedAt))) load(options);
  }
  useEffect(() => {
    const refresh = () => setPlans(readPlans());
    const changed = (event: StorageEvent) => { if (!event.key || event.key === PLAN_STORAGE_KEY) refresh(); };
    window.addEventListener('storage', changed);
    window.addEventListener('focus', refresh);
    if (!checked.current) {
      checked.current = true;
      queueMicrotask(() => {
        const all = readPlans();
        setPlans(all);
        const wanted = new URLSearchParams(window.location.search).get('plan');
        if (wanted) {
          const match = all.find((plan) => plan.id === wanted);
          if (match) open(match);
          else setResult('missing');
        }
      });
    }
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('focus', refresh);
    };
    // Only the initial URL may restore a plan. Focus or storage changes must never reset edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function save() {
    const plan = { ...settings, name: name.trim() || title, id: crypto.randomUUID(), updatedAt: new Date().toISOString() };
    const next = updatePlans(plan);
    if (!next) return setResult('error');
    setPlans(next);
    setName('');
    setSelected(plan.id);
    setResult('saved');
  }
  const chosen = plans.find((plan) => plan.id === selected);
  function remove() {
    if (!chosen || !window.confirm(sv ? `Ta bort planen ”${chosen.name}” från den här enheten?` : `Delete “${chosen.name}” from this device?`)) return;
    const next = updatePlans(chosen.id);
    if (!next) return setResult('error');
    setPlans(next);
    setSelected('');
    setName('');
    const url = new URL(window.location.href);
    if (url.searchParams.get('plan') === chosen.id) {
      url.searchParams.delete('plan');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    setResult('deleted');
  }
  return (
    <div className="flex flex-col gap-2 text-sm sm:min-w-[325px]">
      <div className="flex flex-wrap gap-2">
        <input {...toolLink('Spara en kopia av planen', 'Save a plan copy', 'mätning säkerhetskopia projekt backup')} aria-label={sv ? 'Planens namn' : 'Plan name'} value={name} onChange={(e) => { setName(e.target.value); setResult(''); }} maxLength={80}
          placeholder={title} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2" />
        <button type="button" disabled={!enabled} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-accent-600 px-3 py-2 font-semibold text-white hover:bg-accent-700 disabled:opacity-50">
          <BookmarkPlus aria-hidden size={16} />{sv ? 'Spara kopia' : 'Save copy'}
        </button>
      </div>
      {plans.length > 0 && <div className="flex gap-2">
        <select {...toolLink('Öppna en sparad plan', 'Open a saved plan', 'återställ tidigare projekt restore')} aria-label={sv ? 'Öppna sparad plan' : 'Open saved plan'} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2"
          value={chosen?.id ?? ''} onChange={(e) => {
            const item = plans.find((p) => p.id === e.target.value);
            if (item) open(item);
            else { setName(''); setSelected(''); setResult(''); }
          }}>
          <option value="">{sv ? 'Öppna sparad plan' : 'Open saved plan'} ({plans.length})</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {new Date(p.updatedAt).toLocaleString(sv ? 'sv-SE' : 'en-GB')}</option>)}
        </select>
        <button type="button" disabled={!chosen} aria-label={sv ? 'Öppna planen igen' : 'Reopen selected plan'}
          className="rounded-xl border border-border p-2 disabled:opacity-50" onClick={() => chosen && open(chosen)}><RotateCcw size={16} /></button>
        <button type="button" disabled={!chosen} aria-label={sv ? 'Ta bort vald plan' : 'Delete selected plan'} className="rounded-xl border border-border p-2 disabled:opacity-50" onClick={remove}><Trash2 size={16} /></button>
      </div>}
      <p className="text-xs text-ink-secondary" role="status">{result === 'error' ? (sv ? 'Kunde inte spara ändringen i webbläsaren.' : 'The change could not be saved in this browser.')
        : result === 'missing' ? (sv ? 'Planen finns inte på den här enheten.' : 'This plan is missing on this device.')
        : result === 'saved' ? (sv ? 'En ny kopia sparades i webbläsaren.' : 'A new copy was saved in this browser.')
        : result === 'loaded' ? (sv ? 'Planen öppnades med aktuell kalibrering.' : 'Plan opened with current calibration.')
        : result === 'deleted' ? (sv ? 'Den sparade kopian är borttagen.' : 'Saved copy deleted.')
        : (sv ? 'Sparar mått och ark i webbläsaren. Foton ingår inte.' : 'Saves settings in this browser. Photos stay separate.')}</p>
    </div>
  );
}
