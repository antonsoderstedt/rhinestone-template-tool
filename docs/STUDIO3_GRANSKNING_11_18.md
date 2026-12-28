# Studio 3 · Oberoende granskning inför etapp 11–18

28 december 2026 · Granskad revision `84273760fdb42a148573504de195add3456a48a6` · [Åtgärdsplan](STUDIO3_PLAN_11_18.md) · [Privat lansering](decisions/0213-studio3-privat-lansering.md)

**Bedömning.** Studion gick att använda både manuellt och via Crystal. Fem prov visade att ett godkänt förslag eller ark kan avvika från det avsedda resultatet. Prioritera dessa före en ny produktionsleverans. Det mest angelägna för text är att rätt familj och läsordning följer med från första inmatning till sista hål. Utveckla nya bokstavsformer parallellt i separata prov.

Detta är utgångsläget före ändringarna. [Resultat efter rättningarna](STUDIO3_OMPROV_11_18.md) redovisar omprov och avgränsningar. Testerna ändrade varken produktionskod eller beslutet att erbjuda studion privat.

## Fem fel som kan ändra ett arbete

P1 betyder att form, ordning, placering eller skärbar yta kan bli fel utan tillräcklig varning. Prioriteringen är vår bedömning av konsekvensen. Proven mäter inte hur ofta felen uppstår.

### F01 · Crystal tappar namngivna strasstypsnitt

- **Upprepa** i ett nytt projekt med `Skriv ”Habibi” med Svala i guld 160 mm SS6`. Godkänn i testprojektet, spara, läs familj och räkna stenar. Byt Svala mot Dagg, Arena, Bubbel, Silke och Eko, en i taget.
- Alla sex kommandona gav byteidentiska filer med Archivo Black. Guld, ord, bredd och SS stämde. Förslaget visade ingen ersättning. I det manuella Svala-provet med 160 mm bredd låg 121 stenar i ett redigerbart alfabetlager. Crystal gav 248 stenar i vanlig text. Kommandot gick direkt till textverktyget utan modellanrop.
- **Tills vidare** väljer du **Text → Strasstypsnitt** och bekräftar familjen där.
- **Spår i koden** finns i [direktkommandot](../app/studio3/crystal/commands.ts) kring rad 141, [Crystal](../app/studio3/crystal/Crystal.tsx) kring 218, [förslaget](../app/studio3/crystal/propose.ts) kring 244 och [textens standardvärde](../app/studio3/lettering.ts) kring 46. Rätta först i 11. Prova sedan varje familj i 13 och 16.

### F02 · En bokstav kan hoppa förbi föregående

- I **Text → Strasstypsnitt → Dagg** med SS6, skriv **Li** och välj −45 mm för paret L/i. Förhandsbilden blir **iL**, fältet står kvar på **Li** och knappen för placering är aktiv.
- I 288 avsiktliga gränsprov stoppades 144 fall. I 67 fall passerade bokstav två hela den första. Ett kollisionsfritt resultat kan alltså ha fel läsordning. Skrivstil behöver fortfarande tillåta utstickande slingor.
- **Tills vidare** behåll grundavståndet vid osäkerhet och läs hela ordet visuellt. Se [parreglaget](../app/studio3/alphabets/AlphabetPanel.tsx) 140–175 och [justering av ord](../src/lib/rhinestone-engine/studio3/alphabet.ts) 510–546. Etapp 11 och 16.

### F03 · Ett spegelpar kan hamna utanför fickorna

Provet avser raka jeans XL, bak, uppskattade fickzoner. Använd två 60 mm hjärtan, guld och SS10. Mät från yttersta hålkant till yttersta hålkant efter återläsning.

| Väg | Antal hål | Bredd | Hål delvis eller helt utanför |
|---|---:|---:|---:|
| Former → Hjärta → Spegelpar, Crystal dold | 82 | 302,50 mm | 0 |
| Crystal i ett steg med automatisk eller vänster zon | 82 | 372,50 mm | 14 |
| Crystal i två steg | 82 | 302,50 mm | 0 |

