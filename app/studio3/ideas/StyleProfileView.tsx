import { useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { Check, Palette, Heart, X } from 'lucide-react';
import type { Reference } from './board';
import { tasteLimit, writeTaste, type Taste } from '../crystal/styleMemory';
import {
  learnStyle,
  readStyleProfile,
  writeStyleProfile,
  styleEvent,
  styleLimit,
  type StyleProfile,
} from './styleProfile';
import c from './ideas.module.css';

function listen(change: () => void) {
  window.addEventListener(styleEvent, change);
  window.addEventListener('storage', change);
  return () => {
    window.removeEventListener(styleEvent, change);
    window.removeEventListener('storage', change);
  };
}
const snapshot = () => JSON.stringify(readStyleProfile());
const empty = () => 'null';
export function useSavedStyle(): StyleProfile | null {
  return JSON.parse(useSyncExternalStore(listen, snapshot, empty));
}
export async function thumbnailPixels(thumb: string) {
  if (!/^data:image\/(?:png|webp|jpeg);base64,/.test(thumb)) throw Error();
  const bitmap = new window.Image();
  bitmap.src = thumb;
  await bitmap.decode();
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 96 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error();
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return {
    widthPx: canvas.width,
    heightPx: canvas.height,
    rgba: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
  };
}
function Details({ profile }: { profile: StyleProfile }) {
  const { palette, count, contrast, density, detail } = profile;
  return (
    <div className={c.stack}>
      <div className={c.row}>
        <div className={c.examples}>
          {palette.map((hex, i) => (
            <span className={c.swatch} key={i}>
              <i style={{ backgroundColor: hex }} title={hex} aria-label={hex} />
            </span>
          ))}
        </div>
        <small>
          {count} {count === 1 ? 'bild' : 'bilder'}
        </small>
      </div>
      <small>
        {contrast > 0.6 ? 'Stark kontrast' : contrast > 0.26 ? 'Medelhög kontrast' : 'Mjuk kontrast'} ·{' '}
        {density > 0.48 ? 'fyllda ytor' : density < 0.18 ? 'luftigt' : 'balanserade ytor'} ·{' '}
        {detail > 0.13 ? 'många små detaljer' : detail > 0.045 ? 'tydliga linjer' : 'enkla former'}
      </small>
    </div>
  );
}
function SelectStyle({ cards, close }: { cards: Reference[]; close: (message?: string) => void }) {
  const favorites = cards.filter((card) => card.favorite);
  const [ids, setIds] = useState(() => favorites.slice(0, styleLimit).map((card) => card.id));
  const [draft, setDraft] = useState<{ profile: StyleProfile; key: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = cards.filter((card) => ids.includes(card.id));
  const key = JSON.stringify(selected.map((card) => [card.id, card.changed]));
  const profile = draft?.key === key ? draft.profile : null;
  const analyze = async () => {
    if (!selected.length) return;
    setError('');
    setBusy(true);
    try {
      const pixels = [];
      for (const card of selected) pixels.push(await thumbnailPixels(card.thumbnail));
      setDraft({ profile: learnStyle(pixels), key });
    } catch {
      setError('En bild kunde inte analyseras. Prova ett mindre urval.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={c.stack}>
      <div className={c.row}>
        <strong>Välj din stil</strong>
        <button type="button" className={c.chip} onClick={() => close()} aria-label="Stäng stilval">
          <X size={14} />
        </button>
      </div>
      <small>
        Börja med favoriterna eller välj upp till {styleLimit} bilder från sökresultatet. Studion uppskattar
        färger, kontrast och detaljer lokalt från miniatyrerna.
      </small>
      <div className={c.row}>
        <button
          type="button"
          className={c.link}
          disabled={!favorites.length || busy}
          onClick={() => setIds(favorites.slice(0, styleLimit).map((card) => card.id))}
        >
          <Heart size={14} />
          Välj favoriter
        </button>
        <button type="button" disabled={busy} className={c.link} onClick={() => setIds([])}>
          Avmarkera alla
        </button>
      </div>
      <div className={c.pickCards}>
        {cards.map((card) => {
          const chosen = ids.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              className={c.variant}
              aria-pressed={chosen}
              disabled={busy || (!chosen && selected.length >= styleLimit)}
              aria-label={'Välj för stil · ' + card.name}
              onClick={() =>
                setIds(chosen ? ids.filter((id) => id !== card.id) : [...selected.map((x) => x.id), card.id])
              }
            >
              <Image unoptimized src={card.thumbnail} alt="" width={88} height={88} className={c.sample} />
              {chosen && (
                <span>
                  <Check size={13} />
                </span>
              )}
              <strong>{card.name}</strong>
            </button>
          );
        })}
      </div>
      {profile ? (
        <>
          <Details profile={profile} />
          <small>
            Profilen sparar färger och mätvärden. Du väljer själv när de används i Fri AI-bild. Uppdatera
            profilen när dina favoriter ändras.
          </small>
          <button
            className={c.primary}
            type="button"
            onClick={() => {
              try {
                writeStyleProfile(profile);
                close('Stilen är sparad. Välj Använd min stil i Fri AI-bild.');
              } catch {
                setError('Stilen kunde inte sparas. Kontrollera lokal lagring.');
              }
            }}
          >
            {readStyleProfile() ? 'Uppdatera min stil' : 'Spara min stil'}
          </button>
        </>
      ) : (
        <button type="button" className={c.primary} disabled={busy || !selected.length} onClick={analyze}>
          {busy ? 'Analyserar…' : 'Analysera valda bilder (' + selected.length + ')'}
        </button>
      )}
      {error && (
        <p className={c.alert} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function StyleBoard({ cards }: { cards: Reference[] }) {
  const [active, show] = useState(false),
    [notice, setNotice] = useState('');
  const profile = useSavedStyle();
  if (!cards.length && !profile) return null;
  return (
    <div className={c.themeBox}>
      {active ? (
        <SelectStyle
          cards={cards}
          close={(message) => {
            setNotice(message ?? '');
            show(false);
          }}
        />
      ) : (
        <>
          {profile && (
            <>
              <strong>Min stil</strong>
              <Details profile={profile} />
            </>
          )}
          <div className={c.row}>
            {!!cards.length && (
              <button className={c.link} type="button" onClick={() => show(true)}>
                <Palette size={15} />
                {profile ? 'Lär från nya bilder' : 'Skapa stilprofil'}
              </button>
            )}
            {profile && (
              <button
                type="button"
                className={c.link}
                onClick={() => {
                  try {
                    writeStyleProfile(null);
                    setNotice('Stilprofilen är borttagen. Bilderna finns kvar.');
                  } catch {
                    setNotice('Kunde inte ta bort profilen. Kontrollera lokal lagring.');
                  }
                }}
              >
                Glöm min stil
              </button>
            )}
          </div>
          {notice && <small role="status">{notice}</small>}
        </>
      )}
    </div>
  );
}
export function StyleChoice({
  hint,
  pick,
  memory,
  automatic,
}: {
  hint: string;
  pick: (words: string) => void;
  memory?: Taste;
  automatic: boolean;
}) {
  const profile = useSavedStyle();
  const [error, setError] = useState('');
  if (!hint && !profile && !memory)
    return (
      <small>
        Vill du använda färger och linjer från egna favoriter? Välj Bibliotek → Inspiration → Skapa
        stilprofil.
      </small>
    );
  return (
    <div className={c.themeBox}>
      {automatic && <strong>Från Crystals stilminne</strong>}
      {hint && (
        <>
          <label>
            Stilord till AI-bilden
            <textarea value={hint} rows={2} maxLength={tasteLimit} onChange={(e) => pick(e.target.value)} />
          </label>
          <small>Stilorden läggs sist i bildbeskrivningen. Du kan ändra dem för just den här bilden.</small>
          <button type="button" className={c.link} onClick={() => pick('')}>
            Ta bort stilord
          </button>
        </>
      )}
      {!hint && profile && (
        <>
          <Details profile={profile} />
          <button type="button" className={c.link} onClick={() => pick(profile.words)}>
            <Palette size={15} />
            Använd min stil
          </button>
        </>
      )}
      {memory && (
        <>
          {!automatic && (
            <small>Stilminnet används inte för den här bilden. Det finns kvar för nya förslag.</small>
          )}
          <button
            type="button"
            className={c.link}
            onClick={() => {
              try {
                writeTaste(null);
                if (automatic) pick('');
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            Glöm Crystals stilminne
          </button>
          {error && <small role="alert">{error}</small>}
        </>
      )}
    </div>
  );
}
