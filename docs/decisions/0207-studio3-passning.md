# 0207 · Passning mellan vinyl, tryck och strass

## Bakgrund

När två färger skärs på olika ark och båda plaggsidorna används måste en utskärning i logotypen hamna på samma ställe även efter vändning. Ett nytt lokalt utkast i Studio 3 kan också göra en tidigare granskning i Kombinera inaktuell.

## Beslut

**Passning** utgår från det aktuella plagget. X mäts från mittlinjen åt höger, Y från överkanten nedåt. Varje sida har egen nollpunkt. Återanvänd den fysiska placeringen i produktionens `guide/placering-mm.json` och låt färdiga skärark behålla sina ursprungliga mått. Använd opackade ark vid passning.

Alla passmallar på samma sida får samma ram och tre kryss utanför motivet. Krysset uppe till vänster har två grannar, ett till höger och ett nedanför. Visa koordinater i millimeter och spara även deras beräknade lägen relativt skärarket, även utanför dess kanter. Skärfilerna innehåller enbart hål eller vinylkonturer. Tryckoriginalet är rättvänt och saknar kryss. Använd det som alternativ till den färgseparerade vinylen. En passmall visar den slutliga riktningen med samtliga ark efter vändning.

Vänd vinylens X-koordinater en gång runt färgarkets mitt. Y-koordinaterna och stenmallarnas riktning bevaras. Om samma färg förekommer i flera lager styr skärningsytorna mellan färgerna vilken ordning arken ska ha. Vid motstridig ordning behöver användaren ändra lagerföljden eller placeringen. Färgark med motiv större än 287 × 577 mm får ett fel med sida, färg, mått och berörda lager. Ett fel på endera sidan stoppar hela paketet.

Glipan gäller mellan vinyl och hålkant på båda sidor. En manuell flytt intill strass utgår från motivens yttre ramar på vald sida. Den faktiska glipan kan vara större vid exempelvis en sned kant. Kontrollera även avståndet till varje hål när provdiametern ändras. Nya strasskonturer sparar en koppling till källans geometri och text. Flytt av ett helt par bevarar den relativa placeringen. Vid ändrad källa får användaren räkna om konturen eller frigöra den. Äldre fristående konturer saknar koppling.

## Överlämning

HTV överför en sparad zon i taget efter godkänd förhandskontroll. Bevara synliga färgytor, rotation, spegling och skala. Beräkna slutna former med HTV:s fyllnadsregel före övergång till Studio 3. Text blir konturer och den redigerbara texten finns kvar i HTV. Att frigöra en kopia bevarar de lokala lagren. Passning och Kombinera kontrollerar kvarvarande kopplingars ändringstid och lagerinnehåll. Användaren får frigöra den gamla kopian eller ta bort dess lager och hämta om zonen.

Kombinera läser sparade utkast från samma lokala databas som Studio 3. Länken bär projektets nyckel och revision. Kontrollera både revision och hela projektinnehållet vid återgång till fliken och igen före nedladdning. Kräv ny granskning vid ändring och stoppa exporten om projektet försvunnit. Flödet för Studio 2 finns kvar.

## Verifiering

`tests/studio3RegistrationGeometry.test.ts`, `tests/studio3Registration.test.ts` och `tests/studio3RegistrationPanel.test.ts` provar bland annat en asymmetrisk logotyp med två färger, 180 mm sammanlagd vinylbredd, en utskärning, 8 mm glipa och SS6 samt SS10. Läs tillbaka skärfilernas positioner, vänd tillbaka vinylens X och jämför med de rättvända koordinaterna. Kontrollera för stor vinyl, inaktuell textkontur, ändrad HTV-källa, ändrad motsatt plaggsida och borttaget projekt. Fysisk passning, maskinens mått och materialet måste fortfarande verifieras med provskärning.
