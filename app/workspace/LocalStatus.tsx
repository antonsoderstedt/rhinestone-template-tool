'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, Cpu } from 'lucide-react';
import { LANGUAGE_STORAGE_KEY, setLanguage, useT } from '../lib/i18n';
import styles from './workspace.module.css';

type Status = 'checking' | 'remote' | 'unavailable' | { text: boolean; image: boolean };

export default function LocalStatus() {
  const t = useT();
  const [status, setStatus] = useState<Status>('checking');
  const menu = useRef<HTMLDetailsElement>(null);
  const controller = useRef<AbortController | null>(null);
  const check = useCallback(async () => {
    // Never probe the user's computer from a hosted site, including on redirects.
    if (!['3031','3033'].includes(location.port) || !['localhost', '127.0.0.1'].includes(location.hostname)) return setStatus('remote');
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const timeout = window.setTimeout(() => current.abort(), 5200);
    try {
      const response = await fetch('/_atelier/status', {
        headers: { 'X-Studio-Local': '1' }, cache: 'no-store', credentials: 'omit',
        redirect: 'error', signal: current.signal,
      });
      const payload = response.ok && await response.json();
      if (controller.current === current) {
        setStatus(typeof payload?.image === 'boolean' && typeof payload.text === 'boolean'
          ? { text: payload.text, image: payload.image } : 'unavailable');
      }
    } catch {
      if (controller.current === current) setStatus('unavailable');
    } finally { clearTimeout(timeout); }
  }, []);
  useEffect(() => {
    try {
      if (['localhost:3031','localhost:3033'].includes(location.host) && localStorage.getItem(LANGUAGE_STORAGE_KEY) === null) setLanguage('sv');
    } catch { /* a restricted profile can still use the studios */ }
    const refresh = () => { if (!document.hidden) void check(); };
    const close = (ev: Event) => {
      if (menu.current?.open && !menu.current.contains(ev.target as Node)) menu.current.open = false;
    };
    const initial = setTimeout(refresh, 0);
    const warmup = setTimeout(refresh, 4500);
    const poll = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    return () => {
      controller.current?.abort();
      controller.current = null;
      clearTimeout(initial); clearTimeout(warmup); clearInterval(poll);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, [check]);
  const connected = typeof status === 'object';
  const count = connected ? Number(status.text) + Number(status.image) : 0;
  const label = status === 'checking' ? t('Checking AI…') : count === 2 ? t('Local AI ready') :
    count === 1 ? t('Local AI · 1 of 2') : t('Local AI off');
  return (
    <details className={styles.health} ref={menu} onKeyDown={e => {
      if (e.key === 'Escape' && menu.current) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    }}>
      <summary data-ready={count} aria-label={t('AI status') + ' · ' + label}>
        <i /><span aria-live="polite">{label}</span><ChevronDown size={15} />
      </summary>
      <div>
        <h2><Cpu size={17}/>{t('AI on this computer')}</h2>
        {connected ? <>
          {(['text','image'] as const).map(key =>
            <div key={key} className={styles.model} data-on={status[key]}>
              <span>{key === 'text' ? 'Ollama' : 'Draw Things'}
                <small>{key === 'text' ? t('Interpret a description') : t('Generate an image')}</small>
              </span><b>{status[key] ? t('Ready') : t('Off')}</b>
            </div>)}
          <p>{t('Models run locally. Shapes and lettering also work with AI off.')}</p>
        </> : status === 'checking' ? <p>{label}</p> : <>
          <p>{t('Start Rhinestone Studio from the Dock to use the local models. You can still design with shapes and text.')}</p>
          <a href="http://localhost:3031/workspace">{t('Open the local studio')}</a>
        </>}
        {status !== 'remote' && <button type="button" onClick={()=>{setStatus('checking'); void check();}}>
          <RefreshCw size={14}/>{t('Check again')}
        </button>}
      </div>
    </details>
  );
}
