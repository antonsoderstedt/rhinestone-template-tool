# Studio 3 på din Mac

Öppna **Rhinestone Studio** i Dock. [Startsidan](http://localhost:3031/workspace) samlar [Studio 3](http://localhost:3031/studio3), HTV, plagg, papper, senaste projekt och lokal AI-status. Välj **Hitta verktyg** eller tryck ⌘/ i Studio 3 och sök på till exempel *söm*, *stansa* eller *Pinterest*. Verktygen går att använda med Crystal dold.

## Hitta strasstypsnitt och schabloner

1. Öppna [Text → Strasstypsnitt](http://localhost:3031/studio3?tool=alphabets). Skriv ditt ord i **Din text**. På en liten skärm kan du rulla verktygsraden i sidled eller öppna förstoringsglaset och söka på *stencils*.
2. Under **Studio 3 · Typsnitt och schabloner** ser du sex exempel med ditt ord. Öppna **Jämför stort**, prova en stenstorlek och välj den ruta du vill använda. Escape stänger utan att ändra något. Sökfältet söker även i **Strasstypsnitt**, **SVG-schabloner**, **Studio 2 · Typsnitt** och **Studio 2 · Schabloner**.
3. Välj **Helt ord** för att placera texten på plagget. Kontrollera stenstorlek, total bredd och förhandsvisning. Använd **Lägg ordet på plagget**. Markera lagret och välj **Redigera strasstext** för att ändra ordet. På en söm väljer du **Sparad söm** för att följa samma bana igen.
4. Välj **Kort i rad** för att jämföra bokstäver eller **Klippark** för att få skärramar. Skriv exempelvis LILLY och välj **Hämta klippark som SVG**. Du får fem kort med en ram per bokstav. Flera ark hämtas som ZIP. Knappen för att lägga ordet på plagget sparar texten och inställningarna där.
5. Under **Formbar text** formar du en eller två rader mellan kurvor. Under **Eget alfabet** kan du dela upp en bild med egna tecken, sätta baslinjen och granska varje tecken innan du använder det.

Välj **Exportera → Namnlista** för att prova flera namn från ett textlager. Raka ord följer lagrets bredd. På en söm varierar ordets längd med namnet. Om ett namn blir för tätt får du ett meddelande vid den raden. Öka bredden eller välj mindre stenar.

### Sex alfabet med egna klippark

| Familj | När den passar |
| --- | --- |
| Dagg | Korta namn och små ytor med en rad stenar |
| Svala | Sammanhängande skrivstil med små bokstäver. Använd **Helt ord** och originalavstånd |
| Arena | Spelarnamn och tröjnummer |
| Bubbel | Runda, fylliga bokstäver |
| Silke | Namn med tunna och kraftiga drag och seriffer |
| Eko | Två parallella konturer |

Välj SS6, SS8, SS10 eller SS12 under **Stenstorlek**. Den rekommenderade minsta höjden mäts på H med originalavstånd. Måtten under varje bild i den stora jämförelsen gäller hela ordet. Bilderna anpassas efter rutan.

Välj **Hämta hela alfabetet i ZIP** för 80 lösa kort med A–Ö, a–ö, 0–9 och tolv skiljetecken och symboler. Du kan skriva ♥, ♡ eller ❤️. ZIP-filen innehåller läsanvisningar med kortens ordning och mått. För upprepade bokstäver väljer du **Klippark** med hela ordet.

**Dagg** har även två extra alfabet. Klicka på Σοφία eller Марія för att prova, eller skriv själv. Du kan blanda svenska, nygrekiska, ukrainska och ryska i samma ord. Under **Fler alfabet i Dagg** finns **Grekiska · 69 kort** och **Kyrilliska · 74 kort**. Siffror och symboler finns i grundpaketet. Använd samma kortinställningar för alla tre paketen.

Öppna SVG-arken i skala 100 %. Lägg kortens nederkanter i linje. Behåll samma stenstorlek, stenavstånd, marginal och extra höjd när du kompletterar. Provskär, borsta och kontrollera lyftet innan du gör hela serien. Kalibrera särskilt SS8 och SS12. Håldiametern för SS12 är preliminär.

De sex nya familjerna fungerar offline med Crystal dold. Även Studio Block, Studio Mix och Studio Bold följer med programmet. Privata typsnitt och schabloner kräver det lokala biblioteket. Samma familj kan finnas i flera varianter.

## Hitta tidigare projekt

- Fortsätt på samma adress och i samma webbläsarprofil som när du sparade. Dock använder port 3031. Om du arbetade på 3033, öppna [Spara profil på 3033](http://localhost:3033/studio3?tool=profile-export), markera **Projekt** och önskade samlingar och välj **Hämta profilfil**. Öppna sedan [Läs profil i Dock](http://localhost:3031/studio3?tool=profile-import), välj filen, markera delarna och välj **Importera valda delar**. Det räcker att göra detta en gång. Originalen finns kvar på 3033.
- För Studio 2, välj **Projekt → Öppna Studio 2-projekt**. Välj från arkivet eller läs en projektfil, granska resultatet och välj **Öppna som Studio 3-kopia**. Du kan arbeta vidare med stenarna. Raka, ospeglade strassord från kända alfabet kan få **Redigera strasstext** i Lager. En uppdatering räknar om bokstäverna med aktuella hålmått. Om knappen saknas kan du fortfarande redigera enskilda stenar eller lägga ett nytt ord ovanpå och jämföra med originalet.
- Under **Projekt → Nattlig säkerhetskopia** finns senaste kopian och upp till 14 sparade dagar. Dagskopian tas vid första kontrollen från klockan 02 lokal tid eller när appen startar igen. Kontrollera status efter en ändring. Om webbläsarprofilen försvinner kan du fortfarande öppna en projektfil från `~/Library/Application Support/Rhinestone Studio/Projektkopior/` via **Gå till mapp** i Finder. Kopiorna ligger på samma dator. Spara en separat kopia på annan lagring för skydd vid diskfel.

Se [den senaste slutkontrollen](STUDIO3_RELEASE_AUDIT.md) för testresultat och begränsningar.

### Spara en extra dagskopia

Högerklicka på **Rhinestone Studio** i Dock och välj **Välj mapp för extrakopior**. Välj en privat mapp i iCloud Drive, Google Drive för datorn eller på en extern disk. Öppna **Projekt → Nattlig säkerhetskopia → Kontrollera extrakopior**. Studion kontrolläser kopian i mappen. Kontrollera att molntjänsten har laddat upp filerna i Finder.

Alla dina lokala Studio 3-profiler omfattas. Även projektbilder följer med. Ändringar efter dagens kopia kommer med nästa sparade dygn. De extra filerna ligger kvar tills du tar bort dem själv. Välj **Stäng av extrakopior** i Dock när du vill avsluta. Läs mer om [lagring och återställning](decisions/0203-studio3-extrakopior.md).

## Utgå från ett plagg du äger

1. Öppna **Plagg** och välj närmaste grundmodell. Lägg gärna till egna foton fram och bak.
2. Öppna **Mina plagg → Spara aktuellt plagg**. Ange exempelvis *H&M*, modellnamn eller artikelnummer och *W28/L32*. Du kan skriva valfritt märke. Mät plagget plant från ytterkant till ytterkant och ange bredd och höjd i millimeter. Storleken på etiketten ger inga säkra mått.
3. Välj **Spara och använd**. Nästa gång kan du söka på märke, namn eller storlek och välja **Använd i projekt**. För att flytta hela garderoben, välj **Projekt → Flytta profil → Mina plagg**.
4. Välj **Förhandsvisa → 3D**, dra för att rotera och prova **Tygfall**. **Fram + bak** sparar båda sidorna bredvid varandra. **Spara PNG** använder din aktuella vy. Kontrollera passform och mått på ditt riktiga plagg före skärning.

Med **Crystal → Skapa på plagget** kan du prova en annan kontrast eller en luftigare fördelning när kontrollen föreslår det. Jämför med föregående steg och välj **Använd förslag** för att ändra projektet. **Hitta verktyg** finns även i HTV, Plagg och Papercraft. Sök på svenska eller engelska med ⌘/ eller Ctrl+/.

## Arbeta direkt på plagget

1. Välj **Plagg** och filtrera på passform och kategori. Välj framsida eller baksida, storlek och färg. Anpassa måtten om du har plagget framför dig.
2. Välj **Rita** för att lägga en linje eller en rad längs en söm. **Mönster** ger dig kontroll över bland annat ringar, kurvor, upprepning och blandade stenstorlekar. **Stenar** ändrar enstaka stenar eller ett inringat område.
3. Välj **Ordna** för att gruppera, justera kanter och mellanrum eller kombinera former. Du hittar koordinaterna i **Lager → Exakt position**. Håll ned Alt eller Option för att tillfälligt dra fritt utan magnet.
4. Öppna **Plagg → Vrid plagget i 3D** eller **Foto & 3D → 3D**. Dra i sidled ett helt varv, använd reglaget eller välj **Fram** och **Bak**. Prova **Detalj**, **Tyg i rörelse** och ljusvinkeln. **Spara PNG** ger en bild av den aktuella vyn. Skärfilerna finns under **Exportera**.
5. Kontrollera mått och placering på båda sidor efter ett plaggbyte. Standardplaggen är uppskattningar. T-shirt och hoodie använder modeller i 3D, andra modeller bygger på plaggkonturer och tyg. Ett eget foto visas med uppskattat djup. Den plana arbetsytan är underlaget för skärmallen.

Öppna **Bibliotek → Inspiration → Pinterest** för att spara tavellänkar. Under **Importera pins med källor** väljer du egna bildfiler och matchar dem med en länk eller en lista. Välj **Föreslå och spara teknik från prickarna** för att jämföra tekniker med en lokal bild. Tavlorna synkas inte automatiskt. **Projekt → Visa Crystal på arbetsytan** döljer eller visar assistenten. Se [verktyg och manuella arbetsvägar](STUDIO3_PARITY.md).

## Prova ett färdigt exempel

Välj **Projekt → Prova sex stenfyllningar**. Sex cirklar med samma bredd ligger på en T-shirt. Den översta raden visar koncentriska ringar, spiral och rader som följer formen. Den nedre raden visar tät fyllning, toning från mitten och luckfyllning med två storlekar. Klicka på en cirkel och jämför stenantal i Lager. Varje cirkel är redigerbar.

I [teknikguiden](STUDIO3_TEKNIKGUIDE.html) kan du jämföra 54 exempel och samla egna referenser. Öppna HTML-filen lokalt. Motiven fungerar utan nät. Sökningarna på Pinterest kräver internet och öppnas när du väljer en länk. Börja gärna med en närbild av ringar, en av rader som följer en form och en av blandade stenstorlekar. Skriv kort vad du vill behålla när du ändrar motivets storlek. Bilder som du själv lägger i **Bibliotek → Inspiration** sparas i webbläsaren. De används inte för modellträning.

## Be Crystal om hjälp

Välj **Skapa på plagget** för ett nytt motiv. Prova ”Blommandala med 7 kronblad i rosa och guld. Högst 900 stenar.” under **Lokal geometri**. Välj **Ny skiss** för andra kurvor. Använd **Använd förslag** för att lägga till lagren. Crystal sparar de senaste 32 frågorna med svar, din senaste skiss och det senaste godkända mönstret lokalt per utkast. Om projektet ändrats kan du återanvända texten. Historiken stannar i samma webbläsarprofil och på samma adress.

**Klicka på den lila kristallfiguren nere till höger på arbetsytan.** Dra henne till andra kanten om hon täcker din design. Med tangentbordet kan du tabba till figuren och flytta henne med piltangenterna. Du kan också välja **Crystal** i verktygsfältet, trycka **⌘K** på Mac, **Ctrl+K** på PC eller högerklicka på ett motiv.

Vill du ha hjälp att hitta rätt verktyg? Prova ”Hur bevarar jag ögon?” och följ knappen till **Egen bild**. Vill du ändra ett motiv? Markera det, skriv ”Gör den rosa” och jämför **Original** med **Förslag**. Figuren syns bara när du designar.

| Skriv eller välj | Resultat |
| --- | --- |
| Flytta 5 mm upp och gör den rosa | Du ser ändringen på plagget och kan växla mellan Original och Förslag. |
| Lägg till en cirkel med ringar 60 mm SS6 | Ett nytt lager med koncentriska ringar föreslås. |
| Skriv ”Habibi” i guld | Ett nytt textlager med exakt stavning visas. Behåll citattecknen runt ordet. |
| Jämför SS6 och SS10 | Du kan se hur storleken påverkar antalet stenar och om de får plats. |
| Visa fem varianter | Alternativen utgår från samma original. Stora motiv beräknas när du väljer dem. |
| Ringa in | Dra runt stenar på ett lager. Prova ”20 % färre stenar”. I ett spegelpar ändras båda sidor. |
| Lägg till strasskant | Ett separat strasslager skapas runt en vald vinylform. |

**Visa förslag** eller Enter visar en möjlig ändring. Välj **Använd förslag** när du är nöjd. **Avbryt** tar bort förslaget. **Ångra** återställer en redan godkänd ändring. När en ändring behöver enskilda stenar står det i förslaget. Ett sådant lager har fasta stenlägen.

Direktkommandona fungerar utan AI. För mer öppna frågor kan **Tolka med lokal AI** föreslå en åtgärd med hjälp av textmodellen. Vill du att Crystal ska se ditt plagg? Öppna **Granska min design** och välj **Analysera med lokal AI**.

### Skapa på plagget

Välj först plagg och sida. Klicka på **Crystal** eller tryck **⌘K** och välj **Skapa på plagget**. Skriv till exempel ”Låt två silverrankor slingra sig från anklarna upp mot höfterna på båda byxbenen. Lägg till små stjärnor och stora fjärilar. Glesare uppåt.” Välj **Skapa mönster** eller tryck Enter. Förslaget visas direkt på plagget.

| Vad vill du göra? | Välj under **Skapa med** | Vad händer? |
| --- | --- | --- |
| Beskriva ett eget mönster | Lokal AI · fri skiss | Crystal kan kombinera egna kurvor, former, upprepningar, färger och tomrum. Jämför 1–5. |
| Rita nya linjer utan formbiblioteket | Lokal AI · bara frihand | Modellen anger egna punkter för öppna linjer och slutna konturer. Komplexa figurer kan bli svåra att känna igen. |
| Göra ett bildmotiv till strass | Draw Things · illustration | Välj **Rita och gör till strass**. Efter en frihandsskiss kan du också välja **Prova som illustration**. Välj **Visa bilden före strass**. Du kan byta mellan kontur, detaljer och silhuett. Under **Placera stenar på** kan du växla mellan ljusa och mörka partier utan att generera en ny bild. Välj en stenstorlek och materialet strass. |
| Arbeta utan modeller | Lokal geometri | Placera slingor, glitter, upprepningar och kända former. Du kan styra placeringen med en linje eller ett inringat område. |

**Styr placeringen.** Välj **Ringa in yta** och dra runt den del av plagget där mönstret ska vara. Med **Rita linje** kan du styra en slinga längs en söm. Vänster och höger följer bilden. Under **Placering, stenar och material** kan du begränsa bredd och antal, blanda storlekar eller välja HTV. För vinyl behövs en sluten form. Markeringen gäller den sida du ritade på.

**Prova en ändring i taget.** Skriv ”Byt fjärilarna mot små kors”, sedan ”Gör korsen röda” eller ”Gör bara högra benet rosa. Behåll resten.”. Uppdatera med Enter. Jämför **Original** och **Förslag** och gå tillbaka med **Ångra steg**. **Ny skiss** ger en ny tolkning. ”Max 800 nya stenar” gäller förslaget. ”Jag har 2 000 stenar hemma” räknar även befintliga stenar på båda sidor. Det är ett gemensamt tak för antalet stenar. Kontrollera åtgången per färg och storlek i produktionen.

**Ta hjälp av bilder.** Under **Referensbilder och stil** kan du ange vad Crystal ska hämta från upp till tre bilder. Välj **Placering**, **Stämning** eller **Färg** för varje bild. Granska stilorden och färgerna och ändra dem fritt. Du väljer själv om du vill spara dem i stilminnet. Vill du återskapa en befintlig prickmall punkt för punkt, välj i stället **Egen bild**.

**Granska och spara.** Klicka på raden med skärark och stenantal för att kontrollera resultatet. Under **Visuell granskning** kan du välja **Granska med lokal AI**. Crystal bedömer en bild av den visade sidan. Du bestämmer om du vill prova ett ändringsförslag. **Skapa matchande plagg** gör separata redigerbara projekt med ny placering på varje plagg. Separata benfärger följer med till jeans. Övriga plagg i kollektionen använder grundpaletten. Kontrollera måtten på det fysiska plagget, i synnerhet runt fickor och sömmar.

**Använd förslag** lägger in de nya lagren. Du kan välja **Fortsätt med mönstret** så länge det godkända projektet är oförändrat i samma session. Spara projektfilen för att behålla lagren. Skisshistoriken stannar i sessionen. Se [testerna för fri skiss](STUDIO3_CRYSTAL_FREE_AUDIT.md).

### Fler sätt att skapa med Crystal

Se [verifiering och omtest](STUDIO3_CRYSTAL_AUDIT.md) för testresultat och begränsningar.

Öppna [52 exempel som du kan kopiera](STUDIO3_CRYSTAL.html) lokalt i webbläsaren. Sök på exempelvis ögon eller byxben och välj **Kopiera**.

| Vad vill du göra? | Börja så här | Vad behöver du kontrollera? |
| --- | --- | --- |
| Få en andra blick på designen | Välj plaggets sida. Skriv ”Titta på min design och förbättra det som ser konstigt ut”. Välj **Analysera med lokal AI**. | Crystal granskar en översiktsbild och väljer bland möjliga ändringar för upp till sex synliga, olåsta lager. Prova varje ändring eller jämför flera ihop. Modellen kan misstolka bilden. |
| Framhäva ett par ögon | Markera ett lager med enskilda stenar och välj **Framhäv ögon**. Prova **Hitta med lokal AI** eller **Markera själv**. | Granska båda ringarna i **Närbild**. Dra dem eller använd piltangenterna. **Visa på plagget** ändrar färg inom ringarna. Hål, antal och lägen bevaras. Båda kopiorna följer med i ett länkat spegelpar. |
| Göra ett Y2K-mönster på jeans | Välj långbyxor och **Båda byxbenen**. Prova **Y2K · Stjärnfall**. | Fem alternativ lägger till redigerbara lager på den valda sidan. Tidigare lager ligger kvar. |
| Testa en ny hoodie | Välj en hoodie och **Hela hoodien**. Prova de fem förslagen. Växla mellan **Fram** och **Bak**. | Kontrollera **Vilka lager ersätts?**. När du godkänner ersätts synliga, olåsta lager på båda sidor. Dolda och låsta lager ligger kvar. |
| Börja med en sparad pin | Välj **Stil från bild**, släpp en bildfil och skriv vad det nya motivet ska föreställa. Välj **Fortsätt till AI-bild** och sedan **Skapa AI-bild och strassförslag**. | Stilorden följer med. Kryssa för **Använd även bilden som stöd** om du vill skicka med bilden till den lokala bildmodellen. Välj **Gör strass av originalbilden** för att omvandla din förlaga direkt. |
| Använda samma stil igen | Öppna **Min stil**. Välj källa eller skriv egna stilord, justera färgerna och klicka på **Kom ihåg för nya förslag**. | Stilord och upp till fem färger sparas i den här webbläsaren. Använd **Glöm Crystals stilminne** för att radera dem. Redan sparade projekt och Inspiration behålls. |
| Göra flera ändringar samtidigt | Prova ”Gör den rosa, sedan flytta 5 mm upp och därefter rotera 10 grader”. | Du kan kombinera upp till sex redigeringssteg för ett helt lager. De granskas tillsammans. Ett enda **Ångra** återställer hela ändringen. |

Plaggförslagen byggs av redigerbara former i studion. Välj **Låt lokal AI rekommendera en stil** om du vill ha hjälp att välja mellan dem. Direktkommandon, manuell ögonmarkering, plaggförslag och färganalys fungerar även när bildanalysen är avstängd.

**Lokal bildanalys** betyder att Studio 3 hittar Qwen3-VL på datorn. Modellen får en förminskad bild när du startar analysen eller väljer en fil under **Stil från bild**. Crystal läser inga öppna flikar. **Fri AI-bild** använder Draw Things för att skapa nya bilder. Bildanalysen, texttolkningen och bildgenereringen är tre separata lokala funktioner.

För en befintlig lokal utvecklingsinstallation med Ollama och textmodellen kan bildanalys läggas till en gång från projektroten med `node scripts/local-design/setup-text.mjs ../work/local-design/text --vision-only`. En ny installation av både text och bildanalys använder `--vision`. Modellerna kräver internet vid första nedladdningen. Starta sedan om Studio 3.

## Från bild till mall

Öppna **Egen bild** på arbetsytan. Du kan göra alla tre momenten nedan med Crystal dold och utan internet.

| Du har | Välj | Granska innan du lägger till |
| --- | --- | --- |
| En bild med prickar på färgad, svart, vit eller genomskinlig botten | **Välj bild → Gör om min bild till strass → Befintliga prickar** | Zooma in och jämför gröna och orange markeringar med originalet. Använd **Rätta prickar** för att lägga till eller ta bort en prick. För flera fel, välj **Välj utsnitt**, markera två hörn, ändra känsligheten och välj **Läs om utsnittet**. Håll kanten fri från prickar. Du kan ångra den senaste rättningen. |
| Ett foto, en teckning eller en logotyp | **Välj bild → Gör om min bild till strass → Tolka om bilden** | **Jämför tre förslag** visar metoderna Detaljer, Fylld och Kontur. **Jämför bredder** provar upp till tre mått med samma metod och stenstorlek. Jämför hålfält, stenantal, minsta kantavstånd och hur många mätpunkter som tappar en linje eller en glipa. |
| En färdig SVG med runda hål | **Färdig hålmall (SVG)** | Behåll filens mått om de stämmer. Annars anger du hela sidans bredd med marginaler eller avståndet från det vänstra hålets ytterkant till det högra hålets ytterkant. Skalan påverkar både hål och avstånd. Bara hålfältet följer med till plagget. Granska eventuella utelämnade objekt. |

Du kan byta mellan de två bildlägena även om studion föreslår fel läge. Kontrollera osäkra prickar och godkänn varje färg- och storleksgrupp när du blir ombedd. En komprimerad bild kan ge skenbara storleksskillnader. Prova **En storleksgrupp per färg** om alla prickar i samma färg ska ha samma storlek. Om du känner till hela bildens bredd anger du den inklusive marginaler. Utan känt mått får du förslag utifrån stenarna.

Om bildramen är för stor kan hålfältet ändå få plats. Kontrollera måtten eller beskär tomma kanter. **Anpassa till placeringen** visas när studion har hittat ett mindre förslag som ryms. **Fortsätt utanför vald yta** kräver att du ordnar placeringen själv. Vid en ärvd stengräns kan du godkänna urvalet eller prova utan gräns.

För ett porträtt, börja med en bredd som ryms på den tänkta tryckytan. Prova **Detaljer → Porträtt · linjer och skuggor** och **Jämför tre förslag**. **Visa var detaljer kan försvinna** visar tunna linjer i orange och mellanrum som riskerar att täppas igen i blått. Öppna **Prioritera ögon och små detaljer**, använd **Hitta ögon och mun** eller markera själv. Kontrollera både linjer och mellanrum när du justerar bredd, storlek och antal stenar.

1. Välj **Egen bild → Välj bild** och öppna originalfilen.
2. Klicka på **Gör om min bild till strass**. Du behöver varken en bildbeskrivning eller en AI-modell.
3. För ett porträtt väljer du **Tolka om bilden → Detaljer**. Förstora ögon och tunna linjer innan du bestämmer storlek.
4. Välj **Lägg till på plagget** och kontrollera måtten. Om motivet är för stort för din placering kan du välja en annan storlek eller, när det erbjuds, öppna det på en ny T-shirt.
5. Använd **Förhandsvisa** för att se plagget. Öppna **Exportera → Hämta provmallar och guide** för skärfilerna. Kontrollera måtten i skärprogrammet och provskär med ditt material. Om du ändrar storlek i skärprogrammet ändras även håldiametern.

| Val för en prickbild | När det passar |
| --- | --- |
| Originalskala | Bevarar prickarnas relativa lägen och försöker återge deras typiska storlek i förhållande till motivet. Bilden anger ingen säker fysisk storlek. |
| Exakta lägen | Minskar bredden så långt den valda profilen tillåter med samma relativa lägen. |
| Kompakt | Flyttar vissa stenar lite för att få plats på en mindre yta. Läs största förflyttningen och kontrollera antalet ark. |
| Luftigare | Ökar mellanrummen när den ursprungliga tätheten redan kräver mer plats än bilden antyder. |

Tillgängliga förslag beror på motivet och stenstorleken. Alla behåller de upptäckta prickarna. Om prickar ligger ihop kan två ha lästs som en. Jämför med originalet.

**Stansa ut** lämnar plats för det största av de fem provhålen per stenstorlek. Nya utstansningar sparar skyddsytan på plagget. Markera lagret och öppna **Verkstad → Plaggdelar** för att flytta eller frigöra ytan. Kontrollera äldre utstansningar efter förflyttning. Om skyddsytan saknas behöver du göra om utstansningen.

### När detaljer försvinner

Utgå från originalet i **Egen bild → Gör om min bild till strass**. Välj **Detaljer**. Öppna **Prioritera ögon och små detaljer → Hitta ögon och mun**. Granska ringarna. Ta bort felaktiga ringar med ett klick och markera det som saknas i bilden. Du kan även använda piltangenterna och Retur. På en teckning kan förslaget komma från kontraster om datorn inte hittar ett ansikte.

Testa **Förstärk svaga detaljer** och jämför med originalet. Titta på måtten i mm. Att zooma i förhandsvisningen ändrar bara vyn. Mer plats mellan fina linjer får du genom att öka motivets bredd eller prova mindre stenar. Kontrollera plaggets yta och öppningarna i bilden igen. Gränsen för antalet stenar är valfri. Färre stenar kan göra att streck går förlorade.

**Återskapa svaga detaljer med AI** gör en ny tolkning när du godkänner beskrivningen. Modellen kan hitta på detaljer. Välj den direkta omvandlingen om prickarnas ursprungliga lägen eller motivets exakta utseende är viktigt.

## Skapa under tiden du designar

Öppna **Skapa med AI** direkt ovanför plagget.

- **Fri AI-bild** skapar en ny illustration. Beskriv motivet och välj **Skapa AI-bild och strassförslag**. För en ny tolkning av ett foto, lägg till en referens och välj **Skapa ny AI-bild från min bild**. Draw Things kan ändra detaljer.
- **Exakt text** gör ett namn eller ett ord till strass. Skriv ordet och välj **Visa texten i strass**.
- **Arabiska namn** använder Tajawal Bold automatiskt. Prova **Skriv ”حبيبي”** i Crystal. Öka bredden om bokstävernas prickar saknas. Lägg siffror och latinska bokstäver i egna lager. Vokaltecken och blandad textriktning i samma lager saknar stöd.
- **Text → Matcha från foto** visar tre alternativ. Skriv ordet exakt som det står och välj ett rakt, tätt beskuret foto av en rad med latinska bokstäver. Du kan prova typsnitten på en båge eller välja **Rita en textbana**.
- **Strassmotiv** skapar redigerbara former. Beskriv en form och välj **Skapa strassförslag**.
- **Egen bild** utgår från bilden du väljer. **Förenkla med lokal AI** kan ge en annan teckning när originalet har för många detaljer.

Spara en egen kopia under **Projekt → Spara projektfil**. Använd **Öppna Studio 3-fil** för att läsa in den igen. Webbläsarens automatiskt sparade utkast kan försvinna om du rensar webbplatsdata.

## Verkstad

- **Mönsterdel** upprepar ett eller flera lager längs en bana, i en krans eller på en yta. Frigör en kopia för att ändra bara den. Välj **Stenrad** för storlek, färg och mellanrum längs samma bana.
- **Plaggdelar** visar måttkällan. Granska passpunkterna, markera fria områden och kontrollera förslaget för båda sidor. Du kan prova ärmtext och separat nacketikett på en överdel eller heltäckande jeans.
- **Passning** hjälper dig att kombinera vinyl och strass. Granska färger och placering på passmallen. Kontrollera att vinylen vänds en gång och att stenarna ligger rättvända. Om en HTV-källa har ändrats behöver du hämta den nya versionen eller frigöra kopian.
- **Tekniker → Läs Pins.csv** visar nya källor, dubbletter och fel innan du sparar. Välj en källa, lägg till en egen anteckning eller en stillbild från Inspiration och välj **Spara egna inställningar**. Prova en ny form och spara tekniken. För att flytta den, välj **Projekt → Flytta profil → Teknikbibliotek**. Då följer privata länkar och texter med. Bilder har ett separat val.
- **Välvda ytor** ger en pappersmall för häl och hattbrätte. Skriv ut i 100 procent och mät kontrollstrecket på 50 mm. Prova passformen före skärning. Spegelbitar, fjäll och pärlor ger monteringsritningar med färgnyckel.

## Fler arbetsflöden

Kontrollera tidigare sparade spegelpar på ryggen av en hoodie före skärning. Speglingen följer nu plaggets mittlinje.

- **Bibliotek → Inspiration** sparar egna bildkopior lokalt i den här webbläsaren. Lägg till taggar och en samling. Välj **Använd för strass** för en direkt mall eller **Använd som AI-referens** för en ny tolkning. Behåll alltid egna originalfiler.
- **Egen bild → Räta upp och beskär** låter dig markera fyra hörn på ett plant tryck. Ange båda måtten om du känner dem. Granska kopian innan du använder den. Justera böjningen för ett lätt böjt tryck. Veck i tyget kan fortfarande påverka bilden.
- **Kombinera med en annan bild** ger två lager. Välj varsin förlaga och granska bildparet. Byt ordning eller placera dem ovanför varandra.
- **Blanda två referenser** visar en gemensam bild för Draw Things. Välj hur bilderna ska kombineras, beskriv ditt motiv och klicka på **Skapa AI-bild från två referenser**. Fäst en favorit för att kunna jämföra. **Behåll som två lager utan AI** går tillbaka till två separata motiv.
- **Bibliotek → Inspiration** kan uppskatta färger, kontrast och detaljnivå i dina valda bilder och favoriter. Granska stilförslaget och välj själv när du vill använda det. **Glöm min stil** behåller bilderna.
- **Plagg** tar ett eget foto för varje sida. Välj **Egen kontur**, markera ytterkanten och ange hela den markerade ytans bredd och höjd. Klicka på **Använd mått och foto**. Mät på plagget. Kontrollera särskilt sömmar, fickor och dragkedja om du använder **All-over**.
- **Exportera → Placering** visar båda plaggsidorna. **Skärark** visar varje ark. **Material & lager** använder dina uppgifter. Granska åtgång och kostnad innan ett uttag. Varje webbläsarprofil har egna uppgifter.
- **Exportera → Namnlista** kräver ett synligt, olåst textlager. Klistra in namn eller välj en CSV med upp till 25 namn. Kontrollera varje resultat och hämta separata redigerbara projekt.
- **Exportera → Kollektion** kontrollerar ditt motiv på upp till 25 val av plagg och storlek. Granska vilka som ryms. ZIP-filen innehåller redigerbara projekt. Öppna varje projekt för att kontrollera och exportera skärarken.
- **Projekt → Flytta profil** låter dig välja vad som ska följa med. Hämta filen, läs in den på den andra datorn och granska resultatet för varje del. Filen är okrypterad och kan innehålla dina bilder. Håll den privat. Installera egna typsnitt och AI-modeller separat.
- **Exportera → Provskärning** håller ordning på fysiska prov. Kontrollera både hål och passning. Du väljer själv om provmåtten ska användas vid export. En kalibrering måste klara hela kontrollen igen.

Se även [de 51 användningsfallen](STUDIO3_USE_CASES.md).

## Bygg på en ny dator

Kör följande i projektmappen med Node och npm installerade. Första installationen av paket kräver nätverk.

```sh
npm ci
NEXT_PUBLIC_STUDIO_PRIVATE=1 NEXT_PUBLIC_SYNC_ENABLED=0 NEXT_TELEMETRY_DISABLED=1 npm run build
NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SYNC_ENABLED=0 node scripts/local-design/start.mjs
```

Genvägen använder det färdiga bygget. Lokala modeller och privata bibliotek ingår inte i Git. Servern letar efter modeller i `../work/local-design` eller `STUDIO_MODEL_DIR`. Modellstatus visas i verktyget. Bildkonvertering, text och former fungerar även utan modell. Mer om bakgrunden finns i [underlaget](STUDIO3_RESEARCH.md) och [beslut 0157](decisions/0157-studio3.md).
