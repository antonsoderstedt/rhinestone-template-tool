# Studio 3 · slutkontroll av den lokala Mac-versionen

## Etapp 9 · Sex strasstypsnitt och schabloner · 27 december 2026

Slutbygge `BqQ2DfNku1D2shYcmiCMk` startades via den befintliga genvägen med samma plats och filidentitet för startappen. Föregående version säkerhetskopierades. Den lokala signaturen verifierades. Port 3031 och 3033 gav samma byggnummer, aktivt arkiv och HTTP 200 på startsidan och i alfabetspanelen. De lokala tjänsterna för text, bild och bildtolkning svarade efter uppstart. Typsnitten kördes utan Crystal och utan AI-anrop.

### Digital kontroll av standardpaketet

Varje siffra i tabellen är antalet hål i 80 kort. Alla 24 kombinationer är digitalt godkända. De 125 SVG-arken rymmer 1 920 kort och 82 181 hål. Generatorn delar upp varje alfabet i versaler, gemener samt siffror och symboler. Varje uppsättning har en läsanvisning med mått och teckenordning.

| Familj | SS6 | SS8 | SS10 | SS12 |
| --- | ---: | ---: | ---: | ---: |
| Dagg | 1 067 | 1 067 | 1 067 | 1 067 |
| Svala | 1 668 | 1 668 | 1 670 | 1 670 |
| Arena | 4 734 | 4 734 | 4 688 | 4 688 |
| Bubbel | 6 211 | 6 211 | 6 143 | 6 143 |
| Silke | 2 992 | 2 948 | 2 715 | 2 715 |
| Eko | 4 328 | 4 155 | 3 916 | 3 916 |

- Typkontroll, ESLint, produktionsbygge och 5 655 tester i 467 filer godkända. 46 tester överhoppade. Samtliga 142 riktade tester för etapp 9 godkändes. Modellkontrollen gav noll fel och fem befintliga varningar för hoodien.
- Chrome provades i separata profiler på båda installerade adresserna. Externa anrop och skrivning till arkivet blockerades. Efter laddning stängdes även nätåtkomsten av vid hämtning av de 24 alfabetspaketen. Jämförelse och val med egen text, sökning, Escape, hjärtan, saknat tecken, lagerändring och smal vy godkändes.
- Samtliga 79 katalogposter (73 tidigare och sex nya), 340 kombinationer och 41 lokala resurser kontrollerades på båda adresserna. Tidigare strasstypsnitt, bildalfabet, egna tecken, två kurvor och fem separata ramar för LILLY provades igen.

### Tre oberoende omprov

1. **Skärfiler.** En separat XML-kontroll av den färdiga ZIP-filen bekräftade att samtliga ramar ryms och att guidernas mått stämmer efter korrigering av avrundningen. Minsta uppmätta avstånd från hålkant till hålkant var 0,579 mm och från hålkant till ram 2,999 mm. Inga kollisioner.
2. **Stenplacering.** Justerad avrundning återställde tolv saknade hål i utropstecken och snedstreck. Samtliga 48 symbolkontroller, 3 364 gemenpar i Svala och 72 återöppnade projektexempel godkändes. Svalas versaler kan stå fristående.
3. **Arbetsflöde.** En tidigare uppdatering från Klippark kunde krympa ett ord på 100 mm till 49,2152 mm. Efter rättning behöll ordet 100 mm även vid återöppning. Alla 48 jämförelser mellan ord och placering från respektive kortvy stämde. Säkra kort gick att hämta även när ordet var för tätt för att placeras. Jämförelsen behöll manuellt teckenavstånd och skilde 1,05× från 1,1×.

### Tillägg för Dagg

Grekiska har 69 bokstavskort och 984 hål per storlek. Kyrilliska har 74 bokstavskort och 1 110 hål per storlek. SS6, SS8, SS10 och SS12 ger sammanlagt åtta uppsättningar med 572 kort på 23 ark. Tillsammans med grundpaketet blir det **2 492 kort, 148 SVG-ark och 90 557 hål**. Båda leveransfilerna återskapades från slutkoden och stämde byte för byte.

