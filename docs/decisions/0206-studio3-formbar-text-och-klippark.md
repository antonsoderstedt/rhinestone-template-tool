# 0206 · Redigerbara strassord, klippark och egna alfabet

## Bakgrund

Användaren behöver hitta sina strasstypsnitt under Text, jämföra ord i olika stenstorlekar och kunna skära lösa kort för varje bokstav. I LILLY ska alla tre L få egna ramar. Det måste också gå att anpassa ett ord efter ett motiv, behålla en öppning mellan två ord och bygga ett eget alfabet från en bild.

## Beslut

Visa det sökbara biblioteket först. Hämta de lokala strasstypsnitten, SVG-alfabeten och Studio 2-familjerna via deras befintliga källor. Använd de registrerade storlekarna per källa. Måtten för hela ord bygger på hålens ytterkanter. Behåll den fysiska håldiametern när teckenavstånd, radavstånd, enskilda bokstavspar, böjning eller bredd ändras. Visa när hålens inbördes avstånd behövde ökas. Om en registrerad källa saknar Å, Ä eller Ö kan ring eller prickar byggas över motsvarande grundbokstav. Visa vilka tecken som kompletterades. Saknas grundbokstaven stoppas placeringen.

Räkna ut minsta möjliga bredd för det färdiga ordet från det tätaste stenparet. Behåll alla stenar även när antalet överstiger användarens budget. Visa då vad som behöver ändras före placering eller hämtning. En tidigare justerad lagerbredd följer med vid redigering. Ett aktivt val återställer originalbredden.

Spara inställningarna med ett stenlager i projektet. Redigering utgår från ordet och skapar om placeringarna. Redan skapade stenar kan visas och exporteras även när den lokala källfilen saknas. Ny beräkning av ett lokalt typsnitt behöver tillgång till filen. Behåll färgkanaler i flerfärgade Studio 2-tecken. Fristående egna alfabet lagras som kontrollerade koordinater i millimeter relativt en baslinje, med stenstorlek och teckenavstånd. Originalbilden stannar i importvyn. Läs en rad i taget och visa hur en ny rad ersätter tecken med samma namn.

Låt [sömmotorn](../../src/lib/rhinestone-engine/studio3/wordSeam.ts) följa en öppen bana. Flytta och vrid varje bokstav som en enhet så att hålen och färgerna bevaras. Kontrollera avstånden och minska lutningen vid behov. Spara banan i lagrets lokala koordinater. Användaren kan uppdatera längs samma söm, räta ut texten eller dela upp texten i separata bokstavslager med originalet dolt.

Använd schablonmotorns ursprungliga baslinje för både hela ord och kort. Behåll tecknets bredd, överhäng och utrymme för svansar. **Kort i rad** visar ramarna kant i kant. **Klippark** packar varje förekomst inom 287 × 287 mm och behåller explicita mellanrum och radbyten när utrymmet räcker. Kortens placering styrs av raminställningarna oberoende av ordets teckenpar och radavstånd. Kontrollera avståndet till rundade hörn och mellan korten före export. En SVG innehåller cirkulära hål och en skärram per tecken. Flera ark levereras som en ZIP-fil. Baslinjer och övriga skärmhjälpmedel lämnas utanför filen.

För **Formbar text** böjs konturerna innan motorn placerar stenar. Två separata kurvor styr ytterkanterna. I ett ordpar har de inre gränserna ett fast avstånd mätt mellan hålens kanter. Skrivstilsprov visar en mittlinje och en dubbel kontur. Vid förgreningar reserveras plats för mittlinjens korsningar innan övriga punkter placeras.

## Verifiering och gränser

Se [motortesterna](../../tests/studio3Alphabet.test.ts), [flödestesterna](../../tests/studio3AlphabetFlow.test.ts) och [schablonproven](../../tests/letterStencilSystem.test.ts). Fallen omfattar bland annat LILLY, underhäng i g, separata teckenpar, ÅÄÖЖ, saknade tecken, omöjliga mellanrum, flera ark och återöppning för fortsatt redigering.

Egna alfabet omfattar upp till 64 unika tecken och 12 000 punkter. Bildrader behöver granskas vid delning och osäkra punkter. För SVG-familjer utan kända baslinjemått används schablonmotorns uppskattning. Kontrollera måtten i skärprogrammet och provskär före produktion.

## Äldre alfabet, teckenkontroll och namnlistor

Katalogen innehåller registrerade OTF- och SVG-källor samt de två äldre samlingarna från Studio 2. De äldre valen har egna ID:n eftersom ett visningsnamn kan förekomma i flera samlingar. Katalog, förhandsvisning och klippark använder samma beräkning. Spara grundfärgen separat från den första stenens färg i flerfärgade alfabet. Läs privata filer lokalt enligt [0211](0211-studio3-lokala-bokstaver.md).

Två likadana teckenbilder för Å och A kan dölja en saknad ring. Kontrollera grundtecknets placeringar i fonten eller den äldre källans kodade data innan svenska tecken kompletteras. Bevara en riktig accent när den redan finns. Normalisera avvikande hålskala mellan SVG-bokstäver innan baslinjen beräknas. Prova särskilt blandade ord med X, Y och Z.

Namnlistor räknar om hela ord med oförändrad håldiameter. Sömtext formas längs den sparade lokala banan innan lagrets skala, spegling och vinkel tillämpas. En för snäv variant får ett fel på sin rad. Testa [källornas enheter](../../tests/studio3AlphabetUnits.test.ts) och [gamla typsnitt, färg och namnlista](../../tests/studio3StudioFonts.test.ts).
