import type { Destination } from './commands';
import { hasFamilyPack } from '../alphabets/families';

type Guide = { match: RegExp; tool: Destination; button: string; steps: string };
const guides: Guide[] = [
  {
    match: /schablon|stencils?|passningsguide/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps: hasFamilyPack
      ? 'Markera strasstexten på plagget och välj Schablon ovanför arbetsytan. För ett nytt ord går du till Text → Strasstypsnitt och väljer Queen eller Simple Sport Narrow. Kontrollera måtten och provskär med dina stenar.'
      : 'Välj Text → Strasstypsnitt och Klippark för separata bokstavskort. För en Schablon med passningsguide krävs en dator med de lokala SS10-alfabeten.',
  },
  {
    match: /bokstavsavstånd|teckenavstånd|mellan (?:bokstäver|tecken)/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps:
      'Markera texten på plagget och välj Avstånd ovanför arbetsytan. Prova ”Sätt bokstavsavståndet till 7 mm”.' +
      (hasFamilyPack ? ' Simple Sport Narrow börjar med 5 mm extra.' : ''),
  },
  {
    match: /flytt.*(?:bokstav|tecken)|(?:bokstav|tecken).*flytt/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps:
      'Markera ordet och välj Tecken ovanför arbetsytan. Välj bokstaven du vill flytta. Du kan också skriva ”Flytta bokstav 2 1 mm åt höger”. Räkna från 1 utan mellanslag.',
  },
  {
    match: /böj.*(?:text|ord)|(?:text|ord).*böj/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps:
      'Markera texten på plagget och välj Böj ovanför arbetsytan. Du kan också skriva ”Böj texten 10 grader uppåt” eller ”Räta ut texten”.',
  },
  {
    match: /\bqueen\b|simple sport|sport narrow/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps: hasFamilyPack
      ? 'Välj Text → Strasstypsnitt. Queen är skrivstil. Simple Sport Narrow har versaler i Fylld, Tvåfärgad, Kontur och Enkelrad. Prova Skriv ”LOVE” med Simple Sport Narrow kontur.'
      : 'Öppna Studio 3 på datorn med de lokala SS10-alfabeten för Queen och Simple Sport Narrow. Övriga alfabet finns under Text → Strasstypsnitt.',
  },
  {
    match: /rhinestone[- ]?(typsnitt|font)|strasstypsnitt|klippark|strassalfabet/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps:
      'Öppna Text → Strasstypsnitt. Sök i alla alfabet eller välj Studio 2 för äldre varianter. Skriv ditt ord och välj Helt ord för plagget eller Klippark för separata bokstavskort.',
  },
  {
    match: /ögon|bevara detaljer|fler detaljer i bilden/,
    tool: 'reference',
    button: 'Öppna Egen bild',
    steps:
      'Välj bilden och Gör om min bild till strass. Öppna Prioritera ögon och små detaljer. Granska ringarna innan du lägger till motivet.',
  },
  {
    match: /prickmall|prickbild|färdig strassmall/,
    tool: 'reference',
    button: 'Läs en prickbild',
    steps:
      'Välj förlagan. Om prickarna känns igen, jämför Exakta lägen och Kompakt. Kontrollera antalet mot originalet.',
  },
  {
    match: /tygveck|räta upp|perspektiv/,
    tool: 'reference',
    button: 'Öppna Egen bild',
    steps:
      'Välj ett foto och tryck på Räta upp och beskär. Placera hörnen och välj Räta ut ett tygveck om en linje är böjd.',
  },
  {
    match: /(två|2) (olika )?(referenser|bilder)|blanda bilder/,
    tool: 'reference',
    button: 'Välj första bilden',
    steps:
      'Ladda upp en bild och välj Blanda två referenser. Granska styrbilden och välj en ny AI-bild eller två separata lager.',
  },
  {
    match: /stilprofil|min (egen )?stil|lär.*stil/,
    tool: 'inspiration',
    button: 'Öppna Inspiration',
    steps:
      'Välj Skapa stilprofil och markera dina förebilder. Granska orden och spara. Använd min stil lägger till dem i en ny bildbeskrivning.',
  },
  {
    match: /typsnitt.*(foto|bild)|matcha.*(stil|typsnitt)|kalligrafi/,
    tool: 'lettering',
    button: 'Öppna Text',
    steps:
      'Skriv ordet som syns i bilden och välj Matcha från foto. Jämför de närmaste lokala typsnitten innan du väljer.',
  },
  {
    match: /textbana|text.*(kurva|linje|byxben|bana)/,
    tool: 'lettering',
    button: 'Öppna Text',
    steps:
      'Skriv ordet och välj Rita en textbana. Dra en mjuk linje och kontrollera mellanrummen i förhandsvisningen.',
  },
  {
    match: /namnlista|flera namn|olika namn/,
    tool: 'review',
    button: 'Öppna Produktion',
    steps:
      'Välj Namnlista i Produktion. Utgå från ett textlager och klistra in ett namn per rad. Varje kopia kontrolleras separat.',
  },
  {
    match: /kollektion|flera plagg/,
    tool: 'review',
    button: 'Öppna Produktion',
    steps:
      'Välj Kollektion i Produktion. Lägg till modeller och storlekar och välj Kontrollera kollektion. Granska placeringen per plagg.',
  },
  {
    match: /sömmar|fickorna fria|sömsmån/,
    tool: 'fabric',
    button: 'Öppna All-over',
    steps:
      'Välj Skydda sömmar och ytterkant. Anpassa marginalen i millimeter och jämför skyddet med plaggets faktiska sömmar.',
  },
  {
    match: /flytta profil|ny dator|annan dator|annan enhet/,
    tool: 'projects',
    button: 'Öppna Projekt',
    steps:
      'Välj Flytta profil, välj vad som ska följa med och hämta filen. På den andra datorn väljer du Läs profil.',
  },
];
export function findGuide(input: string) {
  const t = input.trim().toLowerCase();
  if (
    /^(?:skapa|hämta|exportera|ladda (?:ner|ned)|visa|gör) (?:en |mina )?(?:schablon|stencil|passningsguide)/.test(
      t
    )
  )
    return guides.find((item) => item.match.test(t));
  if (!/^(hur |var |vart |kan (jag|du) |hjälp |visa (hur|var) )/.test(t) || /["”«]|\binte\b/.test(t)) return;
  return guides.find((item) => item.match.test(t));
}