- En fristående kontroll av SVG-filerna och guiderna bekräftade teckenordning, mått, ramar och håldiametrar. Tilläggens minsta hålkantavstånd var 0,580 mm. Alla serier hade samma baslinje och korthöjd som Dagg i respektive stenstorlek.
- I motorgranskningen godkändes 144 återöppningar och 16 kollisionsprov. Blandade ord, slut-sigma, kombinerade tecken och extra kort provades. Stavning med flera historiska grekiska accenttecken ingår inte.
- Verktygssökningen tappade tidigare bokstäver utanför a–z och jämförelsen kunde visa sex inaktiva rutor utan gemensam förklaring. Efter rättning öppnade alla tio oberoende sökprov alfabeten. Vid blandad text med ett okänt tecken visade jämförelsen en förklaring. Dagg kunde väljas direkt när tecknet togs bort.

### Fysisk kontroll

Provskärning, borstning och lyft återstår för samtliga kombinationer. `Provprotokoll.csv` innehåller separata fält för de tre momenten per familj och storlek. Kontrollera skala 100 % och kalibrera särskilt SS8 och SS12 på aktuellt material. SS12 har preliminär håldiameter.

## Verkstad och strasstypsnitt · 27 december 2026

Bygge `hBHtGZZE1r2xju8J1v_1n` startades via den befintliga skrivbordsgenvägen efter säkerhetskopiering av föregående startapp. Lokal signatur godkänd. Appen behöll samma plats och filidentitet. Port 3031 och 3033 svarade med samma byggnummer, HTTP 200 för arbetsytan och Studio 3, aktivt arkiv och tillgänglig lokal text-, bild- och bildtolkningstjänst efter uppstart. Det här är en kontroll av tjänsternas status. Verkstadsproven kördes utan generering eller avgiftsbelagda anrop.

### Digitala kontroller

- Typkontroll, ESLint, produktionsbygge och 5 513 tester i 457 filer godkända. 46 villkorade tester överhoppade. Den lokala typsnittskatalogen användes för tester med tillgängliga privata filer. Modellkontrollen rapporterade noll fel. Den befintliga hoodien har fortfarande fyra varningar om tangentberäkning och en om bildformat.
- Båda lokala adresserna provades från separata Chrome-profiler. Vid test av text och klippark blockerades externa adresser, API-anrop och skrivning till användarens lokala arkiv. Test av **Text → Strasstypsnitt**, sökning, Åsa, LILLY, fem skärramar, två textkurvor, eget alfabet med ÅÄÖЖ, saknat Q, tillägg och uppdatering. Visuell kontroll i bred och smal vy.
- 73 katalogposter, varav 10 registrerade strasstypsnitt, 17 SVG-alfabet, 13 äldre typsnittsval och 33 äldre schablonval. Flera poster kan tillhöra samma familj. För samtliga 316 valbara kombinationer per adress kontrollerades exempelord, antal bokstavsförekomster, skärramar och SVG-cirklar. Kontrollen omfattar exempelord per storlek. Full teckentäckning varierar mellan källor.
- I en tillfällig profil gav 970 rader 970 nya källor och en andra läsning 970 dubbletter. Sökning fungerade lokalt. Inga privata register eller typsnitt lades i Git. Teknikerna finns kvar utan bildfil. Överföring av källor är valfri.
- Chrome på testservern verifierade mönster, frigjord kopia, strössel med 95 platser, V-söm med fem bokstavslager samt HTV → Studio 3 → Kombinera med fram, bak, två vinylfärger och två stenstorlekar. Två ZIP-paket kontrollerades före och efter ändring. På de installerade adresserna provades dubbelsidiga jeans, pappersmall och runda provark för häl och hattbrätte samt tre monteringsritningar.

### Oberoende omprov

