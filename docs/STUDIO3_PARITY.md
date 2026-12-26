# Studio 3 · vilka verktyg går att använda själv?

Du kan dölja Crystal i **Projekt → Visa Crystal**. Börja med **Plagg** och välj sedan ett verktyg i sidolisten. I ett smalt fönster kan du rulla verktygsraden i sidled. Verktyget **Stenar** ändrar enskilda stenar. **Lager** ändrar hela motivets inställningar. **Ordna** arbetar med flera lager samtidigt.

## Från Studio 2 till Studio 3

**Hitta verktyg** i överkanten eller ⌘/ (Ctrl+/) söker bland verktygen i alla paneler. Sök exempelvis på *söm*, *mask*, *stansa* eller *Pinterest*. Enter öppnar första träffen. Du kan även använda pil ned och välja en annan träff.

Tabellen jämför uppgifter och resultat. Den bygger på verktygslistan i `studio2/app.js`, menyerna i `studio2/operations.js`, `studio2/library4.js`, `studio2/draw4.js`, `studio2/canvasTools.js`, `studio2/planner.js` och redigeraren i `app/studio3`. Kontrollkolumnen anger var funktionen finns i Studio 3. En kodgenomgång kan inte verifiera hur en färdig mall passar ett verkligt plagg.

| Uppgift i den gamla studion | Manuell väg i Studio 3 | Kontroll |
|---|---|---|
| Markera, flytta, rotera, duplicera, låsa, dölja och ordna lager | Klicka på motivet eller välj **Lager**. Använd handtagen, pilknapparna eller **Exakt position**. | `Canvas.tsx`, `Inspector.tsx` |
| Linjaler, rutnät, magnet och hjälp | G, L och M styr rutnät, linjaler och magnet. Alt under drag frigör magneten. Tryck ? för kortkommandon. | `drawing/ViewAids.tsx`, `drawing/snap.ts` |
| Frihand, Rak linje, Båge, Ellips, Strössel, En sten, Följ söm, Sudda | Öppna **Rita**. Verktyget visar inställningarna för valt läge. En söm kan markeras med tre punkter och justeras på plagget. | `drawing/Draw.tsx`, [beslut 0188](decisions/0188-studio3-manual-drawing.md) |
| Utjämning, Spegla, Håll isär, avstånd, stenstorlek och färg | **Rita** visar val för den aktuella penseln. Extra mellanrum läggs ovanpå materialets grundavstånd. Ett spegelpar delar original. | `drawing/model.ts`, `drawing/recipe.ts` |
| Sten för sten och korrigering av ett område | **Stenar → En sten** eller klicka i stenkartan. Välj sten med nummer eller pilar, justera X/Y, byt färg eller storlek, ta bort. **Lasso** väljer på plagget. Bekräfta efter jämförelse. | `layout/StoneTools.tsx`, `layout/stoneEdit.ts` |
| Mönster längs en linje, ringar, upprepning och blandade storlekar | **Mönster** bygger en egen placering. Välj yta, ett penseldrag eller ett markerat område. Spara en favorit eller redigera ett nytt mönster igen. | `pattern/PatternPanel.tsx`, [beslut 0187](decisions/0187-studio3-pattern-builder.md) |
| Former, kontur, fyllning och toning | **Former** ger grundformen. **Bibliotek → Tekniker** jämför två fyllningar på en form med samma storlek. Spara tekniken eller lägg formen som ett redigerbart lager. | `Panels.tsx`, `ideas/TechniqueLab.tsx` |
| Heltäckande placering och fria ytor | **All-over** med färg, storlek, täthet, stengräns och skydd för sömmar och fickor. Granska skyddet på det egna plagget. | `Panels.tsx`, `preview/mask.ts`, `changeGuard.ts` |
| Markera flera, gruppera, vända, ordna, rikta in och fördela | **Ordna** listar synliga olåsta motiv på samma sida. Välj lager, måttenhet och avstånd. En enkel form kan få separat bredd och höjd. Låsta och dolda lager står kvar under gruppförflyttning. | `layout/LayoutPanel.tsx`, `layout/arrange.ts` |
| Förena, Subtrahera, Korsa, Exkludera, Skära och Platta till | **Ordna → Kombinera lager**. Slutna konturer av samma material kombineras i lagerordning. Skär två överlappande former i delar på rad med 5 mm mellanrum. Platta till samlar strass med befintliga lägen, färger och storlekar. Originalen sparas dolda. | `layout/combine.ts`, `tests/studio3CombineLayers.test.ts` |
| Strasstypsnitt och stencils | **Text → Strasstypsnitt** visar båda Studio 2-samlingarna, registrerade alfabet, egna tecken, formbar text och klippark. | `alphabets/` |
| Text, teckensnitt och text på bana | **Text** för korrekt stavning, val av typsnitt och bana. Kombinera med ett separat motiv eller välj vinyl och lägg en strasskant. Arabisk text har egna kontroller. | `lettering/`, `Inspector.tsx`, `arabic.ts` |
| Ateljé, uppladdning, referensbilder och prickmallar | **Egen bild** tolkar filen direkt. Jämför detaljer, kontur och fyllning. För en färdig prickbild finns **Befintliga prickar**. **AI-bild** öppnar också redigerbara strassmotiv, exakt text och fri bildgenerering. | `ideas/IdeasPanel.tsx`, `ideas/Conversion.tsx`, `ideas/PatternConversion.tsx` |
| Motivbibliotek, sökning, favoriter, egna samlingar och provplacering | **Bibliotek → Motiv**. Navigera med pilar, Home och End. F växlar favorit, S öppnar motivsamlingar och P lägger till eller tar bort ett jämförelsealternativ. Prova upp till tre motiv på aktuellt plagg, ett i taget. **Hela plagget** använder samma skala. **Närbild** fyller förhandsvisningen. | `ideas/Library.tsx`, `ideas/TryOn.tsx`, `apply.ts` |
| Välj rätt storlek och hitta en mall som ryms | Öppna **Filter och sortering**. Filtrera på tagg, grundstorlek, kvalitet, mått, antal, lagersaldo och zon. Öppna ett kort för att prova en annan stenstorlek eller minsta mått för en befintlig prickmall. | `ideas/SearchOptions.tsx`, `ideas/libraryFilters.ts`, `tests/studio3LibraryFilters.test.ts` |
| Dra ett motiv från biblioteket till en särskild punkt | Dra kortet till en ledig yta. Alternativt öppnar du kortet, lägger till motivet och finjusterar med pilar eller **Exakt position**. Kopior med utelämnade stenar kräver först granskning via kortet. | `ideas/libraryDrop.ts`, `Canvas.tsx`, `tests/studio3LibraryDrop.test.ts` |
| Plagg, mått, bild av eget plagg, fram och bak | **Plagg** har passform, kategori, storlek, färg och placering. Justera egna mått och kontur per sida. **Foto & 3D** visar resultatet med olika vinklar och ljus. Ett eget foto ger en uppskattad relief. | `Panels.tsx`, `preview/PhotoEditor.tsx`, `preview/Preview.tsx`, `preview/space.ts` |
| Projekt, kopia, återställning och lokala inställningar | **Projekt** har lokala utkast, projektfiler och valbar profilöverföring. Ångra med ⌘/Ctrl + Z. En profilfil kan innehålla valda bilder och källänkar. | `storage.ts`, `profile/file.ts`, `profile/transfer.ts` |
| Materialåtgång, lager, provskärning, ark, namn och kollektion | **Exportera** kontrollerar båda sidor. Under **Skärark** kan du välja ark, kantmarginal, **Packa hela grupper** och **Fäst lager ihop**. Standardläget behåller motivens inbördes lägen. Kontrollera varje provfil fysiskt. | `production/Production.tsx`, `production/Mat.tsx`, `export.ts`, `tests/studio3Mat.test.ts` |

