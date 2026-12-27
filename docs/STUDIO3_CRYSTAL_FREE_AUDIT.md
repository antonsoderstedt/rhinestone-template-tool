# Crystal i Studio 3 · Slutkontroll av Skapa på plagget

Kontrollen gäller den lokala Studio 3-versionen på grenen `codex/rhinestone-studio-3`. Den omfattar redigerbara lager, lokal AI och digitala skärfiler. Provskärningen på det verkliga materialet återstår.

## Åtta delar som provats

| Område | Prov och resultat |
| --- | --- |
| Egna mönster | Kurvor, konturer, upprepningar, strödda fält, ringar, negativa ytor och flera stenstorlekar. Läget bara frihand kräver kontrollpunkter även vid tillägg. |
| Text på plagget | En jeansidé med slingor, stjärnor och fjärilar gav sex nya lager. Variantskiften och de exakta ändringarna i provet krävde inga nya modellanrop. |
| Plagg och ritning | På 39 modeller provades ett mönster med slinga och stjärnor i alla storlekar, på båda sidor, med nio typer av placering. Samtliga 2 634 tillgängliga kombinationer gav en godkänd produktionsplan och korrekt antal stenar. Ytterligare 1 074 kombinationer saknade motsvarande yta. Lasso, egen linje och kalibrerade plaggfoton provades separat. |
| Referenser och illustration | Bildanalys av en jeansbild, redigerbara stilord och färger. En lokalt ritad lilja gav 684 nya stenar med detaljer, 560 i kontur och 280 i fylld silhuett. Inverterad ton gav 924 i detaljläget. Samma bild användes vid alla tolkningar. |
| Fortsatt dialog | Fem varianter av samma skiss, byt fjärilar till kors, ändra höger ben, justera totalantal, ångra, godkänn, fortsätt och ändra färg. Fem nya projekt gick att spara och öppna med samma innehåll. |
| Granskning | Qwen3-VL analyserade aktuell sida. Ett förslag om tätare mönster testades på plagget. Plaggskydd, avstånd, tillgängligt antal och produktionsplan kontrollerades separat. |
| Stil och kollektion | Stilminne med aktivt godkännande, HTV med och utan strass, öppna negativa ytor. Tre matchande projekt gick att öppna och exportera. |
| Produktion och drift | Kontroll av omkalibrering, antalet hål, mått i millimeter, produktionsstopp och omstart via den lokala genvägen. Alla 22 JavaScript-resurser som Studio 3-sidan refererade till i slutbygget matchade den lokala servern på port 3033. |

## Oberoende granskning och omtest

Andra granskare än de som skrev funktionerna provade placering och tillverkning, redigering i webbläsaren och svensk texttolkning. En ytterligare granskare kontrollerade hela kedjan med egna reproduktioner. Följande fel korrigerades och omtestades.

- Skärfil för HTV och hybrid behåller negativa konturer. En kalibrering som når fickskyddet stoppas även efter återöppning.
- Skiss, markerad yta och aktiv sida bevaras vid fortsatt redigering. Ändrade inställningar kräver ett uppdaterat förslag. Avbrutna svar får inte skriva över projektet. Mobilvyn kan visa hela plagget medan Crystal är öppen.
- Två färgändringar, två separata undantag och toningsriktningar provades. En ensidig färgändring behöll det andra benet och alla tidigare koordinater.
- Gränsen 1 141 totalt bevarade 669 nya stenar på ett asymmetriskt plagg. Gränsen 1 818 bevarade 1 346 nya stenar på två sidor. Ett lägre tak minskade antalet. Ordet ”extra” i ”extra tät” ändrade inte gränsens betydelse.
- Vid 472 befintliga stenar gav ”max 500 nya SS6-stenar” högst 500 nya. ”Jag har bara 500 SS6 i lager” gav 28 nya. En minskning med 20 procent och högst 650 totalt gav 650 hål, fördelade på 89 fram och 561 bak.
- Ett tillägg i bara frihand begärde nya punkter. Ett simulerat svar med en färdig form avvisades. Ett verkligt lokalt svar med egna punkter accepterades.

## Verifieringsunderlag

| Kontroll | Utfall |
| --- | --- |
| Typkontroll, ESLint, privat produktionsbygge | Godkända. Bygget rapporterade en befintlig varning om dynamisk filsökning i svgAlphabetPath.ts. |
| Vitest | 396 godkända testfiler. 5 080 godkända tester, 38 överhoppade enligt testvillkor. Bland de godkända ingår 169 riktade Crystal-tester. |
| Chrome mot lokal Studio 3 | 46 av 46 godkända. Browserfallen med simulerade modellsvar kompletterades med riktiga modellanrop nedan. |
| Chrome mot lokalt statiskt bygge med Worker | 173 av 174 godkända i helkörningen. Det återstående SS10-fallet överskred tidsgränsen vid ett längre avbrott. Vid omtest av det fallet och Crystal-fallen gick 25 av 25 igenom. |
| Verkliga modeller | Qwen3, Qwen3-VL och Draw Things. Webbläsarproven tillät endast den lokala Studio 3-servern. Inga externa förfrågningar registrerades. Ingen betald modell användes. |

### Kontroll av lokala provprojekt

Efter återöppning kontrollerades varje projekt med ordinarie produktionsplan. Antalet cirklar i skärarken stämde med materiallistan och båda sidornas stenar. Exportarkiven packades upp och jämfördes med ursprungliga filer.

| Exempel | Stenar totalt | Skärark |
| --- | ---: | ---: |
| Jeans med färgade kors | 1 244 | 10 |
| Jeans med fjärilar | 1 862 | 8 |
| Frihand på två ben | 1 500 | 12 |
| Lilja i kontur | 1 032 | 5 |
| Blomsterranka | 2 272 | 16 |
| Matchande jeans M | 774 | 6 |
| Matchande hoodie M | 917 | 2 |
| Matchande tygkasse | 865 | 2 |

## Begränsningar

Variationerna från en skiss bygger på samma grundidé. En ny AI-skiss kan ge ett annat resultat. Frihandstestet med en krönt orm gav giltiga kurvor men en svårigenkännlig figur. Bildmodellen kan också misstolka innehåll och bakgrund. Jämför bilden med stenarna och kontrollera vilken sida som är vald. Plaggens mått och skyddszoner är uppskattningar tills du mäter ditt eget plagg. Sparade projekt innehåller lager och positioner. Samtal och skisshistorik finns bara i den aktuella sessionen.

Se [användarguiden](STUDIO3.md#skapa-på-plagget) och [beslutet om ritläget](decisions/0184-studio3-create-on-garment.md).