- En ritad cirkel på 120 mm med 74 SS6-hål fick samma första och sista glipa på 2,552768 mm i återläst SVG. Frigjorda kopior förblev fria efter banbyte. Kontrollen omfattade 240 fall med transform, ångra och återöppning samt 288 vinylark i 72 dubbelsidiga prov.
- Låsta lager kunde tidigare få en skyddsyta att försvinna vid rensning. Rensning och suddning stoppar nu om masken skulle försvinna. Vid ompassning bevarades nio fria områden och 16 ark efter märkesbyte. Dold ärmtext räknades om. En kopia av nacketiketten kunde flyttas oberoende. Ändrad HTV-källa stoppade enskilda hämtningar även utan fönsterhändelse.
- Både registrerad och äldre Cheer Block kompletterar saknade markeringar på ÅÄÖåäö. Blandade SVG-enheter i Big Bold gav efter rättning 433 cirklar för LILLY och fem ramar. Sju flerfärgade källor behöll sina färger. Åsa på en skalad söm gav 111 stenar, 67,9085 mm och mindre än 0,000001 mm lägesavvikelse genom namnlistan.

Fysisk provskärning, borstning, lyft, pressning och passform återstår. [Teknikplanen](STUDIO3_TEKNIKPLAN.md) skiljer på det genomförda försöket med välvda ytor och den planerade serien egna alfabet.

## Bild till hålmall · 27 december 2026

Första leveransen i [teknikplanen](STUDIO3_TEKNIKPLAN.md) kördes på samma gren som tidigare. Bygge `OegAczNiA5xQQrdrnQ0As` startades via den befintliga genvägen efter säkerhetskopiering av föregående startapp. Signaturen verifierades lokalt. Portarna 3031 och 3033 svarade med samma byggnummer och HTTP 200 för arbetsytan och Studio 3. Webbläsarens utkast hör till respektive adress. Arkivtjänstens separata läskontroll gav godkänd status på båda portarna. De tre lokala AI-funktionerna rapporterade tillgänglighet. De manuella proven krävde ingen modellkörning.

- 5 393 tester godkända i 440 filer och 53 villkorade tester överhoppade. ESLint, typkontroll och produktionsbygge godkända. glTF-kontrollen gav noll fel och de fem befintliga varningarna för hoodien.
- Fyra 10 × 10-rutnät gav alla 100 centrum per prov och rätt mönsterklass. Åtta 14 × 14-prov gav alla 196 centrum per prov. Ytterligare 120 varianter med mjuka kanter gav 23 520 träffar inom en bildpunkts tolerans, inga bortfall och inga extra markeringar. Proven omfattade okomprimerat original och två JPEG-kvaliteter.
- En separat serie med 1 920 gränsfall kring reflexer gav 640 avsedda stopp vid flytt över kanten och 1 280 omläsningar med rätt antal. Ett tvåfärgsprov behöll 378 stenar, två SS-storlekar och rätt lägen efter återöppning. SVG-filerna hade totalt 378 cirklar.
- Chrome på båda adresserna med Crystal dold, externa anrop blockerade och testprofilens arkivskrivning avstängd. Kontroll av prickredigering, omläsning, för trång skala, byte av läge, godkännande, återöppning, breddjämförelse, stengräns, färdig SVG och 390 px smal vy. Inga externa anrop, inga AI-jobb och inga sidfel.
- För **Stansa ut** kontrollerades hålkanterna mot en fri kvadrat på 60 mm i exporterad SVG efter återöppning vid fem SS6-provdiametrar. Äldre och omdöpta resultat kan kräva ny utstansning. En fristående stenlista saknar masken för senare förflyttningar.

Digital kontroll avslutad. Fysisk provskärning, borstning, lyft, pressning och passning på plagg återstår.

## Tidigare kontroll · 26 december 2026

Den 26 december 2026 granskades den privata versionen på grenen `codex/rhinestone-studio-3`. [Användarguiden](STUDIO3.md) beskriver hur man öppnar och flyttar ett projekt. [Verktygsguiden](STUDIO3_PARITY.md) visar hur man arbetar utan Crystal.

## Uppföljning av den installerade versionen

Den fullständiga testkörningen gav 5 274 godkända tester i 431 filer. 53 villkorade tester hoppades över. Typkontroll, ESLint, glTF-kontroll, produktionsbygge och kontroll av den lokala appens signatur gick igenom.

Mac-version `QSl_cR_591Pq7qk243tKf` startades via det befintliga skrivbordsaliaset som ligger i Dock. En och samma lokala process svarade på 3031 och 3033 med stöd för arkiv och modeller för text, illustration och bildtolkning. Appen och det tidigare bygget sparades separat före bytet. Start, tygladdning och bildexport kontrollerades med externa förfrågningar blockerade i en separat Chrome-profil.

