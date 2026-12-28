'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { daggLanguages } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import c from './ToolFinder.module.css';

const panel = {
  projects: 'Projekt',
  garment: 'Plagg',
  reference: 'Egen bild',
  image: 'AI-bild',
  library: 'Bibliotek',
  text: 'Text',
  alphabets: 'Text → Strasstypsnitt',
  repeat: 'Verkstad → Mönsterdel',
  parts: 'Verkstad → Plaggdelar',
  registration: 'Verkstad → Passning',
  sources: 'Verkstad → Tekniker',
  curved: 'Verkstad → Välvda ytor',
  shapes: 'Former',
  draw: 'Rita',
  patterns: 'Mönster',
  stones: 'Stenar',
  arrange: 'Ordna',
  fabric: 'All-over',
  inspiration: 'Inspiration',
  motif: 'Strassmotiv',
  preview: 'Foto',
  rotate: '3D',
  layers: 'Lager',
  review: 'Exportera',
};

type Destination = keyof typeof panel;
type Entry = [destination: Destination, title: string, step: string, synonyms: string];

// Use the actual labels in the target panels. The first five are common starting points.
const entries: Entry[] = [
  [
    'reference',
    'Gör en strassmall av en bild',
    'Välj bild → Gör om min bild till strass. Jämför Detaljer, Kontur och Fylld.',
    'ladda upp foto egen bild importera jpg png referensbild bild till strass utan ai',
  ],
  [
    'draw',
    'Rita på fri hand',
    'Välj Frihand, ställ in utjämning och dra på plagget.',
    'rita fritt frihand frihandsritning stenpensel mjuk linje penseldrag rita själv',
  ],
  [
    'patterns',
    'Bygg ett eget mönster',
    'Välj mönstertyp och placering. Granska och tryck på Lägg till mönster.',
    'egna mönster skapa mönster vågor spiral leopard upprepa repetition blandade storlekar',
  ],
  [
    'rotate',
    'Rotera plagget i 3D',
    'Dra för att vrida. Välj tyg och ljus eller slå på Tyg i rörelse.',
    '3d rotera 360 snurra vänd plagg fram bak tygfall lyster satin scenljus',
  ],
  [
    'review',
    'Hämta skärfiler',
    'Kontrollera båda sidor. Öppna Skärark för SVG eller hämta hela ZIP-filen.',
    'export exportera ladda ner skärmall cricut produktion svg zip skära ut',
  ],
  [
    'reference',
    'Läs in ett färdigt prickmönster',
    'Välj en bild av mallen och prova Befintliga prickar för att bevara punktlägen.',
    'prickmall prickbild prickar prickar till strass punktmönster prickmönster strassbild dots',
  ],
  [
    'reference',
    'Bevara detaljer i en bild',
    'Jämför Detaljer med Kontur. Prova SS6 eller ett bredare motiv.',
    'ansikte porträtt tunna linjer detaljer försvinner bildkvalitet',
  ],
  [
    'image',
    'Skapa en fri AI-bild',
    'Beskriv motivet och välj Skapa AI-bild och strassförslag. Kräver Draw Things.',
    'ai studion generera bild skapa ny bild text prompt motivateljén lokal ai fri bildgenerering egna fria motiv helt nytt motiv',
  ],
  [
    'image',
    'Generera en variant av ett foto',
    'Välj referensbild, beskriv ändringen och skapa en ny AI-bild.',
    'ai från bild med referens inspiration draw things två referenser',
  ],
  [
    'motif',
    'Skapa ett redigerbart strassmotiv',
    'Beskriv en form och välj Skapa strassförslag. Finjustera i Lager.',
    'ateljé motivateljén strassmotiv fjäril dekor motivförslag stil',
  ],
  [
    'text',
    'Skriv text i strass',
    'Skriv ordet exakt som det ska stå. Välj typsnitt och placera texten.',
    'strasstext bokstäver alfabet namn typsnitt font arabisk text habibi ord',
  ],
  [
    'text',
    'Lägg text på en bana',
    'Välj en bana för texten och justera hur bokstäverna följer kurvan.',
    'böjd text text på båge text längs linje textbana text på bana',
  ],
  [
    'shapes',
    'Lägg till en form',
    'Välj Fyllning och klicka på en form. Ändra storlek i Lager.',
    'former figur cirkel hjärta stjärna kontur fyllning silhuett',
  ],
  [
    'garment',
    'Välj plagg och placering',
    'Välj modell, storlek och Placering för nya motiv. Lägg sedan till motivet.',
    'placering plaggfärg bröst rygg ärm ficka bakficka jeans hoodie kläder barn väska tote bag',
  ],
  [
    'garment',
    'Spara egna plagg med mått',
    'Välj en grundmodell. Öppna Mina plagg och välj Spara aktuellt plagg. Ange märke, modell, etikettstorlek och uppmätta mått.',
    'mina plagg egna plaggprofiler märken varumärke återanvänd storlek garderob hm h&m pull&bear bershka zara',
  ],
  [
    'garment',
    'Använd ett eget plaggfoto',
    'Välj Eget plaggfoto. Ange mått och justera konturen för den valda sidan.',
    'foto av plagg egen tröja anpassa egna mått kalibrera',
  ],
  [
    'preview',
    'Spara en förhandsbild',
    'Välj Fram eller Bak. Justera ljuset och tryck på Spara PNG.',
    'foto mockup förhandsvisning förhandsgranska foto och 3d png bild av plagget',
  ],
  [
    'fabric',
    'Täck hela plaggsidan',
    'Välj mönster, storlek och Max stenar. Tryck på Lägg till på hela sidan.',
    'allover all over rhinestone strass fulltäckande heltäckande fyll hela plagget täck allt',
  ],
  [
    'fabric',
    'Skydda sömmar och fickor',
    'Slå på Skydda sömmar och ytterkant. Justera skyddsmarginalen och granska det röda.',
    'mask maskera skyddsmask undvik söm dragkedja lämna tomt skyddade ytor',
  ],
  [
    'draw',
    'Följ en söm',
    'Välj Följ söm. Markera tre punkter, justera avståndet och välj Lägg till söm.',
    'följ söm sömlinje sidsöm nitar nitskydd sy längs kanten',
  ],
  [
    'draw',
    'Rita en rak linje, båge eller ellips',
    'Välj ritläge och dra på plagget. Finjustera punkterna i millimeter.',
    'rak linje båge ellips kurva cirklar linjer',
  ],
  [
    'draw',
    'Lås vinkel eller rita en cirkel',
    'Håll Skift i Rak linje för steg om 15° eller i Ellips för en cirkel.',
    'hålla shift ritläge cirklar perfekt cirkel linje',
  ],
  [
    'draw',
    'Strö ut stenar',
    'Välj Strössel och dra penseln över området du vill dekorera.',
    'strössel sprid slumpmässigt scatter glitter',
  ],
  [
    'draw',
    'Lägg en enskild sten',
    'Välj En sten, storlek och färg. Klicka där stenen ska sitta.',
    'lägg till en sten placera en sten punkt klicka ny sten',
  ],
  [
    'draw',
    'Sudda stenar',
    'Välj Sudda och dra över stenarna du vill ta bort.',
    'radera suddgummi pensel ta bort stenar',
  ],
  [
    'draw',
    'Rita ett spegelpar',
    'Slå på Spegla och välj spegelaxel innan du ritar.',
    'spegla när jag ritar symmetri symmetriskt spegelpensel',
  ],
  [
    'draw',
    'Håll isär stenarna',
    'Slå på Håll isär och välj Extra mellanrum för nästa drag.',
    'mellanrum avstånd krockar överlapp spacing gap',
  ],
  [
    'patterns',
    'Lägg koncentriska ringar',
    'Välj Ringar och justera avståndet mellan ringarna.',
    'radial radiell cirkel ringmönster ringar runt mitten mittensten',
  ],
  [
    'patterns',
    'Följ en egen linje eller yta',
    'Välj Rita linje eller Ringa in. Markera på plagget och välj mönstertyp.',
    'mönster på bana eget område fri kontur längs penseldrag',
  ],
  [
    'patterns',
    'Kombinera vinyl och strass',
    'Välj en sluten form och Vinyl + strass. Ställ in färgerna var för sig.',
    'vinyleffekt hybrid folie htv vinyl och strass',
  ],
  [
    'inspiration',
    'Samla inspiration från Pinterest',
    'Öppna Pinterest för tavellänkar. Släpp sparade bilder i en lokal samling.',
    'pinterest pin pins tavla board moodboard inspo referensbilder offline',
  ],
  [
    'inspiration',
    'Prova en teknik från en bild',
    'Öppna en sparad inspirationsbild och välj Prova en teknik från bilden.',
    'teknikbank inspireras stil från referens',
  ],
  [
    'library',
    'Sök i motivbiblioteket',
    'Välj Motiv → Filter och sortering för mått, stenantal och placering.',
    'bibliotek motiv samlingar tagg filtrera storlek motivbibliotek',
  ],
  [
    'library',
    'Jämför motiv på plagget',
    'Välj ett kort under Motiv och tryck P. Upprepa för upp till tre motiv.',
    'prova motiv jämför alternativ provplacering närbild favoriter',
  ],
  [
    'library',
    'Jämför två fyllningar',
    'Öppna Tekniker och jämför två sätt att fylla samma form.',
    'teknik toning gradient glesare mot kanten',
  ],
  [
    'stones',
    'Markera stenar med lasso',
    'Välj Lasso och ringa in stenar på plagget. Välj en ändring och granska.',
    'lasso markera område del av motiv flera stenar',
  ],
  [
    'stones',
    'Byt färg eller storlek på en sten',
    'Välj En sten i stenkartan. Ändra storlek, färg eller position.',
    'stenfärg färg enskild sten flytta en sten ändra ss6 redigera sten',
  ],
  [
    'stones',
    'Rensa ströstenar eller glesa ut',
    'Välj Hela lagret eller Lasso. Prova Rensa ströstenar eller Glesa ut.',
    'ta bort ensamma lösa stenar färre stenar gallra',
  ],
  [
    'stones',
    'Begränsa antalet stenar',
    'Välj Hela lagret och Anpassa till gränsen. Spegelkopior räknas med.',
    'stenbudget max stenar stengräns budget antal stenar',
  ],
  [
    'layers',
    'Visa rutnät och linjaler',
    'Stäng panelen. Tryck G för rutnät, L för linjaler eller M för magnet.',
    'hjälplinjer magnet snap linjal kortkommandon genvägar grid',
  ],
  [
    'layers',
    'Flytta eller rotera ett motiv',
    'Markera lagret. Använd handtagen eller öppna Exakt position.',
    'exakt position rotera motiv koordinater flytta lager vinkel höjd bredd millimeter',
  ],
  [
    'layers',
    'Spegla ett motiv',
    'Välj Spegelpar för en kopia på motsatt sida av mittlinjen eller Vänd för ett enda motiv.',
    'spegel spegla spegelvänd vänd kopia spegelpar höger vänster bakficka',
  ],
  [
    'layers',
    'Ändra ett lager',
    'Välj motivet i listan. Justera bredd och färg eller lås och dölj lagret.',
    'lager lås låsa dölja visa storlek ändra färg på motiv duplicera kopiera',
  ],
  [
    'layers',
    'Byt från strass till vinyl',
    'Välj ett redigerbart formlager och byt material till Vinyl. Välj vinylfärg.',
    'vinyl textfolie htv flexfolie transferfilm färg',
  ],
  [
    'layers',
    'Lägg strass runt vinyl',
    'Markera vinyllagret. Välj Kontursten och avstånd → Lägg till strasskontur.',
    'vinylkontur kantsten strasskant runt text htv folie',
  ],
  [
    'arrange',
    'Gruppera och rikta in',
    'Välj flera synliga, olåsta lager på samma sida. Rikta in eller fördela.',
    'gruppera markera flera motiv centrera justera avstånd fördela',
  ],
  [
    'arrange',
    'Kombinera eller svetsa former',
    'Markera slutna former av samma material. Öppna Kombinera lager → Förena.',
    'svetsa förena slå ihop subtrahera korsa exkludera skära former',
  ],
  [
    'arrange',
    'Platta till lager',
    'Välj strasslager och Platta till. Originalen sparas dolda.',
    'samla strass fasta punkter platta till sammanfoga',
  ],
  [
    'review',
    'Räkna på budget och material',
    'Öppna Material & lager. Fyll i prislista och kontrollera saldo och reserv.',
    'budget kostnad pris kalkyl materialåtgång lagersaldo',
  ],
  [
    'review',
    'Packa motiv på skärark',
    'Öppna Skärark. Ställ in ark och kantmarginal och välj Packa hela grupper.',
    'skärark arkstorlek skärmatta packa fäst lager ihop',
  ],
  [
    'review',
    'Gör en provskärning',
    'Öppna Provskärning. Välj en stenstorlek och kontrollera hålen på ditt material.',
    'provskärning provremsa håldiameter kalibrering',
  ],
  [
    'review',
    'Gör en namnlista eller kollektion',
    'Öppna Namnlista eller Kollektion för att skapa flera varianter.',
    'lagtröjor serieproduktion flera plagg namnlista kollektion',
  ],
  [
    'projects',
    'Spara eller öppna projekt',
    'Välj Spara projektfil eller öppna ett sparat utkast.',
    'spara projekt återställ fil öppna projekt kopia säkerhetskopia',
  ],
  [
    'projects',
    'Flytta din profil',
    'Välj Flytta profil och välj vilka projekt och bilder du vill ta med.',
    'backup profil flytta projekt till annan dator',
  ],
  [
    'projects',
    'Visa eller dölj Crystal',
    'Ändra Visa Crystal. Verktygen i sidolisten fungerar även när hon är dold.',
    'crystal stäng av assistent manuellt utan crystal',
  ],
  [
    'alphabets',
    'Strasstypsnitt och schabloner',
    'Jämför ordet i olika stilar. Hämta lösa kort eller ett helt alfabet.',
    'mina rhinestone typsnitt font fonts stencil stencils schablon stentypsnitt stenfont strassalfabet svg bride script atletico real formbar text skrivstil klippark studio 2 studio 3 dagg svala arena bubbelbokstäver silke eko dubbelkontur seriff enkelrad tröjnummer sport fonter handstil gotisk gothic monogram signatur spira läktare gala rök initial egna bokstäver krök text minsta bredd textbåge ' + daggLanguages,
  ],
  ['repeat','Egen mönsterdel och rader','Välj lager och jämför förslaget innan du lägger till det.','mönster runt hals upprepa skarv kurva storlekar krans schack strössel'],
  ['parts','Plaggdelar och fria områden','Kontrollera passpunkter före uppdelning i ark.','ärm rygg byxben jeans söm nitar nacketikett utstansning skyddsyta'],
  ['registration','Passning av strass och vinyl','Granska båda materialen med samma nollpunkt.','htv kontur glipa passmärken'],
  ['sources','Spara och hitta en teknik','Importera en lista eller spara egna källor.','pinterest pins csv teknikbibliotek video tavla inspiration'],
  ['curved','Pappersmallar och pärlor','Prova platta delar och en separat monteringsritning.','häl hatt brätte skor färgnyckel pärlmönster spegel'],
];

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const skip = new Set(
  'hur kan jag vill var ar hittar finns man kunna göra en ett min mitt mina pa till med for av att och gör det'
    .split(' ')
    .map(normalize)
);
const indexed = entries.map(([dest, title, step, synonyms], order) => ({
  dest,
  title,
  step,
  order,
  fields: [panel[dest], title, synonyms, step].map(normalize),
}));

