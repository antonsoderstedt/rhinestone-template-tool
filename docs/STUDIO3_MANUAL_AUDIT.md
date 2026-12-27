# Studio 3 · slutkontroll av plagg och manuella verktyg

Den 26 december 2026 kontrollerades det lokala bygget på Mac med [Studio 3](http://localhost:3033/studio3). [Verktygsguiden](STUDIO3_PARITY.md) beskriver var funktionerna finns, inklusive de skillnader som finns kvar jämfört med Studio 2.

## Fynd och omtest

| Situation | Korrigering | Kontroll |
| --- | --- | --- |
| Ett ryggfoto med vidare kontur syntes på framsidan i 3D. | Plaggfoto, vinyl och stenar för varje sida visas tillsammans när den sidan är vänd mot kameran. | I en separat Chrome-profil syntes 109 398 röda bildpunkter på ryggen. Antalet på framsidan gick från 39 800 till 0. |
| Detaljvyn kunde missa ett motiv på ärmen. | Zoomrutan följer ärmens projektion. Antalet stenar utanför vyn beräknas per sida. | Automatiska tester täcker båda ärmarna på tre modeller, sidbyte och den separata räknaren. |
| En tunn remsa syntes under hoodien. | Beskärningen av båda bilderna slutar mellan mudden och nästa bild i arket. | Kontroll av bildrader, regressionstest och visuell granskning i garderoben. |
| Ett redigerat motiv kunde lämna gruppen när en sten togs bort. | Ersättningslagret ärver gruppen. Vanliga kopior är fristående. | Ett spegelpar gick från 472 till 470 stenar. Vid återläsning i minnet följde alla fyra synliga lager med vid flytt. Det dolda originalet låg kvar. |
| Den lokala modellen kunde misstolka ett uttryckligt färgval. | Crystal bevarar angiven färg innan en fri idé skickas till språkmodellen. | Båda knapparna gav ett förslag på ”Gör den rosa” utan modellanrop. Ollama gav förslaget ”20 % färre stenar” på ”Det känns lite plottrigt här”. |

Två oberoende granskningar omfattade bland annat de asymmetriska fotona, gruppredigering, sparande och provexport. En separat testkörning kontrollerade två exemplar med 472 hål per plagg. En full rotation påverkar varken designens arbetssida eller måtten i den plana skärmallen.

## Verifiering

- Typkontroll, ESLint, produktionsbygge och Git-kontroll av ändringarna gick igenom. Byggverktyget varnar sedan tidigare för dynamisk filläsning i SVG-alfabetet. Kontrollera paketeringen innan en extern driftsättning.
- Vitest körde 411 testfiler. 5 157 tester godkändes och 53 hoppades över.
- Playwright körde 49 godkända tester i Chrome mot det färdiga lokala bygget. De omfattar såväl mobil bredd och reservvy utan WebGL som sidbyte, PNG, bilddetaljer, mönster, text och produktion. 3D-testerna kördes med mjukvarurendering.
- Testerna för manuella funktioner använde avstängd modellstatus. Flera AI-tester använder simulerade svar. Den lokala tjänsten kontrollerades även separat med ett riktigt Ollama-anrop. Materialbilderna togs fram lokalt med Draw Things och finns i bygget.
- Bilder och länkar till egna inspirationstavlor ligger utanför källkoden. Pinterest öppnas på nätet. Arbetet med lokala bilder kan göras offline.

## Före produktion

Ett eget foto visas med en uppskattad relief. Ett plagg med beräknad form eller en 3D-modell kan avvika från mått och fall på det faktiska plagget. Kontrollera sömmar och placering mot originalet. Fysisk provskärning och transfer återstår.