- Det färdigbyggda paketet klarade 60 valda Chrome-fall på en separat port. I ett fall hittade testet också en kopia av svaret i stängd historik. Testet följde sedan den synliga statusraden och navigerade via knappen i den. För arkivets skrivprov användes en isolerad testkatalog och den riktiga arkivkoden. Provprojektet gick att spara, kopiera till en annan mapp, läsa tillbaka och öppna som ett nytt projekt. Den verkliga serverns arkivstatus kontrollerades separat.
- Hoodiens 106 221 och T-shirtens 237 938 trianglar lästes lokalt. Inga glTF-fel hittades. Fem kända varningar på hoodien dokumenteras i [beslut 0198](decisions/0198-studio3-tygfall.md). En granskare hittade en SS6 som försvann i ett veck. Med korrigeringen låg alla 180 hörnen i stenens fasetter över tyget i det provade läget vid 0, 35, 60 och 100 procent samt under rörelse. Båda sidorna testades i WebGL med mjukvarurendering. Tvåsidig PNG-export provades för hoodie, jeans och T-shirt.
- 376 kombinationer av plagg, sida och foton återlästes med bibehållna mått. Exemplet med jeans och egen storlek behöll alla 472 stenar och gick att ångra. En skadad post isolerades så att friska plagg kunde öppnas och flyttas vidare. Profilöverföring av garderoben är ett separat val. Märkesnamnen används som skrivhjälp. Inga produktmått hämtades från butiker.
- Porträttkontrollen med en svartvit referens, 210 mm och högst 900 SS6 gav 69 procent återgivna linjeprover jämfört med 42 procent före ändringen. Andelen bevarade mellanrum gick från 98 till 95 procent. Resultaten gäller just det provet. En separat körning på 128 konfigurationer med 16 384 stenar gav inga kollisioner eller överskridanden. En redigerbar mall med 1 800 SS6 kunde öppnas i Dock-versionen.
- Crystal behåller vald sida vid jämförelse och godkännande samt ursprungssidan för sparade steg. En skiss med 862 stenar på en sida och en dubbelsidig ändring kontrollerades även efter omladdning. En äldre journal som redan förlorat sin ursprungssida kan sakna underlag för återställning. 39 kontrastkorrigeringar bevarade positionerna i det separata provet.
- De installerade modellerna kördes lokalt. Texttolkning gav glesare mönster. En fri skiss av sol och vågor gav först bara tre cirklar. En tydligare instruktion med frihand gav tre egna linjer med sammanlagt 19 kontrollpunkter. Draw Things gav en 768 × 768-pixelsbild som bildmodellen beskrev som en svart stjärna. Resultatet måste granskas visuellt.
- I de övriga tre studiorna nåddes 44 av 44 testade standardmål på mobil. Svenska och engelska sökningar på sidvy och 3D-modell testades även när pappersstudion var på engelska.

Slutgranskningen av de rättade fallen hittade inga ytterligare blockerande fynd. Extern lagring är valfri. Inga privata projekt eller bildreferenser ingår i källkoden. Verifiering av en synkmapp mot molntjänsten, passform på verkliga plagg och fysisk provskärning ligger utanför denna digitala kontroll.

## Föregående lokala version · kontroller och resultat

Typkontroll, ESLint, produktionsbygge, Mac-paketering och signaturkontroll gick igenom. Vitest rapporterade 5 224 godkända tester i 422 filer och 53 villkorade undantag. Av dessa gäller 38 pappersmodeller med annan konstruktion och 15 särskilda typsnitt. Inget test stängdes av för den här ändringen.

Samtliga 60 valda Chrome-tester passerade. Arkivprov kördes med en egen datamapp på 3033. Efter den sista justeringen av denim kördes samma svit på en fristående testport där arkivfallen kontrollerar att den lokala funktionen är dold. Därefter startades den signerade appen via skrivbordsaliaset och kontrollerades på 3031 och 3033 med de installerade modellerna.