- `Lägg till ett hjärta på båda fickorna, 60 mm brett med SS10 i guld` försköt varje sida 35 mm utåt utan varning. Tolv centrum låg utanför. Två ytterligare hål gick över kanten. Med höger zon blev förskjutningen inåt. Rosa, SS6 och 5 mm upp gav 112 stenar på båda vägarna men behöll felet.
- **Tills vidare** gör först `Lägg till ett hjärta, 60 mm brett med SS10 i guld` och sedan `Gör ett spegelpar`. Alla 82 centrum matchade den manuella vägen. Kontrollera även fickans verkliga mått.
- [Placering i förslaget](../app/studio3/crystal/propose.ts) 155–158 och 206–213 lägger på halva bredden plus 5 mm vid en zon som redan har ett centrum. Etapp 11, 13 och 15.

### F04 · Grupperad vinyl och strass kan glida isär

- Placera en 20 mm strasskvadrat vid (−90, 220) och en lika stor vinylkvadrat vid (−55, 220) på T-shirt M fram. Gruppera. Använd **Kollektion → Följ fickor och motsvarande zoner**. Läs tillbaka gruppens geometri i den nya produktionsplanen.
- Inbördes avstånd i x och y var från början 35 och 0 mm. På hoodie M blev det 60,46 och −39,80 mm, på T-shirt XL 52,49 och 5,90 mm. Gruppen behöll namnet och klarade skärkontrollen. Provet kördes direkt mot funktionerna för kollektion och produktion.
- **Tills vidare** gav **Exakt placering** rätt 35 och 0 mm på hoodie M. Kontrollera sedan hela gruppen på det nya plagget. [Kollektion](../app/studio3/production/collection.ts) 18–40 fördelar lager på zoner var för sig. Kontrollera även [vanligt plaggbyte](../app/studio3/project.ts) 297–307 i nästa prov. Etapp 11, 15 och 17.

### F05 · Passning och Skärark kan välja olika skäryta

- Lägg en 360 mm hög rad med 41 SS6 och en vinylkvadrat på en oversize-T-shirt XL. Välj 29 × 29 cm i **Skärark**. Flocken delades i två ark med höjder 183,54 och 192,54 mm. **Passning** gav ett enda ark på 372,54 mm utan invändning.
- **Tills vidare** kontrollera Passnings faktiska yttermått mot mattan. Arket ryms på den större ytan. Behåll skala 100 % och håll registreringen mellan materialen intakt.
- [Passningspaketet](../app/studio3/registration/kit.ts) 181–184 antar 590 mm. [Passningsvyn](../app/studio3/registration/Results.tsx) 91–95, 137–159 och [mattvalet](../app/studio3/production/Mat.tsx) 51–58 har separata val. Etapp 11 och 17.

## Övriga observationer

P2 omfattar återställbara fel, otydligheter och risker med en manuell väg runt problemet. En enstaka modelltolkning behöver fler prov innan den går att generalisera.

