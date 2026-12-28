# Studio 3 · Oberoende granskning av etapp 11–18

28 december 2026. Granskningen gäller arbetskopian ovanpå `84273760fdb42a148573504de195add3456a48a6`, inklusive nya filer. Utvecklarna rättade fel under arbetet. Granskaren ändrade ingen projektkod. Resultaten nedan gäller de senaste omproven av respektive del.

**De fem ursprungliga reproduktionsproven klarades efter rättningarna.** De extra proven fångade bland annat ett ord på fel ficka och 190 stenar trots ett tak på 100. Båda problemen rättades och omprovades. Alla 51 användningsfall har ett spårbart delprov. Det återstår att följa varje tillämpligt fall hela vägen genom båda gränssnitten till återöppnad fil.

## Vad som kördes

- **1 168 av 1 168 Vitest-prov i 144 filer** för Studio 3 och Papercrafts överlämning. Den körningen använde `vitest run --no-cache --maxWorkers=2 tests/studio3 tests/papercraftStudio3`. Efter den senaste ändringen av namntolkningen klarades dessutom ett omprov av 60 tester i sex filer för Crystal, placering, granskning och skärprofil.
- **65 av 65 webbläsarprov** i isolerade Chrome-profiler mot den lokala utvecklingsservern på port 3078, utan automatiska omförsök. Urvalet omfattade Studio 3, Crystal, bildverktyg, text och produktion. **25 av dessa 65** kördes dessutom med inställningen `studio3.showCrystal=false`. Alla 25 passerade. De ingår i den första gruppen och redovisas separat som omprov.
- Egna prov läste tillbaka projekt via JSON och jämförde manuella inställningar med direktkommandon. I 17 jämförelser av fyllning, spegling, färger och punktredigering överensstämde både återlästa stenlistor och hela uppsättningen produktionsfiler. Dessa prov använde arbetsfunktionerna direkt. De mäter geometri och export, inte antal klick.
- Två webbläsarprov för Mac-arkivet kontrollerar på port 3078 endast att Mac-panelen är dold. Mac-kopieringen provades därför separat med simulerad lagring. Webbarkivets `studio3PrivateCopies.spec.ts` stannade vid en saknad panel på utvecklingsservern. Det kräver Worker och separat testdatabas och ingår inte i de 65.
- Granskarens egna prov av bild-, språk- och syntolkning hade avstängda modeller eller kontrollerade testsvar. Ingen betald tjänst eller produktionsmiljö användes. I ett separat lokalt anropsprov från utvecklarna gick det att läsa en 768 × 768-bild. En begäran om röd färg gav hjälpsvar. Verklig modellkvalitet, läsprov med människor, mått på inköpta plagg, provskärning, borstning, lyft och pressning återstår.

## Resultat för F01–F15

