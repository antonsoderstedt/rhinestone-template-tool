# Studio 3 · Etapp 11–18

Uppdaterad 28 december 2026 efter [den oberoende granskningen av 8427376](STUDIO3_GRANSKNING_11_18.md). [Teknikplan 1–10](STUDIO3_TEKNIKPLAN.md) · [Användningsfall](STUDIO3_USE_CASES.md) · [Acceptanskriterier](ACCEPTANCE_CRITERIA.md)

**Utvecklad och provad lokalt den 28 december 2026.** [Omprov och avgränsningar för alla 51 fall](STUDIO3_OMPROV_11_18.md) · [Sex nya familjer](decisions/0215-studio3-rena-alfabet.md) · [Katalog, två höjder och schabloner](decisions/0219-studio3-jamfor-typsnitt.md). De fem första reproduktionsproven klarades efter rättningarna. Äldre arbeten behåller källor och mått.

Kryss betyder att den digitala funktionen har kontrollerats i de redovisade proven. För enskilda fall gäller omfattningen i omprovsrapporten. Denna version har provats i Mac-appen och i isolerad webbmiljö. Fullständiga prov i båda arbetssätten för varje tillämpligt fall, verkliga textilfoton, blindläsning och fysisk provning är separata uppföljningar.

| Etapp | Leverans och första beslut | Fynd | Huvudansvar för fall |
|---|---|---|---|
| 11 | Säker text, placering, skäryta och återställning | F01–F12, F15 | 09–10, 33–34, 47, 50–51 |
| 12 | Bevara detaljer och jämför stenläggningar | F13, F15 | 01–07, 29–30, 32, 35–36, 38–41 |
| 13 | Crystal och motsvarande manuella verktyg | F01, F03, F14 | 08, 12, 14, 31, 37 |
| 14 | Inspiration som leder till ett redigerbart prov | Referensgenomgång | 11, 13, 48 |
| 15 | Plaggmått, zoner och närbild i 3D | F03–F04 | 22–28, 49 |
| 16 | Typsnitt, namnbeställningar och schabloner | F01–F02, F06, F15 | 15–21 |
| 17 | Gemensam skäryta, passning och material | F04–F05, F11 | 42, 44–46 |
| 18 | HTV, Kombinera och överlämning till andra studior | Lucka i sammanhängande test | 43 |

## 11 · Design med tillförlitligt resultat

**Första arbetsprovet** var ett namn på en jeansficka med manuell inställning och med Crystals direktkommando. Efter återöppning överensstämde samtliga 1 140 exporterade cirklar i tolv prov med de manuella förlagorna.

- [x] Skriv först reproducerande test för **F01–F05**. Ett okänt eller otillgängligt familjenamn måste leda till ett aktivt val. Skydda läsordningen genom ankare i läsriktningen och kontrollera även efter ändring. Tillåt slingor över en granne. Kör om de 288 gränsproven, kräv noll godkända omkastningar och bevara tidigare korrekta ord.
- [x] Låt ett spegelpar utgå från vald zon. Prova automatisk, höger och vänster ficka, båda ordvalen för bakfickor och både en och två kommandon. Jämför samtliga 82 hål mot den manuella referensen inom 0,01 mm, kontrollera hela hålets radie och varna vid fel. Upprepa med SS6, 112 stenar och 5 mm flytt.
- [x] Behandla registrerade material som en enhet. T-shirt M → XL och hoodie M ska behålla 35,00 och 0,00 mm mellan provets lager inom 0,01 mm eller kräva ny placering. Prova även låst, dolt, speglat och två zoner. Stoppa ark som överskrider vald yta. Om delning inte är tillgänglig ska mått och nästa val framgå före export.
- [x] **F06–F09, F15.** Behåll Habibi och Nova genom byte av verktyg. Låt textfält, användbart prov och nästa relevanta knapp nås direkt. Visa ett måttband över alla jämförelser och tydlig överskriden budget. Återför tangentbordsfokus efter Escape, lägg till begripliga sökord och ge nytt försök efter avbruten fontladdning. Prova 1366 × 768, mobil, 200 % zoom och tangentbord.
- [x] **F10–F12.** Läs aktuella revisioner vid profilexport, rapportera köade och bekräftade kopior och testa exakt filgräns med svenska tecken. En hämtad projektfil ska gå att läsa direkt. Import, avbruten lagring, två flikar och manuellt räddad kopia ska fungera utan tysta överskrivningar.

## 12 · Stenmotorn och bildtolkning