| ID | Utfall och begränsning | Nästa kontroll | Etapp |
|---|---|---|---|
| F06 | Vid byte från Text till Strasstypsnitt ersattes ett osparat Habibi med Åsa. Nova försvann också efter en tur till Rita. Redan placerade lager ingick inte i felet. | Behåll utkast, källtyp, val och varning för saknade tecken. [Studio](../app/studio3/Studio.tsx) 864, 971 och AlphabetPanel 36. | 11 |
| F07 | Första provet av Dagg började vid y 886 på 1366 × 768 och y 871 på 390 × 844. Lägg ordet på plagget började vid y 2667 respektive 2807. AI-bildens startknapp låg vid y 886 före inmatning. | Visa exempel och nästa relevanta steg tidigt. Prova små fönster, tangentbord och faktisk zoom. | 11 |
| F08 | Escape i Jämför stort lämnade fokus på sidans body även vid öppning med tangentbord. Hitta verktyg gav träff för 12 av 19 provfraser. | Återför fokus till öppnaren. Prova handstil, gothic, fonter, egna bokstäver, krök text, mönster runt hals och minsta bredd. Visa bara funktioner som finns. | 11 |
| F09 | Efter ett framkallat avbrott vid läsning av Archivo Black misslyckades två försök i båda lägena utan ny hämtning. Omladdning hjälpte. | [Laddaren](../src/lib/rhinestone-engine/textOutline/fontLoader.ts) 120–132 behöver kunna försöka igen med bevarat ord. | 11 |
| F10 | Efter Välj alla i flik A ändrades ett projekt från fyra till tre lager och ett nytt skapades i B. Flytta profil i A bekräftade en gammal fil utan nytillskottet. Båda originalen fanns kvar. | Läs om listan före export, visa ändrade revisioner. Öppna tills vidare urvalet på nytt. [Profil](../app/studio3/profile/PortableProfile.tsx) 93–129, 167–172. | 11 |
| F11 | Två importerade projekt gav fem i webbläsaren och tre i ett simulerat arkiv efter 1,2 s trots aktiv status. Efter omladdning fanns alla fem där. | Skilj aktiverad kopiering från bekräftad revision. Prova avbrott och återstart efter [import](../app/studio3/profile/transfer.ts). | 11, 17 |
| F12 | Ett syntetiskt projekt på 24 999 960 byte, omdöpt till 36 Å, exporterades med 25 000 031 byte. Det gick inte att läsa tillbaka över gränsen 25 000 000. | Kontrollera faktiska UTF-8-byte i båda riktningar. Erbjud kortare namn och behåll originalet. [Projektläsare](../app/studio3/project.ts) 322–338. | 11 |
| F13 | I en serie om nio syntetiska prickbilder och åtta känsligheter gav en vit ram på svart 0 av 100 vid samtliga värden. Ojämnt ljus gav 96 vid 50 och 100 vid 20. Ett blekt motiv gav 0 vid 50 och 100 vid 80. Svartvita kontroller gav 100. | Jämför utsnitt och lokal bakgrund i [prickanalysen](../src/lib/rhinestone-engine/studio3/dotPattern.ts). Mät missade och tillagda punkter var för sig. | 12 |
| F14 | ”Båda bakfickorna” gav ett hjärta med 41 stenar. Lokal modell gav allmän hjälp vid ”en liten bit” och toning vid önskad hallonfärg. Det senare förslaget behöll guld och ändrade 82 till 118 stenar i testprojektet. | Ange antal, sida och vad som ändras. Fråga om oklar nyans eller längd. [Språkregler](../app/studio3/crystal/commands.ts) 249 och [modellval](../app/studio3/crystal/Crystal.tsx) 229–253. | 13 |
| F15 | Jämförelserutor har egen förstoring. Med tak 100 kunde Bubbel på 452 stenar väljas i SS6. Placering spärrades korrekt senare. | Jämför i gemensam skala och visa redan där överskriden budget och fysisk bredd. [Jämförelse](../app/studio3/alphabets/AlphabetCompare.tsx). | 11, 16 |

## Typografi och schabloner

**Hela katalogen.** I den lokala arbetsgången [planLetters](../app/studio3/alphabets/build.ts) prövades 79 katalogposter med sina angivna provord i varje stödd storlek. Samtliga 340 kombinationer kunde läsas. De använde 41 lokala resurser. Vi prövade även Habibi, HABIBI, Åsa, ÅÄÖ, LILLY och 08 för varje kombination. Detta mäter utläggning av hela ord vid grundavstånd. En post kan innehålla enbart siffror eller enbart versaler. Ett namn kan finnas i flera källor.

| SS10 vid grundavstånd | Gav punktbild av 79 poster | Ryms i bredd på 120 mm |
|---|---:|---:|
| Habibi | 65 | 5 |
| HABIBI | 75 | 4 |
| Åsa | 65 | 18 |
| ÅÄÖ | 75 | 13 |
| LILLY | 75 | 11 |
| 08 | 57 | 50 |

**Samma namn kan ge olika resultat.** För Habibi i SS10 fick Small Line från Studio 2:s schabloner 93,07 mm, samma namn bland Studio 2:s typsnitt 94,90 mm och den registrerade fonten 122,58 mm. Alla tre gav 67 stenar. Old English i fyra källor gav 454 stenar och bredd från 231,23 till 430,95 mm. Därför behöver användaren kunna jämföra källa och bredd innan ett byte. [Sök i alla alfabet](../app/studio3/alphabets/SourcePicker.tsx) söker redan över grupperna.

**Gemener i beställningar.** I 31 av de 65 SS10-poster som gav en punktbild för Habibi matchade alla centrum HABIBI vid jämförelse på fyra decimaler i mm. För de fem som ryms var det Small Line i båda äldre källorna och Studio Block. Dagg och Studio Mix gav annan punktbild för blandade tecken. [Äldre typsnitt](../app/studio3/alphabets/studioFonts.ts) kan använda en versal när en gemen saknas. Det är rimligt för versalstilar. Visa möjligheten före val, särskilt vid namnlistor.