| Fynd | Kontrollerat resultat |
|---|---|
| F01 Familj | CrystalParity jämförde tolv familjer i SS6, SS8, SS10 och SS12 med manuella projekt efter omläsning, vid giltiga bredder. Svala, Habibi, guld, SS6 och 160 mm gav 121 stenar. Fabeltext efter färg och två alternativa familjer kräver nu val. Se tilläggsprovet med färgord i namnet nedan. |
| F02 Läsordning | Exakt samma 288 indata som i den första granskningen. Tidigare stoppades 144 och 67 bytte ordning. Nu stoppades 211. De 77 tidigare korrekta paren behöll exakt samma horisontella utsträckning per tecken. Inga omkastningar. Även en ny serie med 288 prov gav noll omkastningar. |
| F03 Fickor | Hjärtan på raka jeans XL bak, 60 mm, både ett och två steg. 82 hål i SS10 och 112 i SS6 efter 5 mm upp. Inget hål gick utanför beräknade fickor, inklusive radie. Automatisk, vänster och höger zon provades. Även enskilda fickor verifierades separat nedan. |
| F04 Grupp | T-shirt M till T-shirt XL och hoodie M. Alla tre överföringssätt behöll 35,00 mm i sidled och 0,00 mm i höjd efter omläsning. Separata prov omfattade låsta, dolda och speglade lager. |
| F05 Skäryta | 360 mm mellan yttersta centrum gav 20 + 21 hål på den lilla mattan, 183,54 och 192,54 mm höga ark. Stor matta gav 41 på 372,54 mm. Återmonterade centrum inom 0,01 mm. Ogiltig matta, provdiameter och kollision gav inga filer. |
| F06 Utkast | Habibi och Nova följde med mellan Text, Strasstypsnitt och Rita i Chrome med dold Crystal. |
| F07 Åtkomst | Förhandsord och placeringsknapp syntes vid 1366 × 768. Knappen syntes efter växling till 390 × 844. Stilorden visas nu före AI-knappen när Crystal skickar med en stil. Verklig 200 % webbläsarzoom återstår. |
| F08 Fokus och sök | Escape återgav öppnaren fokus. ToolFinder klarade omproven. Kompletterande sökunderlag visar träff även för handstil, gothic, fonter, egna bokstäver, krök text, mönster runt hals och minsta bredd. |
| F09 Ny hämtning | Chrome avbröt hämtning av Archivo Black. Ett nytt försök med samma ord begärde fonten igen och fungerade utan omladdning med dold Crystal. |
| F10 Flikar | ProfilePanel och ett separat tvåfliksprov från utvecklarna. Första försöket stoppades utan hämtning när flik B ändrade en revision och lade till ett projekt. Nytt urval gav tre projekt inklusive det nya samt den ändrade källan med tre lager. |
| F11 Arkiv | Egen simulering av profilimport, kopieringskö och arkivpanel. Vid 5 lokala projekt och 3 kvitterade stod Kopierar. Aktiv visades vid 5 av 5. Avvisad sjätte kopia gav Kontrollera och 5 av 6. Omstart av komponenten gav 6 av 6. Verklig Mac-återstart kvarstår. |
| F12 Filgräns | Utvecklarnas tvåfliksprov stoppade ett för långt namn, behöll originalnamnet och hämtade 24 999 961 byte efter förkortning. I eget Chrome-prov med 36 Å blev en hämtad fil på exakt 25 000 000 byte identisk byte för byte. Den öppnades igen med fyra lager. 25 000 001 byte avvisades och det öppna projektet var kvar. |
| F13 Prickar | Nio syntetiska varianter × åtta känsligheter × tre bakgrunder. För varje motiv fanns ett läge med 100 unika centrum inom en bildpunkt och noll extra. Tom bild förblev tom. Även sex texturer med pålagda punkter klarade kontrollen. |
| F14 Språk | Hallonfärg bevarade lägen och antal. Oklar flytt gav följdfråga. Plommonfärg vid nytt ord gav färgval med ord, källa och bredd bevarade. Komponentprov med båda kommandoknapparna gjorde inga modellförfrågningar. |
| F15 Jämförelse | Tolv stilar hade gemensam grundskala. Breddgränsen 120 mm kontrollerades och Bubbel spärrades vid tak 100. Separat kontroll av parbudget nedan. |

## Fördjupade omprov

**Familjenamn.** Samtliga 85 katalogposter prövades i direktkommandots namntolkning. De 34 med unikt namn valde rätt källa. 51 poster med delat namn krävde val. Det är ett språkprov, utan test av varje familjs teckentäckning. Före sista rättningen gav ett kompletterande prov på hoodie XL bak med `Skriv ”Habibi” med Blackletter i guld 160 mm SS6` Archivo Black, 248 stenar och fyra filer utan spärr. Även GoldScript, Svalaguld och Black Ops One gav samma utfall. Svala Pro valde Svala utan att fråga. Vid omprov efter rättningen avvisades alla fem okända namn. Svala utan tillägg gav fortfarande 121 stenar. Även Fabeltext, Bubbel Thin och Svala ny version avvisades, medan Old English och Svala eller Dagg gav följdfrågor. Även `Svala 2`, som tidigare tolkades som Svala, stoppades i det sista omprovet.