- [x] **F13.** Jämför bakgrund på kanten, innanför en möjlig ram och lokalt vid ojämnt ljus. Visa skillnaden på originalet med separata markeringar för bortfall och nya träffar. Låt användaren behålla egna korrigeringar vid omräkning.
- [x] Kontrollera nio bilder med åtta känsligheter och tre bakgrunder. För var och en av de kända 10 × 10-bilderna fanns minst ett val med exakt 100 unika centrum inom en bildpunkt och noll extra. Tom bild förblev tom. Osäkra träffar kan granskas före placering.
- [ ] Komplettera syntetiska prov med närbilder på verklig textil vid låg kontrast, veck, reflexer och beskurna kanter.
- [x] Visa befintligt prickmönster, kontur, detaljskydd och ny tolkning med samma utsnitt. Visa uppskattad förlust i tunna stygn, ögon, bokstavsöppningar och skarpa hörn vid olika bredder. Bevara valt SS och fråga innan stenbudgeten ändras.
- [x] **Fall 39.** Jämför SS6 och SS10 i gemensam skala även för egna motiv. Prova radiell läggning, en kurva, en smal öppning och fasta pricklägen. Redovisa antal, fria kanter och var en extra rad ryms. Kontrollera avstånd efter spegling, toning, glesning och blandade storlekar.

## 13 · Crystal med full insyn i varje ändring

- [x] **F01.** Koppla ett familjenamn till samma redigerbara källa som Text → Strasstypsnitt. Prova de sex originalen i fyra SS samt egna alfabet och påhittat namn. Jämför ord, version, minsta och faktisk bredd, färg, SS, antal och geometri med en giltig manuell inställning. Visa ett val om tillgänglig bredd är för liten.
- [x] **F03, F14.** Visa motivantal, zon, sida, mått och ändringar före godkännande. Fråga om oklar flytt med 2, 5, 10 mm eller eget värde. En färgändring får inte flytta, ta bort eller skapa stenar. Prova hallonfärg, ”båda fickorna”, ”båda bakfickorna” och ”en liten bit” flera gånger. Redovisa direktkommando och lokal modell var för sig.
- [x] **Fall 31 och 37.** Ge den som arbetar manuellt en egen knapp för granskning med markerade problem och en jämförelse av upp till fem redigerbara alternativ från samma sparade utgångsläge. Kontrollera låsta lager, fram och bak, avbryt och ångra.
- [x] **Fall 08, 12 och 14.** Skilj tydligt mellan ny bild, ny variant av referens och direkt omvandling till strass. Börja utan tidigare motiv eller tvingad stil. Kör med lokal bildmodell, med modellen avstängd och med Crystal dold. Behåll favorit, referens och eget ord. Visa vad som kräver lokal modell. Ingen betald reservtjänst.

## 14 · Pinterest, Etsy och eget teknikbibliotek

- [x] Från ett sparat inspirationskort ska användaren kunna välja egenskap, exempelvis bokstavsslinga, varierande radbredd, tvåfärgad siffra, öppen mitt, fickbredd eller radiell krans. Länka till ett eget redigerbart övningsmotiv. Låt användaren kombinera två egenskaper och stänga av dem var för sig.
- [x] Spara ursprung, egen anteckning, måttkälla och användarens val lokalt. Låt användaren söka, jämföra, radera och fortsätta utan nät. Separera teknik från källbild. Testa borttagen länk, dubblerad pin, privat källa och två samtidiga flikar.
- [x] Prova en kort skrivstil, en gotisk jeansrygg, en krans runt en initial och lösa kort för LILLY. En delad provfil ska gå att öppna med redigerbara egna former och utan personliga länkar, sessionsdata eller externa förlagor.

## 15 · Plagg, passform och 3D

- [x] Börja med raka jeans, bakficka och ett litet bröstmärke. Visa fotounderlag, separat 3D-modell eller beräknad form per plagg. Ange tydligt om mått är uppskattade, hämtade ur en egen mätning eller kräver kontroll. Två plagg med samma etikettstorlek ska kunna ha olika zoner.
- [x] Visa närbild av märkta delar och missade projektioner på båda sidor. Prova 0°, 90°, 180°, 270°, tygbyte, sparad bild och läge utan WebGL. [Beslut 0218](decisions/0218-studio3-narbild-och-projektion.md) redovisar hur huvtröjans fem modellvarningar hanteras. Inga nya 3D-filer ingår. Passform på köpta plagg behöver mätas separat.
- [x] **F03–F04.** Prova hela motiv, skyddade sömmar, fickor och nitar över kropp, ärm och båda ben. Kör om 504 sidkontroller, byt plagg, ångra och öppna igen. Enbart visningsändringar ska lämna skärfilens mått, hål och placering exakt oförändrade.

## 16 · Originalritade strasstypsnitt och schabloner

### 16A · Rena bokstavsformer