**Hur mycket namn får plats på plagget?** Vid grundavstånd i SS10 mätte Habibi 97,6–219,1 mm beroende på stil. Bara Dagg rymdes inom 120 mm i de sex originalen. Övriga krävde minst 183,9 mm även vid föreslagen minimibredd. Börja därför med en ny liten skrivstil och visa alternativ för vald yta innan användaren väljer stil.

**Var bryts rytmen?** Vi mätte närmaste centrum i 3 364 gemenpar i Svala. Alla låg inom 1,5 normala steg. Bland 3 364 par med versal följd av gemen låg 1 276 över den gränsen. Måttet sorterar fram visuella prov. Separata versaler är tillåtna. I SS6 var avståndet mellan hålkanter 15,40 mm för Ja, 12,25 mm för No och 0,58 mm för mm. Dagg gav 9,57 mm för AV och 2,92 mm för HH. I Eko var det 18,18 mot 3,70 mm. Granska utvalda par i ord och på tyg innan grundvärden ändras.

**Varför skiljer sig ett ord och sex kort?** I 168 prov med sju texter, sex stilar och fyra SS var avståndet över de yttersta hålen 0,16–37,94 mm större när bokstavskort lades kant i kant. Älskling i Svala SS6 gick från 195,543 till 233,483 mm. Skillnaden följer bland annat av materialet runt ramarna. Behåll marginalen. Välj **Helt ord** för sammanhängande stil och visa monteringsbredden vid kortval.

**Vad håller digitalt?**

- 64 texter × 6 stilar × 4 SS gav 1 536 utfall. 1 368 gick att sätta. 168 stoppades som väntat när tecken saknades. Till exempel Zoë, José och Søren motiverar utökade tecken.
- 24 grunduppsättningar och åtta Dagg-tillägg omfattade 148 SVG-ark, 2 492 kort och 90 557 cirklar. Minsta uppmätta luft mellan hål var 0,579 mm mot profilens 0,508 mm. Minsta marginal till ram var 2,999 mm. Största arksida var 286,886 mm.
- En annan specialist läste in samma ark via **Färdig hålmall**. Alla 90 557 hål återfanns inom 0,00001 mm efter normalisering. De 2 492 ramarna utelämnades med besked enligt läsarens funktion. Ett redigerbart alfabetspaket är ett separat behov.

## Bredd, bevis och avgränsningar

Sex separata specialistgranskningar omfattade typografi, Crystal och text, manuell design jämförd med Crystal, motor och verkstad, projekt och återställning samt spårning av användningsfall. Sammanställningen kompletterades med egen kontroll av navigering, tillgänglighet, testsvit, nattkopia, hela alfabetkatalogen och referenser. Isolerade Chrome-profiler skyddade användarens projekt. Prov mot installerad Mac-version på port 3031 kompletterades av en tillfällig lokal webbversion med egen databas. Mac-paketet byggdes enligt det privata protokollet från `08612f4`. Git-jämförelsen mot `8427376` visar endast ändringar i webbläsartest, dokumentation och GitHub-flöde. Ingen ny driftsättning ingick.