**Placering och export.** `Skriv ”Habibi” med Signatur på höger bakficka i guld 100 mm SS6 max 100` gav först vänster ficka. Efter ändringen gav vänster och höger x = −121,2675 respektive +121,2675 mm. Fyra uttryck för sida med tre möjliga zonval gav tolv omprov på raka jeans XL bak. Även motstridigt zonval fungerade. Varje ord gav 95 stenar med samma färg, SS, diameter, lägen och produktionsfiler som den manuella vägen efter omläsning. Alla 1 140 exporterade cirklar kunde matchas en till en. Största centrumavvikelse var under 0,000001 mm. Samtliga tolv försök vid 134 mm stoppades för överskriden ficka.

**Stentak.** Båda bakfickorna gav 190 stenar. Före ändringen godkändes de med tak 100. Efter rättning stoppade både förslag och produktionskontroll ett tak på 100 eller 189. Inga skärfiler skapades, även efter omläsning. Tak 190 och 200 gav giltiga produktionspaket.

**Gränssnitt.** Två tidigare underkända webbläsarprov klarade omprov. Stilorden gick att kontrollera före generering och stilminnet kunde glömmas efter omladdning. Produktionsprovet uppdaterades för den delade profilen. Provdiameter 2,49 mm låg kvar när export öppnades igen i samma projekt. Den var avmarkerad i nästa projekt och lagersaldot 900 bevarades.

## De 51 användningsfallen

H betyder ett webbläsarprov med uttryckligen dold Crystal. B betyder ett webbläsarprov utan det villkoret. V betyder att en funktion eller komponent provades direkt. S anger simulerat modellsvar. G betyder att provet gäller det gemensamma verktyget och saknar ett separat prov genom Crystal. Där inget sägs om omläsning är den inte styrkt för hela fallet.

I tabellen används korta filnamn. Exempelvis avser PhysicalRegistration filen `tests/studio3PhysicalRegistration.test.ts`, Typography avser `e2e/studio3Typography.spec.ts` och namn med liten begynnelsebokstav avser motsvarande fil i `e2e`. Egna jämförelser nedan använder ett återläst projekt i båda vägarna.