**Använd det som redan finns.** Sök i alla alfabet efter Old English, Bride, Forever, Small Line och Varsity innan nya prov utvärderas. Jämför med motsvarande nuvarande stil på samma yta. Behåll en ny riktning endast om den ger ett tydligt mervärde i form, läsbarhet, valbara detaljer, praktisk bredd eller redigerbarhet. Den lokala katalogen har redan flera gotiska alternativ och tvåfärgade schabloner.

**Bokstäverna ska stå för formen.** Visa ett litet namn, ett ryggmotiv och ett nummer i samma skala på svart, ljus textil och denim. Håll dekor separat från alfabetet. En användare kan skriva ett tecken eller lägga på ett motiv senare. Normal och Stor behåller samma håldiameter och anpassar antalet stenar längs strecken.

Följande sex familjer finns i verktyget. Frågorna gäller visuell bedömning vid provläsning.

| Ordning | Familj | Ord att prova | Bedöm vid provläsning |
|---|---|---|---|
| 1 | **Signatur** · smal handstil | Habibi i SS10, 113,91 mm och 95 stenar. Även Nova, Ja, Åsa, Älskling. | Syns båda i-prickarna, öppningarna i b och övergången från H vid liten höjd? |
| 2 | **Spira** · gotisk skrift | NOIR och ÖREBRO över en jeansrygg | Håller de brutna bågarna en jämn rytm? Kontrollera O/0 och I/l. |
| 3 | **Läktare** · sport | 08 och STHLM 08 i SS10, därefter ett långt efternamn | Är 0, 6, 8 och 9 tydliga? Granska de två färglagren var för sig och tillsammans. |
| 4 | **Gala** · art déco | VÅGA, MAMMA, Åsa & Bo | Granska de låga tvärstrecken, tunna möten i A och Å samt luften i AV och VA. |
| 5 | **Rök** · rund retrostil | Baby, Lola, älska | Behåller a och e öppningarna vid breda rundningar och lutning? |
| 6 | **Initial** · monogram med seriffer | S, K, SJ och ÅÖ | Granska balansen i enstaka och parvisa initialer. Sammanflätning sker inte automatiskt. |

**Användning.** Tunn handstil på en ficka, gotisk text över jeans och tröjnummer med två färglager kräver olika proportioner. Samma alfabet ska fungera som redigerbar text och lösa kort. Alla sex familjer har egna stenlägen och delar materialkontrollerna med övriga alfabet.