| Område | Resultat |
| --- | --- |
| Lokal start | Appens signatur, skrivbordsalias och Dock-mål kontrollerades. Samma Node-process svarade med samma bygg-id och arkivstöd på 3031 och 3033. Tio lokala adresser svarade med HTTP 200. |
| Arbete utan nät | En tom Chrome-profil med externa anrop blockerade öppnade startsida, Studio 3, verktygssökning, 3D, inspiration och profilflytt. Inga externa förfrågningar eller sidfel registrerades i detta prov. |
| Lokal AI | Ett svenskt önskemål om ett glesare mönster gav rätt kommando. En begäran om sol och vågor gav tre redigerbara delar. I Chrome skapades och godkändes sex nya lager på två byxben. Draw Things gav en bild på 768 × 768 bildpunkter. Bildtolkningen identifierade en vit cirkel på mörkblå bakgrund. |
| Redigerbar provfil | Exemplet Gyllene sol sparades, öppnades igen och hämtades som projektfil. Alla tio lager och plagginställningar var identiska efter omläsning. 3D-vyn visade 1 658 stenar. En PNG exporterades. |
| Porträtt | Den oberoende granskningen körde 108 syntetiska fall med totalt 11 552 stenar utan kollisioner eller överskriden stengräns. Vid prov på en detaljrik bild med SS6 gav 210 mm bredd 1 789 stenar och 275 mm gav 3 035 utan tak. Utfallet är bildberoende. |
| Inspiration och manuell design | En lokal bild med 168 punkter i sex ringar identifierades och kunde jämföras med en spiral. Verktygssökningen hittade bland annat sömverktyget med Crystal dold. En blommandala med sju kronblad gav 14 redigerbara lager i det provade spegelparet. |
| Plagg | Katalogen har 47 modeller inklusive accessoarer. Rotation, sidbyte, material, ljus, PNG, egna foton och reservläget utan WebGL har kontrollerats. En jämförelse i två skalor användes för att justera tvätten i denim. |
| Äldre projekt | Vid omtest av 360 rotationer efter korrigering av en lodrät rad var största uppmätta avvikelsen 0 mm i detta prov. Båda sidorna i en äldre fil öppnades som en egen kopia. |
| Återställning | Simulerade klockslag, misslyckad lagring, saknade och skadade kopior, två projekt med olika kopieringsstatus och öppning av en fristående kopia provades på testdata. |

## Oberoende granskning och rättningar

Tre agenter granskade andra delar av lösningen än sina egna. En separat omgranskning av projektbyte, import, arkiv och startappen följdes av ytterligare regressionstest.

- En osparad ändring spärrar byte av projekt om skrivningen misslyckas. Projektet går fortfarande att hämta. Skadade utkast hindrar inte att ett annat projekt öppnas.
- Två flikar kan inte tyst radera en ändrad inspirationsbild eller duplicera samma pin. En omdöpt eller raderad tavla lämnar inte kvar en gammal källa för ny import.
- En lyckad kopia av projekt B kunde tidigare få statusen att växla till Aktiv trots att projekt A saknades. Felet reproducerades i Chrome. Omtestet bekräftade att en fullständig kontroll nu krävs för att släcka varningen.
- Vid en omöjlig placering anger Crystal vilken yta som saknas och föreslår en annan plats. Båda begärda sidor kontrolleras före generering. Felprovet med bröstplacering på jeans bevarade användarens text och startade ingen modell.

## Avgränsningar

Webbläsartester använder både kontrollerade modellsvar och separata körningar med riktiga lokala modeller. AI-förslag varierar mellan körningar. Procenttalen i bildjämförelsen gäller ett urval av linjer och öppningar. Små drag kan försvinna vid begränsad bredd eller få stenar.

Dagskopiorna ligger på samma Mac. Tidpunkterna provades med simulerad klocka. Kopiorna kräver att appen körs eller startas igen. Projekt och Crystal-historik ligger kvar per adress och webbläsarprofil. Pinterest kräver egna bildfiler för lokal analys. Flera plagg delar grundsnitt och materialbilder. Egna foton använder beräknat djup. Passform, hålmått och material måste kontrolleras mot det verkliga plagget och en fysisk provskärning.

Den här kontrollen omfattar den lokala installationen. Offentlig driftsättning och fysisk provskärning ingår inte.