| Nr och mål | Manuell väg | Crystal | Belägg och avgränsning |
|---|---|---|---|
| 01 Foto | H | G | imageDetail provade bildtröskel, böjning och detaljval på syntetisk bild. |
| 02 Ögon och linjer | H V | V | ImageDetail och CrystalEyes lokaliserade ögon och skyddade områden. Omläst teckning återstår. |
| 03 Prickmall | H V | G | studio3 och DotRoundTrip. 378 centrum med färg och storlek genom omläsning och produktion. |
| 04 Låg upplösning | H S | G | imageDetail och ideasNext. Lokal förstärkning, varning för AI-tolkning och återgång till original. |
| 05 Bakgrund | V | G | ImageDetail provade båda polariteter och genomskinliga kanter. |
| 06 Logotyp | H V | G | imageDetail och PortraitStudy. Synliga öppningar och detaljläge, mänsklig läsbarhet kvar. |
| 07 Perspektiv | H V | G | ideasPlus och IdeasPlusPerspective. Fyra hörn och korrigerad kopia. |
| 08 Fri idé | H S | B S | ideasNext, studio3 och crystalFree. Fri prompt och avstängd generering utan modell. |
| 09 Verktygsval | H | V | Release, ToolFinder och CrystalCases. Sökning och hjälp för vanliga uppgifter. |
| 10 Redigerbart exempel | V | B | IdeasPlusPanel och crystal. Ändringsbart exempel, teknikexempel återöppnat. |
| 11 Gemensam stil | H S | B S | ideasNext och crystalDesign. Val av bilder, stilord, glömd stil och omladdning. |
| 12 Fäst variant | H S | G | ideasNext återställde fäst val och två tidigare referenser med simulerad modell. |
| 13 Två referenser | H S | G | ideasNext och ideasPlus. Gemensam styrbild och separata redigerbara lager även offline. |
| 14 Utan dekor | H V | V | ideasNext och IdeasNextPanel. Fri bild utan tidigare stil. CrystalCases kontrollerade dekorbyte. |
| 15 Exakt Habibi | H V | V | Typography, CrystalParity och eget prov. Signatur och Svala återlästa. |
| 16 Mjuk stil | H V | V | lettering, SixteenFaces, DisplaySize och CrystalParity. Läsprov kvar. |
| 17 Namn och symbol | V | V | Eget prov gav 95 + 41 stenar på varsin ficka och identiska filer efter 5 mm flytt och omläsning. Avsiktlig överlappning gav noll filer. |
| 18 Foto till typsnitt | H V | G | lettering, LetteringMatch och SixteenPhoto. Okänd stil, veck, reflex, låg kontrast och beskärning gav osäker matchning på syntetiska prov. Egna foton kvar. |
| 19 Arabiskt namn | V | B | ArabicLayer och crystal. Tajawal, omläsning och skyddade prickar. |
| 20 Textbana | H | B | lettering redigerade ordet efter omläsning. crystalCompanion gav vägledning. |
| 21 Namnserie | H V | G | productionPlus och ProductionNames. 25 namn och en öppnad kopia. |
| 22 Bakfickor | V | V | CrystalParity och egna omprov. Par, enskild höger och vänster, avsiktligt fel zon och överbredd. |
| 23 Slinga på ben | H V | V | studio3 provade ritläge. Engine och CrystalLooks provade linje respektive benpar. |
| 24 All-over | H V | G | Transfer och GroundCalibrated. Skydd bevarat efter omläsning. |
| 25 Bröstmärke | V | B | FifteenPreview provade nio hål på var och en av 4 727 zoner. Release avvisade bröst på jeans. |
| 26 Båda sidor | H V | V | Manual, Production och CrystalLooks. Kontroll även av sidan som inte visas. |
| 27 Kollektion | H V | G | Transfer och PhysicalRegistration. Redigerbara kopior, stopp och gruppmått. |
| 28 Eget foto | H V | G | Transfer och OwnGarments. Kalibrering på en sida och sparning. |
| 29 Detaljprioritet | H | V | imageDetail och CrystalEyes. Lokala områden och stentak. |
| 30 Lasso | V | B V | Eget prov av 50 % glesning i en region av ett par. 16 blev 12 och lägen utanför bevarades. |
| 31 Granskning | V | B S | ManualReview hittade fel på båda sidor. crystalDesign visade och ångrade råd. Stilanalyser med verklig modell kvar. |
| 32 Mönsterfyllning | V | V | Eget prov på samma 90 mm cirkel gav 375 i ringar, 259 i spiral, 404 formföljande och 437 tätt lagda. |
| 33 Spegling | V | V | Eget prov på Midnight Denim med stjärndekor. Spegelvändning gav 512 stenar, borttaget par 301. |
| 34 Dekor och lås | V | V | Eget prov bytte stjärnor mot hjärtan. Det låsta grannlagret var oförändrat. |
| 35 Toning | V | V | Eget prov gav uppåt 172, nedåt 175 och från mitten 101. |
| 36 Ströstenar | V | V | Rensning av ett par gav 14 av 16 stenar på samma lägen. Ångra återställde originalet. |
| 37 Fem alternativ | V | B | ManualReview jämförde ett valt lager. crystalDesign och CrystalLooks provade även hela plagg. |
| 38 Bildbredd | H V | G | imageDetail och IdeasPlusPerspective. Utsnitt, verkliga mått och steg. |
| 39 SS6 mot SS10 | V | B V | Eget prov gav 669 respektive 375 stenar i samma cirkel. ManualReview stoppade för tät ändring av fasta lägen. |
| 40 Stentak | H V | V | Typography och eget prov. Ett par med tak 10 gav 10. Namnparet med 190 stoppades vid 189. |
| 41 Blandade SS | V | V | Eget prov av luckfyllning gav 241 SS10 och 248 SS6 på skilda ark. |
| 42 Färg och SS | V | V | Eget prov av två färger gav 138 rosa SS8 och 299 guld SS10. Även två färger inom SS6 provades. |
| 43 HTV | H V | G | Htv och HtvRefresh. Ny källfärg, avbryt, godkänn, Kombinera och ZIP. Ångra och omläsning i funktionsprov. |
| 44 Stora ark | V | G | PhysicalRegistration återmonterade 20 + 21 respektive 41 cirklar. |
| 45 Order | H V | G | ProductionMaterials och productionPlus. 214 planerade och 216 uttagna i funktionsprov. Saldo kvar vid omprov. |
| 46 Export | H V | G | Production och PhysicalRegistration. Stopp vid ogiltig geometri, provmått per projekt. Fysisk kontroll kvar. |
| 47 Profil | H V | G | Transfer och ProfilePanel. Aktuellt projekt kvar efter import, ändring i annan flik upptäckt. |
| 48 Inspiration | H B | G | Release, ideasPlus och Sources. Favorit, återöppning och två flikar. |
| 49 Foto och 3D | H V | G | Manual och FifteenPreview. Rotation, tyg, PNG, frånvaro av WebGL och oförändrad SVG. |
| 50 Återställning | H B | B | Manual, Release och crystal. Grupp och äldre fil öppnades. Egen JSON-fil återläst vid 25 MB. Webbarkivet kräver separat kontroll. |
| 51 Lokalt arbete | H | B S | Manual, Typography, crystal och crystalFree. Direkta funktioner utan modell och kontrollerade modellsvar. Verklig modell kvar. |

