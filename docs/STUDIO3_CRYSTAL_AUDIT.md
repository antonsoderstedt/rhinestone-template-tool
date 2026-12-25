# Crystal i Studio 3 · lokal verifiering

Granskningen gäller den privata versionen på `codex/rhinestone-studio-3`. [Så använder du Crystal](STUDIO3.md#skapa-med-crystal) och [52 exempel att kopiera](STUDIO3_CRYSTAL.html).

## Det som testades på Mac

Chrome kördes med en separat profil och med externa webbanrop blockerade. Bildanalys med Qwen3-VL 4B, texttolkning med Qwen3 4B och bildgenerering med Draw Things kördes lokalt. Inga betalda AI-tjänster användes. Testerna med riktiga modeller hölls åtskilda från webbläsartesterna med kontrollerade modellsvar.

| Uppgift | Kontrollerat resultat |
| --- | --- |
| Granska arbetsytan | Crystal visade modellens observation och förslag som kunde granskas och ångras. Både stor och smal skärm testades. |
| Framhäv ögon | I det provade SS6-motivet fick 67 av 1 599 stenar ny färg. Samtliga positioner och storlekar bevarades. Bildmodellen föreslog andra punkter än den lokala detektorn. Crystal behöll ringarna och bad om granskning. |
| Båda byxbenen | Fem redigerbara alternativ och en rekommendation från den lokala modellen. Projektet Stjärnfall behöll tidigare motiv och hade 25 lager efteråt. |
| Hela hoodien | Fem redigerbara alternativ. Fram och bak kunde granskas före godkännandet. Nattblom öppnades igen med 18 lager. |
| Stil från bild | Lokal analys av en bildfil och nytt motiv med Draw Things. Bildmodellen fick stilord utan källbilden i det provade standardflödet. |
| Stilminne | Aktivt godkännande, omladdning, avstängning och radering. Vid byte eller radering kontrolleras automatiska stilord inför varje nytt bildanrop. |
| Flera ändringar | Färg, förflyttning och rotation i ett förslag. Ett ångra återställde utgångsläget. |
| Projektfiler | Tre sparade exempel öppnades i en tom profil och exporterades igen med identiskt lagerinnehåll. Privata bilder och projektfiler ingår inte i kodförrådet. |

## Oberoende granskning och omtest

Tre granskare kontrollerade arbetsflöden, plagg och ögonområden samt lokal AI. De använde separata reproduktioner, kodgranskning och testloggar. Följande fel rättades och kontrollerades igen.

- Önskemål om att byta ögonfärg kunde färga om ett helt lager. De leder nu till två avgränsade områden. Citerade ord förblir text.
- Ett stilbyte kunde ändra innebörden av ett tidigare AI-val. Förslaget behåller nu de valda åtgärderna. Minnen utan palett behåller fungerande miniatyrer.
- Automatiska stilord kunde leva kvar efter att minnet raderats under en översättning. Nästa bildanrop stoppas om orden har ändrats. Manuellt valda ord hör till det aktuella utkastet.
- Modellens underlag kunde innehålla lagernamn från placeringsfel. Underlaget anger nu endast antalet fel.
- Semikolon, radbrytningar, citattecken och upprepade mått kunde ge ofullständiga förslag. Tydliga steg körs i ordning. Tvetydiga upprepningar och felaktiga citat i en serie stoppas före godkännande.
- Ett tomt installationsmål för `--vision-only` kunde starta en onödig nedladdning. Installationen kontrollerar först Ollamas signatur och textmodellens manifest och filer. En tom mapp stoppades innan några filer skapades. En befintlig installation verifierades på nytt.

En fjärde granskare testade slutversionen och hittade att frågeform och citattecken runt ett område kunde gå förbi ögonverktyget. Skyddet skiljer nu mellan ett citerat mål och text som ska skrivas. Granskaren kontrollerade rättningen i 15 fall. I separata webbläsarprofiler kördes ”Hur gör jag ögat blått?”, ”Hur gör jag pupillerna blå?”, `Gör bara ”ögonen” blå` och ”Ändra ögonfärgen till rosa”. Varje körning ändrade samma 67 stenar, behöll geometrin och kunde ångras.

## Automatiska kontroller

| Kontroll | Resultat |
| --- | --- |
| Typkontroll, lint och privat produktionsbygge | Godkända. Next rapporterade en befintlig varning om dynamisk filåtkomst för SVG-alfabet. |
| Vitest | 4 982 godkända, 38 villkorade tester i `papercraftAnimals.test.ts` överhoppade. Samtliga 386 testfiler godkända. |
| Chrome, statiskt bygge med tillfällig lokal Worker och testdatabas | 168 av 168 godkända. Efter den sista ändringen i kommandotolken kördes de 17 berörda Crystal-testerna om och alla godkändes. |
| Chrome, privat Studio 3 på port 3033 | 40 av 40 godkända. Delar av denna svit ingår även i det statiska testet. |
| Placering | 745 kombinationer av plagg, storlek, sida och förslag kontrollerade digitalt. |
| Startfil | Mac-startfilen öppnade rätt bygge. Alla 22 skript matchade och de tre lokala modellfunktionerna rapporterade att de var redo. |
| Exempelguide | Alla 52 fraser hittade en lokal funktion eller vägledning. Kommandon som ändrar lager förutsätter ett passande projekt och en giltig markering. |

## Kvar för fysisk kontroll

Modellen kan tolka en bild fel. Kontrollera särskilt markeringarna för ögonen. Plaggförslagen är byggda av redigerbara former, och lokal AI kan rekommendera ett alternativ och en palett. Projektfilerna är arbetsunderlag. Kontrollera mallens mått, hålstorlek och material med en fysisk provskärning före produktion.
