# 0183 · En skiss på flera plagg

## Beslut

**Skapa matchande plagg** använder den valda skissen i Crystal. Användaren väljer jeans, hoodie, tygkasse, T-shirt eller keps. Kläderna får vald storlek och accessoarerna standardstorlek. Varje vald modell får ett eget tomt Studio 3-projekt med garderobens mått och tygfärg. Originalprojektet och de sparade utkasten lämnas orörda.

Crystal målar om motivet på den visade sidan av varje modell. Färger, former, eventuell illustration, slumptalsfrö, material och stengräns följer med. Gränsen gäller för varje projekt separat. Den automatiska placeringen använder exempelvis båda byxbenen på jeans. Den ursprungliga bredden, plaggets bilder och mått, en handritad linje eller markering och den tidigare placeringsytan gäller bara originalet. Ingen ny modellbegäran görs.

## Hämta och kontrollera

Varje plagg går igenom samma beräkning av hål, mellanrum, fria ytor och material som förhandsvisningen. Studio kontrollerar att projektet kan öppnas och kör produktionskontrollen före paketering. Ett fel i något av projekten stoppar hämtningen och anger plagget som behöver granskas. Användaren får också veta om enskilda motivdelar saknar plats i en i övrigt giltig skiss.

Zip-filen innehåller en redigerbar .studio3.json-fil per valt plagg. Användaren packar upp filerna, öppnar varje projekt och kontrollerar motivets passform och mått innan skärning. Garderobens uppskattade mått behöver stämmas av mot de faktiska plaggen.

[Projekttesterna](../../tests/studio3CrystalSeries.test.ts) öppnar filerna igen och räknar stenarna i varje projekt. [Paneltesterna](../../tests/studio3CrystalSeriesPanel.test.ts) kontrollerar bland annat storleksval, avbrott och byte av skiss.