function matches(query: string) {
  const phrase = normalize(query);
  if (!phrase) return indexed;
  const tokens = phrase.split(' ').filter((word) => !skip.has(word));
  if (!tokens.length) tokens.push(phrase);
  return indexed
    .map((item) => {
      const [section, title, aliases, step] = item.fields;
      let score =
        section === phrase
          ? 100
          : title === phrase
            ? 90
            : title.includes(phrase)
              ? 60
              : aliases.includes(phrase)
                ? 45
                : 0;
      for (const token of tokens) {
        const points = title.split(' ').includes(token)
          ? 16
          : title.includes(token)
            ? 10
            : section.includes(token)
              ? 9
              : aliases.includes(token)
                ? 6
                : step.includes(token)
                  ? 2
                  : 0;
        if (!points) return { item, score: 0 };
        score += points;
      }
      return { item, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.item.order - b.item.order)
    .map((row) => row.item);
}

export default function ToolFinder({ go, close }: { go: (dest: string) => void; close: () => void }) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const hits = matches(query);
  useEffect(() => {
    queueMicrotask(() => input.current?.focus());
  }, []);
  function change(value: string) {
    setQuery(value);
    if (list.current) list.current.scrollTop = 0;
  }
  return (
    <div className={c.finder}>
      <div className={c.search}>
        <Search size={17} aria-hidden />
        <input
          ref={input}
          type="search"
          aria-label="Sök verktyg eller uppgift"
          placeholder="Sök söm, lasso, Pinterest…"
          value={query}
          onChange={(e) => change(e.target.value)}
          aria-controls={id}
          maxLength={120}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              if (hits[0]) go(hits[0].dest);
            } else if (e.key === 'ArrowDown' && hits.length) {
              e.preventDefault();
              list.current?.querySelector('button')?.focus();
            }
          }}
        />
      </div>
      <div className={c.meta}>
        <span role="status">
          {query.trim() ? hits.length + (hits.length === 1 ? ' träff' : ' träffar') : 'Vanliga uppgifter'}
        </span>
        {hits.length > 0 && <span>Enter öppnar första träffen</span>}
      </div>
      <ul ref={list} id={id} className={c.hits} aria-label="Verktyg och uppgifter">
        {hits.map(({ title, step, dest }) => (
          <li key={title}>
            <button
              type="button"
              className={c.hit}
              onClick={() => go(dest)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                e.preventDefault();
                const row = e.currentTarget.parentElement;
                if (e.key === 'ArrowDown') row?.nextElementSibling?.querySelector('button')?.focus();
                else (row?.previousElementSibling?.querySelector('button') ?? input.current)?.focus();
              }}
            >
              <span className={c.title}>{title}</span>
              <span className={c.panel}>
                {panel[dest]} <ArrowRight size={13} aria-hidden />
              </span>
              <span className={c.step}>{step}</span>
            </button>
          </li>
        ))}
      </ul>
      {!hits.length && (
        <div className={c.empty}>
          <p>Prova ett kortare ord, till exempel ”bild” eller ”söm”.</p>
          <button
            type="button"
            onClick={() => {
              change('');
              input.current?.focus();
            }}
          >
            Visa alla verktyg
          </button>
        </div>
      )}
      <button className={c.back} type="button" onClick={close}>
        Tillbaka till design
      </button>
    </div>
  );
}
