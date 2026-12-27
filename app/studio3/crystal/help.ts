import type { Destination } from './commands';

type Guide = { match: RegExp; tool: Destination; button: string; steps: string };
const guides: Guide[] = [
  {
    match: /rhinestone[- ]?(typsnitt|font)|strasstypsnitt|schabloner|stencils?|klippark|strassalfabet/,
    tool: 'alphabets',
    button: 'Visa strasstypsnitt',
    steps: 'Öppna Text → Strasstypsnitt. Sök i alla alfabet eller välj Studio 2 för äldre varianter. Skriv ditt ord och välj Helt ord för plagget eller Klippark för separata bokstavskort.',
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
    match: /textbana|text.*(kurva|linje|byxben|bana)|böj.*text/,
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
  if (!/^(hur |var |vart |kan (jag|du) |hjälp |visa (hur|var) )/.test(t) || /["”«]|\binte\b/.test(t)) return;
  return guides.find((item) => item.match.test(t));
}
