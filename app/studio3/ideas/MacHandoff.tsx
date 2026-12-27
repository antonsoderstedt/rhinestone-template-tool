'use client';

import { useState } from 'react';
import { ArrowUpRight, Copy } from 'lucide-react';
import c from './MacHandoff.module.css';

// Open the installed studio only on a click. Never put project data or
// prompt text in URLs, storage bridges, the referrer or an opener.
export default function MacHandoff({ tool, prompt }: { tool: 'image' | 'crystal'; prompt: string }) {
  const [result, setResult] = useState<{ value: string; success: boolean }>();
  const image = tool === 'image';
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setResult({ value: prompt, success: true });
    } catch {
      setResult({ value: prompt, success: false });
    }
  }
  return (
    <section className={c.handoff} aria-label="Lokal AI på Mac">
      <p>
        {image
          ? 'Starta Rhinestone Studio från Dock på din Mac. Draw Things skapar bilden där.'
          : 'På webben kan du ge direktkommandon som ”Lägg till ett hjärta”. Starta studion från Dock för fri AI och bildanalys.'}
      </p>
      <div className={c.actions}>
        {prompt.trim() && (
          <button type="button" onClick={() => void copy()}>
            <Copy size={14} aria-hidden /> Kopiera text
          </button>
        )}
        <a
          href={image ? 'http://localhost:3031/studio3?tool=image' : 'http://localhost:3031/studio3?tool=crystal'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {image ? 'Öppna AI-bild på Mac' : 'Öppna Crystal på Mac'} <ArrowUpRight size={15} aria-hidden />
        </a>
      </div>
      {result?.value === prompt && (
        <small role="status">
          {result.success ? 'Kopierat. Klistra in texten i Mac-fliken.' : 'Markera texten och tryck ⌘C för att kopiera.'}
        </small>
      )}
      <details>
        <summary>Vad följer med till den nya fliken?</summary>
        <p>
          Bara verktyget öppnas. Klistra in texten och välj eventuell bild igen. För att flytta designen,
          välj Projekt → Spara projektfil här och Projekt → Öppna Studio 3-fil på Mac.
        </p>
      </details>
    </section>
  );
}