## Pinterest och en egen teknikbank

1. Öppna **Bibliotek → Inspiration → Pinterest**. Lägg till eller ändra en tavellänk. Klick på länken öppnar Pinterest på nätet. Välj en lokal samling för att arbeta offline.
2. Släpp sparade bilder i samlingen. Ange vid behov källa, namn, taggar och favorit. En tavellänk i sig innehåller ingen lokal bild.
3. Öppna en bild och välj **Prova en teknik från bilden**. Färg, täthet, namn och taggar ger en utgångspunkt som du kan ändra. Prova exempelvis koncentriska ringar mot spiral. Koppla tekniken till bilden eller placera den på plagget.
4. Välj **Egen bild** om pricklägen eller detaljer från själva bilden ska överföras. För en ny form med samma uttryck använder du **Tekniker** eller **Mönster**.

Inga pins hämtas automatiskt. Profilen använder lokalt valda exempel och tränar ingen modell. Tavellänkar kan exporteras separat som JSON. Egna motivsamlingar och fristående teknikfavoriter bor i webbläsaren på aktuell adress. Se [beslut 0189](decisions/0189-studio3-manual-inspiration.md).

## Vad kan jag göra utan Crystal?

| Exempel på önskemål till Crystal | Gör så här för hand |
|---|---|
| ”Lägg ringar runt mitten och glesa ut mot kanten” | Öppna **Mönster** för ringavstånd och mittsten. Jämför koncentriska ringar med radiell toning i **Tekniker**. |
| ”Spegelvänd över till höger bakficka” | Välj placering på **Plagg**, lägg motivet och slå på **Spegelpar** i **Lager**. Använd **Vänd** för att vända ett enda motiv. |
| ”Ta bort 20 procent här och byt resten till rubin” | **Stenar → Lasso → Glesa ut**. Godkänn och markera på nytt för att byta färg. Spegelkopian följer automatiskt. |
| ”Rensa ströstenar och håll en budget” | **Stenar → Hela lagret** eller **Lasso**, sedan **Rensa ströstenar** eller **Anpassa till gränsen**. Stengränsen här inkluderar spegelkopiorna. |
| ”Flytta upp 2 cm och gör motivet 15 procent större” | Använd **Ordna** för en förflyttning med minusvärde. Ange den nya bredden i **Lager** och kontrollera placeringen. |
| ”Behåll ögon och mun i porträttet” | **Egen bild → Detaljer → Prioritera ögon och små detaljer**. Markera själv eller använd lokala förslag, granska och justera. I den redan lagda bilden kan enskilda stenar redigeras med **Stenar**. |
| ”Lägg en vinyltext med kant av SS6” | **Text → Vinyl**. Markera lagret, välj kontursten och avstånd och lägg kanten som ett nytt lager. |
| ”Byt dekoration och välj mer detaljer” | För redigerbara strassmotiv finns **Stil**, **Dekor**, **Detaljnivå** och **Ny variant av motivet** i **Lager**. |
| ”Visa var det blir för tätt och vad det kostar” | Kontrollera varningar under **Lager** och **Exportera**. Öppna **Material & lager** för egen prislista, antal och lagerstatus. |

