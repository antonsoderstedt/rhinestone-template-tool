# Studio 3 · slutgranskning av 51 användningsfall

Granskningen gäller `codex/rhinestone-studio-3` den 25 december 2026. [Matrisen](STUDIO3_USE_CASES.md) visar de 51 målen, vad användaren ska kunna se och var respektive kontroll finns. [Guiden](STUDIO3.md) beskriver hur du provar flödena själv.

## Vad som har kontrollerats

Alla 51 fall har stöd i programmet och digitala kontroller. I flera fall bygger slutsatsen på en kombination av motortest, komponenttest, webbläsarprov och granskning av resultatfiler. En verklig provskärning och överföring till plagg återstår.

| Kontroll | Utfall |
| --- | --- |
| `npm run lint` och `npm run typecheck` | Båda godkända. |
| Privat produktionsbygge på Mac | Godkänt. Next.js rapporterade en befintlig varning om dynamiska filsökvägar i `svgAlphabetPath.ts`. |
| Vitest med lokalt typsnittsbibliotek | 4 932 godkända i 380 filer. 38 villkorade kontroller i `papercraftAnimals.test.ts` gällde andra djurtyper och hoppades över. |
| Playwright i Chrome på `localhost:3033/studio3` | 35 av 35 godkända. |
| Statiskt bygge med tillfällig lokal Worker och testdatabas | 163 av 163 webbläsartester godkända i Chrome, inklusive befintliga Studio 2-flöden. |
| Lokala modeller | Separata prov med Ollama och Draw Things på samma Mac. Automatiserade tester med förutbestämda modellsvar ersätter inte dessa prov. |

## Ny oberoende granskning

Tre andra granskare fick försöka hitta fel efter första verifieringen. De gick tillbaka till sina egna reproduktionsfall efter rättningarna. Inga sakfel kvarstod i de omprovade exemplen. Även en visning av negativ nolla i placeringsguiden har korrigerats.

### Bilder och idéer · 04–07, 12–13, 38

- En helt transparent springa på en pixel kunde få 50 stenar. Den fick noll efter rättningen, även vid beskärning, återställning och byte mellan ljust och mörkt motiv. Upplösningsvarningen tar hänsyn till beskärningen.
- Kontrollera bildens verkliga stensteg och kantavstånd, även för en befintlig prickmall. En liten öppning kan fortfarande vara för smal för den valda stenstorleken.
- Ett avlångt tryck på 40 × 1 200 mm begränsades tidigare till 39 mm bredd. Fem källstorlekar mellan 1 024 och 4 096 px gav rätt mått efter projektion och avkodning. Ett separat webbläsarprov gav 40 mm som högsta bredd och 893 SS6.
- Två fästa referenser behöll lagerordning och bredderna 75 respektive 88 mm. Att byta första bilden behöll den andra.

### Canvas, Crystal och text · 15–16, 20, 30–31, 40, 50

- Crystal är en flyttbar figur i arbetsytan. Vi kontrollerade klickytan före och efter ett förslag i en 390 × 820 px vy, tangentbordsfokus och ett oskickat meddelande efter verktygsbyte. Figuren ligger utanför motivet och skärfilerna.
- En lassomarkering tog bort 127 markerade stenar per sida. Ett spegelpar höll en budget på 101 genom att använda 100 stenar totalt.
- Namnet O'Connor behöll sin apostrof. Text följde den ritade bågen även i omvänd riktning. En flyttad linje krävde nytt val innan den användes.
- Femton detaljrika textlager gick att öppna igen. Nästa lager överskred projektets punktgräns och stoppades före ändringen. Det är mängden geometri som avgör hur många lager projektet rymmer.

### Plagg, skärark och profil · 22, 27–28, 43–47

- Måtten i placeringsguiden kontrollerades på båda sidor av jeans, T-shirt, hoodie och tygkasse. Mittpunkten på en uppmätt kasse på 400 × 600 mm blev X 0 och Y 300 mm.
- Samtliga 92 hål i ett spegelpar på hoodiens rygg låg symmetriskt runt plaggets mitt. Kontrollera tidigare sparade par före skärning. En vinylyta över öppningen i en keps stoppades både separat och i en kollektion.
- Profilen läser om lokala data efter import. Granskaren provade tre sätt att stänga under en skrivning och en samtidig ändring av lagersaldot i en simulerad databas. Det nya saldot bevarades och dialogen redovisade den del som redan sparats.

## Prov på den lokala Mac-versionen

- **Crystal.** Ollama tolkade en begäran om ett luftigare motiv. Förslaget ändrade 472 stenar till 396. Ångra återställde 472.
- **AI-bild.** En svensk idé om en tulpan gick genom både text- och bildmodellen. Styrbilden för två referenser stämde med det som skickades till den lokala modellen. Båda källbilderna gick att använda som separata lager igen. Vid 30 procent omtolkning fanns originalet kvar.
- **Porträtt.** Apples Vision hittade inga ansiktsområden i den provade teckningen. Den lokala kontrastanalysen föreslog två ögon och en mun. Vid 210 mm vald bredd och 900 SS6 blev själva stenytan 208 × 263 mm. Granska ringarna manuellt. En AI-tolkning kan lägga till detaljer som saknas i förlagan.
- **Prickmall.** Vi läste tillbaka 1 599 cirklar från tre SVG-ark i ZIP-filen och jämförde med placeringsguiden. Alla matchade. Håldiametern var 2,54 mm och minsta beräknade avstånd mellan hålkanter var cirka 1,88 mm. Största lägesavvikelsen mot guiden var mindre än 0,000002 mm. Det avser koordinater i filerna. Maskinens precision behöver mätas separat.

## Innan du skär

Kontrollera mått, sömmar och fickor på det verkliga plagget. Foto och 3D är förhandsvisningar. Kontrollera skalan i skärprogrammet och provskär med aktuellt material och stenparti. Godkänn nya hålmått först efter att ha testat passningen.

Originalbilder, lokala projekt och filer från de personliga proven ingår inte i källkoden. En exporterad profil är okrypterad. Egna modeller och externa typsnitt installeras separat. Granskningen omfattar den lokala versionen och ett isolerat statiskt bygge.
