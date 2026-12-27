# Studio 3 · Underlag för prototypen

[Teknikplanen för Studio 3](STUDIO3_TEKNIKPLAN.md) följer upp prototypen med prioriterade förbättringar och mätbara kontroller för bildtolkning, kurvor, återanvändbara motiv, text, plagg och tillverkning.

Ett användartest visade tre återkommande problem. Det var svårt att hitta vägen från en idé till en helt ny bild. En uppladdad bild kunde få en orelaterad beskrivning. Ett detaljrikt motiv öppnades med samma lilla bredd och stengräns som en enkel symbol. Slutsatserna nedan bygger på det testet, dokumentationen som länkas här och egna försök i studion. Vi har inte jämfört produkterna i ett praktiskt prestandatest.

## Arbetsytan och plagget

[Cricuts plaggmallar](https://help.cricut.com/hc/en-us/articles/360009548273-Using-Templates-in-Design-Space) fungerar som storleksstöd. [Attach](https://help.cricut.com/hc/en-us/articles/360009380514-How-to-use-Attach-in-Design-Space) håller ihop placeringar på skärmattan. Vi använder samma mått genom arbetsgången och sparar placeringar per plaggsida. Skärfilerna innehåller enbart de delar som ska skäras. Nästa praktiska kontroll är att passa ihop två ark på det riktiga tyget.

[TRW Design Wizard](https://www.therhinestoneworld.com/trw-design-wizard-rhinestone-design-software) ger exempel på hur en form kan följas med strass och visas på ett plagg. Illustrators [frihandspenna](https://helpx.adobe.com/illustrator/desktop/draw-shapes-and-paths/draw-shapes/draw-freeform-paths-with-the-pencil-tool.html) och [spegling](https://helpx.adobe.com/ca/illustrator/desktop/paint-and-fill/create-and-edit-patterns/create-mirror-repeats.html) ger stöd för att spara en redigerbar kurva. I studion kan samma penseldrag ge en mjuk rad, en dubbelrad eller ett speglat par. Kontrollera även det minsta avståndet i en snäv böj och där två speglade rader möts.

## Tre typer av bildunderlag

- **En färdig prickbild.** Prickarnas lägen bär redan motivet. Läs varje centrum och räkna ut det minsta fysiska avståndet. Jämför hur stor en synlig sten blir i förhållande till hela motivet. Håldiametern styr skärningen. Se [prickanalysen](STUDIO3_DOT_PATTERN.md).
- **Ett porträtt.** En jämn fyllning kan stänga ögats ljusa springa. [Secords arbete om punktfördelning](https://adriansecord.com/stippling) visar hur täthet kan återge toner. [OpenCV:s beskrivning av kantdetektering](https://docs.opencv.org/4.11.0/d7/de1/tutorial_js_canny.html) visar hur trösklar påverkar tunna kanter. Vår [detaljmetod](STUDIO3_PORTRAIT.md) använder lokal kontrast, avstånd till fria ytor och prioritering av tunna drag. Prova flera fysiska bredder med samma stenar och granska även mellanrummen.
- **En ny illustration.** Använd den lokala bildmodellen när motivet får förändras. [Ollamas strukturerade svar](https://docs.ollama.com/capabilities/structured-outputs) kan styra ett begränsat recept. [Bildtolkning](https://docs.ollama.com/capabilities/vision) kräver en modell med bildstöd. Studions textmodell tolkar text. Direktkonvertering av bilder kräver ingen modell. Ord som måste stavas exakt får ett eget textlager.

## Vad som återstår att mäta

Jämför samma motiv i fysisk skala före och efter pressning. Kontrollera särskilt kontrasten kring ögon och mun, hålpassningen i flocken och passningen mellan ark. Dokumentera stenparti, material och maskininställning för varje prov. Ett fotografi eller en 3D-vy kan hjälpa med placering och proportioner. Tygens verkliga fall, färg och reflexer behöver bedömas på plagget.