## Kompletterande prov efter granskningen

28 december 2026. Den oberoende granskarens resultat ovan är bevarade. Följande kompletteringar skiljer på webbläsarprov i en testmiljö, prov på Mac och kontroller av exporterade filer.

### Fördjupning i etapp 16

- En separat typografigranskare jämförde tecknens relativa stenlägen i de sex nya familjerna. Samtliga 80 grundtecken hade olika form inom varje familj och SS, totalt 1 920 prov i normalhöjd. Ett eget tecken för hjärta kan skrivas in. Ingen dekor läggs runt ordet automatiskt.
- Av 728 jämförelser av åäö mot ÅÄÖ och abi mot ABI gav 672 två mätbara ord. De 340 fallen med identiska lägen informerade om versaler. I 56 fall visade verktyget vilka tecken källan saknade.
- Katalogen innehöll 85 källor med 364 kombinationer av källa och SS. Samtliga klarade sitt eget provord. Av 2 528 prov totalt kunde 202 ord inte bildas eftersom tecken saknades. Tidigare mått och antal i de 2 368 äldre försöken ändrades inte. Small Line i SS10 gav Habibi bredderna 94,90 mm i Studio 2, 93,07 mm som schablon och 122,58 mm i fontkällan. En ficka på 120 mm rymmer två av dessa.
- **F07.** Chrome med 200 % webbläsarzoom gav 683 × 384 logiska pixlar. Jämförelsen rymdes på skärmen. Efter Escape fick öppnaren fokus. Efter nytt val och rullning till placeringsknappen visade Signatur SS10 ordet Habibi med 95 stenar och 113,9 × 39,9 mm. Crystal var dold. I den andra kontrollen gav Läktare SS10 med 08 totalt 149 stenar fördelade på 64 och 85, med två färger i miniatyren.
- Den fristående provsidan använder den lokala textmotorn. Den visar ord på tre underlag och innehåller ett läsprov med 20 ord per stil. Den som bedömer formerna får visa facit efteråt.