| Område | Faktisk kontroll | Gräns för slutsatsen |
|---|---|---|
| Automatik | 987 av 987 Vitest-kontroller i 131 Studio 3-filer passerade. Projektets 22 av 22 Playwright-prov i sex Studio 3-filer passerade i Chrome, en körning utan omförsök. Bland annat bildpunkter, återöppning, ritverktyg, 3D, privat arkiv, inspiration, kollektion och projektöverföring. | Överlappande specialistkörningar ingår i Vitest-totalen. De nya avvikelserna behöver egna regressionstest. |
| [51 användningsfall](STUDIO3_USE_CASES.md) | Varje fall kopplades till arbetsgång, kod, kört delprov och nästa kontroll. 46 manuella vägar kunde spåras, ibland i förenklad form. Fall 08 och 12 kan nås med dold Crystal men kräver bildmodell för full funktion. 37 och 39 har delvis manuellt stöd. 31 gäller Crystals helhetsanalys. | Utvalda uppgifter kördes sida vid sida. Det återstår att köra alla tillämpliga fall från start till återöppnad fil i båda lägena. |
| Navigering | 19 verktygslänkar och startsidan med Crystal synlig respektive dold. 40 laddningar, vardera i 1366 × 768, 683 × 384 och 390 × 844. Inga ohanterade sidfel eller horisontellt dokumentöverflöde. Länk till dold Crystal öppnade Mina projekt. | Tre fönsterstorlekar simulerades. Det var inga fysiska mobilprov. |
| Tillgänglighet | axe hittade inga automatiska överträdelser i 21 skrivbordslägen med valda WCAG 2.0/2.1 A- och AA-regler. Tangentbordsprovet fann F08. | Skärmläsare, alla dialogtillstånd och verklig zoom återstår. Ingen certifiering. |
| Två arbetsvägar | På hoodie XL bak gav Habibi, Archivo Black, SS6, guld och 95 mm samma 61 stenar. Dubbelkontur och 5 mm upp gav 62 i båda. Ångra, gör om och omladdning höll. 702 konturpunkter matchade efter normalisering. | Första texten tog tre respektive sex handlingar i just detta prov. Manuell profil blockerade modeller. |
| Lokal AI | Tre verkliga tolkningsprov. Dubbelkontur lyckades. Oprecis förflyttning och hallonfärg gav F14. F01 gäller en separat, regelstyrd väg. | Litet stickprov av språk. Ingen generell träffsäkerhet, ingen ny kvalitetsbedömning av genererade foton eller extern betaltjänst. |
| Plagg och 3D | 252 kombinationer av modell och storlek, båda sidor. 4 727 zoncentrum rymde ett hål med provdiametrarna 2,54 och 5,283 mm. 10 av 47 basmodeller har fotounderlag. Sju varianter delar på två GLB-modeller. Jeans har beräknad tygform. Modellkontroll gav fem tidigare hoodievarningar och inga fel. | Ett centrum säger inget om ett helt motiv eller måtten på ett köpt plagg. |
| Export utan Crystal | Midnight Denim i 3D och fyra skärark gav 161 + 75 + 161 + 75 hål. Alla 472 motsvarade guiden i läge, storlek och färg. Största lägesfel högst 0,000002 mm. Två avsiktligt ogiltiga geometrier gav noll skärfiler. | Digital kontroll. Fysisk passning, provskärning, borstning, lyft och pressning utförs separat av användaren. |
| Projekt | Tvingat skrivfel spärrade byte och räddningsfilen behöll ändringen. Flikkonflikt sparade båda versionerna. Den verkliga nattkopian från 28 december 03.17 UTC verifierades med kontrollsumma och separat återläsning av nio tabeller och 94 rader. | Den kontrollen avser D1. F11 gäller ett simulerat lokalt projektarkiv. Ingen återställning skrevs till drift. |
| Andra studior | HTV har en väg till Passning från sparad version. Vid ändring kan användaren frigöra eller hämta om lager. Vinylkonturer erbjuder SS6, SS10 och SS16. | Hela kedjan HTV → ny version → Kombinera saknar motsvarande sammanhängande verifiering här. Papercraft inventerades vid gränsen till Studio 3. |
| Inspiration | Förhandsbilder för 48 titelsökträffar bland 1 331 länkade Etsy-kort på 68 sidor. Genomgång av 109 poster om strassbokstäver i tidigare Pinterest-register med 970 poster, varav 89 bild- och 20 videoanteckningar bland de 109. | Sökträffarna innefattar närliggande produkter och upprepningar. Tidigare tidsbilder låg till grund för videoanteckningarna. Ingen ny genomspelning av alla klipp. Privat register och källbilder ligger utanför projektets Git-historik. |

En separat Chrome-process för automation avslutades oväntat vid ett startförsök. Den ordinarie Chrome-sessionen förblev öppen. Efterföljande prov kördes i egna profiler.

### Upprepa grundkontrollen

Kör i projektroten med befintliga lokala beroenden, Chrome och ledig port 8787. Playwright startar den lokala utvecklingsversionen med en egen testdatabas. Använd nya testprojekt för F01–F15. Spara ursprung, förslag och återläst fil var för sig.

```sh
node_modules/.bin/vitest run --no-cache --maxWorkers=2 tests/studio3
CI=1 E2E_CHANNEL=chrome node_modules/.bin/playwright test 'studio3.*\.spec\.ts' --project=chromium --retries=0 --reporter=list
node scripts/check-studio3-models.mjs
```
