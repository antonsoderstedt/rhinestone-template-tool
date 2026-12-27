import Image from 'next/image';
import { ArrowRightLeft, FolderOpen, ImagePlus, Layers2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { Picture } from './pictures';
import { listReferences, type Reference } from './board';
import { fusePixels, type Fusion, type FusionMode, type Mix } from './fusion';
import c from './ideas.module.css';

const modes = {
  weave: ['Väv ihop', 'Överlappa motiven på ljus botten. Höj andelen för att lyfta linjerna i bild 2.'],
  beside: ['Sida vid sida', 'Ge båda motiven plats bredvid varandra. Andelen styr bredden för bild 2.'],
  palette: ['Låna färger', 'Behåll formen i bild 1 och färgsätt den med toner från bild 2.'],
} as const;

export function useGuide(source?: Picture, mix?: Fusion) {
  return useMemo(() => {
    if (!source || !mix) return { guide: source };
    try {
      const image = fusePixels(source, mix.other, mix);
      const canvas = document.createElement('canvas');
      canvas.width = image.widthPx;
      canvas.height = image.heightPx;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error();
      const pixels = ctx.createImageData(canvas.width, canvas.height);
      pixels.data.set(image.rgba);
      ctx.putImageData(pixels, 0, 0);
      const reference = canvas.toDataURL('image/png');
      if (!reference.startsWith('data:image/png;base64,') || reference.length > 2000000) throw Error();
      return { guide: { name: 'Blandad referens', image, reference, preview: reference } satisfies Picture };
    } catch {
      return { problem: 'Bilderna kunde inte kombineras. Prova två mindre bilder.' };
    }
  }, [source, mix]);
}

type Props = {
  mix?: Fusion;
  guide?: Picture;
  problem?: string;
  read: (input: File | string) => void;
  change: (mix: Mix) => void;
  swap: () => void;
  separate: () => void;
  close: () => void;
  busy: boolean;
};
function ReferencePicker({ read, busy }: { read: Props['read']; busy: boolean }) {
  const [cards, setCards] = useState<Reference[]>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function browse() {
    if (cards) {
      setCards(undefined);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setCards(await listReferences());
    } catch {
      setError('Kunde inte läsa Inspiration. Välj en bild från datorn.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={c.link}
        aria-expanded={!!cards}
        disabled={busy || loading}
        onClick={browse}
      >
        <FolderOpen size={14} />
        {loading ? 'Öppnar…' : cards ? 'Dölj inspiration' : 'Välj från Inspiration'}
      </button>
      {cards &&
        (cards.length ? (
          <div className={c.pickCards}>
            {cards.map((card) => (
              <button
                type="button"
                className={c.variant}
                disabled={busy}
                key={card.id}
                aria-label={'Använd som referens 2 · ' + card.name}
                onClick={() => {
                  setCards(undefined);
                  read(card.id);
                }}
              >
                <Image unoptimized src={card.thumbnail} alt="" width={88} height={88} className={c.sample} />
                <strong>{card.name}</strong>
              </button>
            ))}
          </div>
        ) : (
          <small>Inga sparade bilder än. Lägg till bilder i Bibliotek → Inspiration.</small>
        ))}
      {error && (
        <small role="alert" className={c.alert}>
          {error}
        </small>
      )}
    </>
  );
}
export default function FusionPanel({ mix, guide, problem, read, change, swap, separate, close, busy }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div
      className={c.themeBox}
      onDrop={(e) => {
        e.stopPropagation();
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file && !busy) read(file);
      }}
      onPaste={(e) => {
        e.stopPropagation();
        const file = e.clipboardData.files[0];
        if (file && !busy) {
          e.preventDefault();
          read(file);
        }
      }}
    >
      <div className={c.row}>
        <strong>Referens 2</strong>
        <button type="button" className={c.link} onClick={close}>
          <X size={14} />
          Använd bara första
        </button>
      </div>
      <input
        type="file"
        aria-label="Välj referens 2"
        hidden
        ref={picker}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) read(file);
        }}
      />
      {mix ? (
        <div className={c.source}>
          <Image unoptimized src={mix.other.preview} alt="Andra referensen" width={66} height={66} />
          <div className={c.stack}>
            <button type="button" className={c.chip} disabled={busy} onClick={() => picker.current?.click()}>
              Byt bild 2
            </button>
            <button type="button" className={c.link} disabled={busy} onClick={swap}>
              <ArrowRightLeft size={14} />
              Byt plats
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={busy} className={c.upload} onClick={() => picker.current?.click()}>
          <ImagePlus size={18} />
          Välj andra bilden
          <small>Släpp här · PNG, JPG eller WebP</small>
        </button>
      )}
      <ReferencePicker read={read} busy={busy} />
      {mix && (
        <>
          <div className={c.options} role="group" aria-label="Så blandas referenserna">
            {(Object.keys(modes) as FusionMode[]).map((mode) => (
              <button
                className={c.chip}
                key={mode}
                type="button"
                aria-pressed={mix.mode === mode}
                disabled={busy}
                onClick={() => change({ mode, weight: mix.weight })}
              >
                {modes[mode][0]}
              </button>
            ))}
          </div>
          <small>{modes[mix.mode][1]}</small>
          {guide && (
            <Image
              width={180}
              height={180}
              alt="Gemensam referens till Draw Things"
              unoptimized
              src={guide.preview}
              className={c.mix}
            />
          )}
          {problem && (
            <p role="alert" className={c.alert}>
              {problem}
            </p>
          )}
          <label>
            Andel bild 2 · {mix.weight} %
            <input
              type="range"
              min={20}
              max={80}
              step={5}
              value={mix.weight}
              disabled={busy}
              onChange={(e) => change({ mode: mix.mode, weight: Number(e.target.value) })}
            />
          </label>
          <small>
            Draw Things får den här gemensamma bilden. AI:n ritar ett nytt motiv och kan ändra eller utelämna
            detaljer från båda.
          </small>
          <button type="button" className={c.link} disabled={busy} onClick={separate}>
            <Layers2 size={14} />
            Behåll som två lager utan AI
          </button>
        </>
      )}
    </div>
  );
}