## Avgränsningar

- Fria bildförslag från text behöver en installerad bildmodell. Automatisk bildkritik, konversation och planering i flera steg hör till Crystal. Fem automatiskt föreslagna helhetsvarianter motsvaras manuellt av egna lager, kopior och stegvisa jämförelser. Det finns ingen generell manuell knapp som reproducerar ett enskilt AI-svar.
- En befintlig prickmall saknar ofta en redigerbar geometrisk beskrivning. Ett ingrepp i individuella stenar skapar en kopia med fasta punkter om ursprunget är parametriskt. För andra ändringar kan du återgå till originalet i **Lager**. Använd **Ångra** när båda behöver återställas samtidigt.
- Markera två lager i **Ordna**. **Behåll stenar i masken** och **Stansa ut med övre lagret** använder en sluten form eller ett annat stenlager som mask. Stenarna i det undre lagret behåller läge, färg och diameter. Vid maskning med stenar kan du öka räckvidden. **Platta till** sammanför befintliga stenlägen. **Förena** arbetar med konturer. Rasterbilder behöver omvandlas till stenar eller konturer först.
- **Projekt → Öppna Studio 2-projekt** läser äldre filer och lokala versioner som fristående kopior med fasta stenlägen. Enkla strassord med känd källa kan också öppnas med **Redigera strasstext**. Originalets text och formparametrar finns kvar i arkivet. På en tom yta eller ett eget foto centreras stenarna på en T-shirt i samma skala. Bekräfta mått, sida och placering på nytt.
- Pinterest-länkar och bildfiler kan importeras tillsammans. Verktyget hämtar inga bilder från dina tavlor på egen hand. För att flytta projekt, bilder, tavlor och teknikfavoriter till en annan lokal adress, använd **Projekt → Flytta profil**.
- Biblioteksfilter utgår från grundmotivet och katalogens uppgift om mått. Lagersaldot jämför storlek för ett exemplar över alla färger, utan reserv. Kontrollera slutlig placering på plagget samt exakt färg, reserv och antal under **Exportera**. Motiv som kräver särskild granskning kan sakna tillförlitliga mått i filtret.
- Klädernas standardmått, skydd, tyg och djup är uppskattningar. Kontroll mot det egna plagget och provskärning behövs före produktion.

Se [51 användningsfall](STUDIO3_USE_CASES.md) för den bredare testkartan. Tabellen ovan kompletterar den med manuella vägar. De särskilda testerna för den här omgången omfattar `studio3ManualPanel`, `studio3Pinterest`, `studio3ManualStones`, `studio3CombineLayers`, `studio3Pattern`, `studio3Drawing`, `studio3CanvasGuides`, `studio3Arrange`, `studio3Mat` och `studio3Turntable`.