### Kontroll av hela schablonpaketet

| Höjd och sats | Kort | SVG-ark | Hål |
|---|---:|---:|---:|
| Normal, tolv grundalfabet | 3 840 | 288 | 171 208 |
| Stor, tolv grundalfabet | 3 840 | 1 036 | 424 221 |
| Normal, grekiska och kyrilliska i Dagg | 572 | 23 | 8 376 |
| Stor, grekiska och kyrilliska i Dagg | 572 | 50 | 16 440 |
| Totalt | 8 824 | 1 397 | 620 245 |

Alla 112 redigerbara underlag lästes från den sammanlagda ZIP-filen. En separat XML-kontroll jämförde mått i mm, ramar, tecken, antal, håldiametrar och varje cirkels centrum med underlagen. Ingen cirkel överlappade en annan. Minsta uppmätta fria avstånd mellan hål i filerna var cirka 0,579 mm för SS6, 0,619 mm för SS8 och SS10 och 0,659 mm för SS12. Det är digitala avstånd i de levererade arken. Kontrollera materialet och särskilt det preliminära hålmåttet för SS12 vid fysisk provskärning.

### Hela programmet och den lokala appen

- TypeScript och ESLint passerade. I hela Vitest-sviten passerade 5 873 prov i 484 filer. 53 villkorade prov hoppades över. Alla 196 webbläsarprov passerade i Chrome utan omförsök mot den lokala Worker-miljön med separat D1. Det omfattade också återställning från webbarkivet i fall 50. De senare justeringarna i namntolkning och typografi kontrollerades separat i den installerade appen.
- Den installerade Mac-versionen `IPuFh0dARdmWVflln-V0N` klarade 15 av 15 webbläsarprov för manuell design, 3D, återställning och typografi. Mac-arkivet provades i avskilda testkataloger. Återstart av hela datorn med användarens arkiv ingick inte.
- **Fall 08, 12, 31 och 51.** I ett nytt lokalt projekt hanterade Crystal en exakt färgändring direkt. En friare fråga till Ollama om ett luftigare resultat gav ett förslag på 306 i stället för 382 stenar. Draw Things genererade en tulpan. Efter granskning lades 203 SS6-stenar på 77,92 × 79,2 mm i ett eget lager. En av sex uppmätta öppningar var smalare än ett stensteg. Den lokala bildmodellen analyserade även jeansmotivet och ett eget typografiprov. Webbläsaren gjorde inga externa anrop i dessa prov. Ingen betald modell användes. Proven styrker att flödet fungerar. Ett enstaka stilomdöme kan fortfarande vara missvisande.
- **Fall 43.** Den oberoende granskaren gjorde ett extra Chrome-prov med dold Crystal och ändrade provkällor i en andra flik. Ångra återställde originalet och exportspärren även efter återöppning. Gör om återställde det uppdaterade projektet. Både äldre och saknad källa spärrade export. Frigör behöll lagren, kunde ångras och gav efter ny öppning rätt röd, speglad vinylfil i ZIP.

### Vad dessa prov lämnar öppet

Alla 51 fall finns i tabellen med angivna testnivåer. Ett komplett prov genom varje tillämpligt gränssnitt, inklusive återöppning, saknas för flera fall. Fem personers läsprov, egna textilbilder med veck och reflexer, kontroll på uppmätta plagg och fysisk skärning, borstning, lyft och pressning återstår. De befintliga 3D-modellerna validerades utan fel. Huvtröjan har fortfarande fem varningar i källfilen enligt [beslut 0218](decisions/0218-studio3-narbild-och-projektion.md). Den här omgången innebär ingen driftsättning av webbtjänsten.
