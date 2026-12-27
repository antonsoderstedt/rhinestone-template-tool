import { useState } from 'react';
import Image from 'next/image';
import { ArrowRight, HelpCircle } from 'lucide-react';
import type { Picture } from './pictures';
import type { Fusion } from './fusion';
import type { Staged } from './PairDesigner';
import type { IdeaMode } from './Preview';
import type { ImageSettings } from './ideas';
import c from './ideas.module.css';

const examples = [
  { mode: 'text', title: 'Stava namnet exakt', hint: 'Redigerbar text utan AI', example: 'Habibi' },
  {
    mode: 'motif',
    title: 'Gör ett spegelpar',
    hint: 'Två redigerbara motiv utan AI',
    example: 'Två fjärilar med hjärtan på bakfickorna',
  },
  {
    mode: 'motif',
    title: 'Kombinera motiv och ord',
    hint: 'Separata lager utan AI',
    example: 'En stjärna med texten ”Sofia” under',
  },
  { mode: 'reference', title: 'Följ en egen bild', hint: 'Gör prickar, linjer eller ytor till stenar utan AI' },
  {
    mode: 'image',
    title: 'Rita något nytt',
    hint: 'Lokal AI ger en bild som du kan göra om till strass',
    example: 'En ballonghund med vingar, svarta konturer på vitt',
  },
] as const;
export function PromptHelp({
  mode,
  source,
  select,
}: {
  mode: IdeaMode;
  source: boolean;
  select: (mode: IdeaMode, prompt?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={c.stack}>
      <button type="button" className={c.link} aria-expanded={open} onClick={() => setOpen(!open)}>
        <HelpCircle size={15} />
        {open ? 'Dölj guiden' : 'Vilket läge passar min idé?'}
      </button>
      {open && (
        <div className={c.guide}>
          <small>Välj ett exempel för att fylla i det. Du ändrar och startar själv.</small>
          {examples.map((entry) => {
            const editing = entry.mode === 'image' && source;
            const text = editing
              ? 'Behåll formen, förenkla linjerna och gör bakgrunden vit'
              : 'example' in entry
                ? entry.example
                : undefined;
            return (
              <button
                className={c.example}
                key={entry.title}
                type="button"
                onClick={() => {
                  setOpen(false);
                  select(entry.mode, text);
                }}
              >
                <span>
                  <strong>{editing ? 'Tolka om min bild med AI' : entry.title}</strong>
                  <small>{entry.hint}</small>
                  {text && <small>”{text}”</small>}
                </span>
                <ArrowRight size={14} />
              </button>
            );
          })}
          {mode === 'image' && (
            <small>
              Beskriv motivet, formen och bakgrunden. Lägg till ”18 cm, SS6” om du vill välja storlek direkt.
            </small>
          )}
          {mode === 'reference' && (
            <small>Välj Befintliga prickar för en färdig prickmall. Välj Detaljer för en teckning.</small>
          )}
        </div>
      )}
    </div>
  );
}

export type Variant = {
  art: Picture & { settings: ImageSettings };
  source?: Picture;
  mix?: Fusion;
  returnPair?: Staged[];
  hint?: string;
  description: string;
  translation: string;
  strength: number;
  render: string;
  translate: boolean;
};
export function ImageHistory({
  history,
  restore,
  clear,
  picture,
  busy,
  pin,
  keep,
}: {
  history: Variant[];
  restore: (variant: Variant) => void;
  clear: () => void;
  picture?: Picture;
  busy: boolean;
  pin?: Variant;
  keep: (value?: Variant) => void;
}) {
  const [expand, setExpand] = useState(false);
  const visible = expand || !!picture || busy;
  const current = history.find((v) => v.art === picture);
  return (
    <div className={c.stack}>
      <div className={c.row}>
        {picture || busy ? (
          <strong>Senaste AI-bilder</strong>
        ) : (
          <button type="button" className={c.link} aria-expanded={visible} onClick={() => setExpand(!expand)}>
            {visible ? 'Dölj' : 'Visa'} senaste AI-bilder ({history.length})
          </button>
        )}
        {visible && !busy && (
          <button type="button" className={c.chip} onClick={clear}>
            Rensa listan
          </button>
        )}
      </div>
      {current && current.art !== pin?.art && !busy && (
        <button className={c.link} type="button" onClick={() => keep(current)}>
          {pin ? 'Jämför från den här bilden' : 'Fäst för jämförelse'}
        </button>
      )}
      {pin && (
        <div className={c.themeBox}>
          <div className={c.row}>
            <strong>Fäst i den här sessionen</strong>
            <button type="button" className={c.link} onClick={() => keep()}>
              Lossa bilden
            </button>
          </div>
          <div className={picture && picture !== pin.art ? c.cols : c.stack}>
            <button
              type="button"
              className={c.variant}
              disabled={busy}
              onClick={() => restore(pin)}
              aria-label="Återställ fäst bild"
            >
              <Image unoptimized src={pin.art.preview} width={120} height={120} alt="" className={c.sample} />
              Fäst · återställ
            </button>
            {picture && picture !== pin.art && (
              <div className={c.stack}>
                <Image
                  unoptimized
                  src={picture.preview}
                  width={120}
                  height={120}
                  alt="Nuvarande AI-bild"
                  className={c.sample}
                />
                <small>Nuvarande</small>
              </div>
            )}
          </div>
        </div>
      )}
      {visible && history.length > 0 && (
        <>
          <div className={c.options}>
            {history.map(({ art, description }, index) => (
              <button
                key={index}
                type="button"
                disabled={busy}
                className={c.variant}
                aria-label={'Visa AI-bild ' + (index + 1) + ' · ' + description}
                title={description}
                aria-pressed={art === picture}
                onClick={() => restore(history[index])}
              >
                <Image unoptimized src={art.preview} width={90} height={90} alt="" className={c.sample} />
                {index === 0 ? 'Senaste' : 'Bild ' + (index + 1)}
              </button>
            ))}
          </div>
          <small>
            De sex senaste bilderna finns kvar tills du laddar om sidan. Välj en bild för att återställa
            beskrivning och referenser. Spara i Inspiration för att behålla den till nästa gång.
          </small>
        </>
      )}
    </div>
  );
}