- [x] Sätt först bokstävernas grundavstånd enligt [Glyphs om mellanrum](https://glyphsapp.com/learn/spacing/). Justera därefter enskilda par enligt [Glyphs om parjustering](https://glyphsapp.com/learn/kerning/). Gör en separat kollisionskontroll för varje SS och kontrollera vilken del av en sammansättning som ska bära en gemensam sten. [The Rhinestone Worlds genomgång av enlinjig text](https://www.therhinestoneworld.com/using-line-adjustable-fonts-tutorial) visar ett närliggande arbetsflöde.
- [x] Jämför produktprinciper hos [BGart för gotiska tecken](https://bgartdesigner.com/shop/fonts/old-english-font-rhinestone/), [TRW för tvåfärgade sportbokstäver](https://www.therhinestoneworld.com/trw-45-2-color-athletic-rhinestone-ttf) och [TRW för lösa bokstavskort](https://www.therhinestoneworld.com/trw-6-uppercase). Utvärdera form, monterbarhet och utbytbara delar separat. Använd egna testdata.
- [x] Kontrollera de sex befintliga originalen och deras klippark. Behåll ursprungliga tecken och grundmått. Nya former och den valbara höjden Stor har egna inställningar.
- [ ] Bedöm under läsprovet om Arena behöver en smalare version, Bubbel större öppningar eller Silke lugnare diagonaler.

### 16B · Katalog, läsprov och schabloner

- [x] Låt jämförelsen omfatta gamla och nya källor. Visa namn, källa, tillgängliga tecken och om gemener visas som versaler. Prova Small Line i samtliga tre källor med Habibi i SS10 och bredd 120 mm. Två ska rymmas vid nuvarande grundavstånd. Ett byte får aldrig ändra källan i tidigare sparade lager. Gör om de 340 katalogproven och redovisa ändrade bredder per källa.
- [x] Jämför från samma grundskala vid två eller flera ritade höjder för ett och samma SS. Visa hålbredd, texthöjd, största fria yta, minsta öppning, antal per färg och stentak. Visa även en förstorad detalj. Förklara vad som behöver ändras när en variant inte ryms.
- [ ] Låt fem personer läsa 20 ord utan facit per kandidat med tillräckligt många provtecken. Inkludera O0o, Il1i, ÅÄÖ, AV, repetitioner och korta namn. Föreslaget mål är minst 95 av 100 rätt per stil och ingen återkommande förväxling. Samla separat vilken variant de vill bära på plagget och varför. Provläsning och fysisk provskärning återstår.
- [x] Utöka godkända textfamiljer till minst befintliga 80 grundtecken i SS6, SS8, SS10 och SS12. För specialmonogram ska teckentäckning framgå innan val. Testa upprepade bokstäver, 25 namn, nya accenter, saknat tecken och kombinerade Unicode-tecken. Börja utökad latin med Zoë, José, Renée, Søren, İpek och Łódź. Kontrollera arabisk riktning och sammanbindning separat i befintligt arabiskt textflöde.
- [x] Jämför alternativ och markera osäker matchning vid okänd stil, låg kontrast, veck, reflexer och beskärning i syntetiska prov.
- [ ] Upprepa typsnittsförslagen på egna foton av färdiga plagg med veck och reflexer.
- [x] **Schabloner.** Visa Helt ord, hålbredd med lösa kort och arkets yttermått inklusive ramar. Behåll marginalerna. Gör ett monteringsprov med LILLY och Älskling. Erbjud separat redigerbar öppning av eget alfabetspaket. Läs tillbaka befintliga 2 492 ramar och 90 557 hål med baslinje, tecken och storlek. Behåll den enkla hålimporten.
- [x] **Samma resultat genom Crystal.** Kontrollera manuellt vald respektive begärd familj vid samma fysiska begränsningar. Redigera, böj, ångra, spara och läs om. Jämför med klippark och SVG. Kräv profilens marginaler och fria hålkanter i varje giltig kombination.

## 17 · Produktion som går att kontrollera före skärning

- [x] **F04–F05.** Dela skäryta, provdiameter och synlig materialprofil mellan Skärark och Passning. Separera vinylens kapacitet från flockens. I 360 mm-provet ska liten matta ge 20 + 21 hål och större matta 41 på ett ark. Mät arkens yttermått inklusive marginal. Återmontera digitalt med högst 0,01 mm avvikelse per centrum. Prova asymmetrisk registrering, flera färger och en vändning.
- [x] Jämför verklig funktion för SS8 och SS12 i alfabet, vinylkontur och export. Antingen stöds hela kedjan med verifierad profil eller så visas begränsningen före val. Pröva fel diameter, saknat ark och konflikt. En underkänd variant får inte skapa en skärfil.
- [x] Koppla stenantal, materialarea, reserv, återanvändbara kort och arbetstid till orderns revision. Stäm av faktiskt uttag. **F11.** Visa när kopian gäller en tidigare revision. Kontrollera separat fysisk status per maskin, material och SS. Användaren gör provskärningen.

## 18 · HTV, Kombinera och övriga studior

- [x] Kör ett sammanhängande prov från sparat HTV-projekt till Studio 3 → Passning → Kombinera. Ändra källan, visa skillnaden och uppdatera med godkännande. Behåll placering och användarens lokala lager. Prova saknad källa, äldre revision, avbryt, frigör, ångra och återöppning.
- [x] Kontrollera att gemensam start återupptar rätt projekt i rätt studio. Beskriv vad som kan redigeras efter överlämning. Prova separat Papercraft-underlag för skärning, vikning, montering och stenar med 100 mm kontrollmått. Behåll originalet och visa vad som inte går att överföra.
- [x] Låt en oberoende granskare upprepa F01–F15 och redovisa testnivå per användningsfall. Samtliga 51 finns i [omprovet](STUDIO3_OMPROV_11_18.md).
- [ ] Inför nästa webbsläpp, komplettera de fall där provet bara styrker en komponent, en funktionsjämförelse eller en väg genom gränssnittet. Prova varje tillämplig väg till återöppnad fil.

## Redovisning vid varje etapp

Dokumentera version, aktiva modeller, indata, manuell väg, Crystal-väg, väntat och uppmätt resultat, fil efter återöppning och avvikelser per fall. Skilj på Crystal dold med blockerade modeller, synlig Crystal med direktkommando och uttryckligen vald lokal modell. Fall som kräver bildmodell ska även visa vad som händer när den saknas. Bevara manuell kontroll och noll betalda anrop.

Kontrollera först motor och testfall, sedan gränssnitt, sparning och exporterade cirklar i mm per material. Jämför färg, SS, sida, diameter och varje centrum. Samma antal ensamt räcker aldrig. Ändrade motorregler följer [motorspecifikationen](RHINESTONE_ENGINE_SPEC.md). För arkitekturbeslut används projektets beslutslogg. Håll digital kontroll, läsprov och fysisk verifiering åtskilda.
