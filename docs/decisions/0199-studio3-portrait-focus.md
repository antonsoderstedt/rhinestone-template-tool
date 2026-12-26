# ADR 0199 · Prioritera porträttets linjer vid en stengräns

## Behov

En pupill kan försvinna när antalet stenar minskas efter placeringen. Även ett ögonlock som finns i förhandsvisningen utan stengräns kan bli enstaka spridda punkter. Den tidigare gallringen i Detaljer tog hänsyn till hur många andra stenar som fanns intill en sten. Den saknade information om vad den stenen återgav i bilden.

## Beslut

Reservera en mittpunkt för kompakta, fyllda öar som är något större än ett stensteg. Lämna tunna streck och ihåliga öar till den vanliga linjeberäkningen. Varje plats måste fortfarande klara samma kontroll av avstånd och kantmarginal.

Använd bildanalysen i [ADR 0194](0194-studio3-portrait-study.md) för urvalet i **Detaljer** och **Porträtt · linjer och skuggor**. Gå igenom alla smala streck och mellanrum i bilden. Ett streck som är smalt i båda riktningarna får särskilt hög vikt. Om ett hål riskerar att täcka mitten av ett ljust mellanrum sänks vikten. Breda partier behåller en del av stenarna så att motivet fortfarande har en silhuett. Den manuella markeringen av exempelvis ett öga påverkar fortsatt fördelningen.

Urvalet sker i bildens koordinater innan ett nytt lager centreras. En direkt import eller ny beräkning vid ändrad bredd använder samma metod som förhandsvisningen. En redan sparad placering räknas aldrig om automatiskt. Gallringen flyttar inga stenar och ändrar aldrig håldiametern. När de önskade skuggorna ryms används den tidigare tongallringen.

## Kontroll

Testet `studio3PortraitStock` innehåller två små pupiller, ögonlock, ögonbryn, söm, stygn och större mörka partier. Med SS6, 210 mm bredd och högst 300 stenar gick det syntetiska provet från 11 till 99 procent återgivna linjeprover. Testet kontrollerar varje pupill och punkter på båda ögonlocken separat, även efter byte av bredd och stenstorlek. Ett helt projekt ger en skärfil i millimeter med 300 cirklar och 2,54 mm håldiameter.

Fler synliga linjer kan samtidigt ge färre fria mellanrum. Kontrollera båda mätvärdena och förstora motivet före skärning. Procenttalen mäter enskilda bildprover. Visuell likhet, faktisk hålpassning och överföring till tyg måste fortfarande bedömas separat.
