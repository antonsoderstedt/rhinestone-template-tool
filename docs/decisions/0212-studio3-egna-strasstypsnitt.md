# 0212 · Egna strasstypsnitt och återanvändbara bokstavskort

## Syfte

En användare ska kunna jämföra sitt namn i sex stilar, lägga ordet på ett plagg och komplettera en uppsättning lösa kort vid ett senare tillfälle. Samma mått och samma stenstorlek ska ge samma baslinje även om ett ark bara innehåller en punkt.

## Beslut

Studio 3 registrerar Dagg, Svala, Arena, Bubbel, Silke och Eko med egna stabila käll-ID:n under `original:`. Ritningarna består av stenlägen och kurvor med bestämda placeringar. Varje storlek använder sin håldiameter från materialprofilen och ett eget avstånd i mm. Mindre och större stenar har olika detaljritningar. Hålen har fast diameter även när användaren förstorar avstånden. En gemensam baslinje i y = 0 skiljer höjd, underhäng och tecken ovanför bokstaven. Svala har optiskt förskjutna märken och samma steglängd vid gemenernas anslutningar.

Ett ord behåller originaltexten i projektet. Motorn normaliserar svenska bokstäver, hjärtan och varianter av bindestreck och apostrof före teckenindelning. Saknade tecken blockerar placering av ordet. En förklaring visas vid den aktuella storleken. Äldre ID:n och användarens egna alfabet ligger kvar.

Alla lösa kort använder hela familjens höjdmått vid samma inställningar. De tre delarna i ett helt paket är versaler, gemener samt siffror och symboler. Indelningen ger 80 kort och behåller gränsen på 64 tecken för användarens ord. I skärfilen är varje hål en cirkel och varje ram en rundad rektangel. Appen kontrollerar hålavstånd, marginal mot ramen, mellanrum och arkgränser före nedladdning.

Dagg har två separata teckenserier för nygrekiska med monoton stavning samt kyrilliska tecken för ukrainska och ryska. Dagg behåller sitt käll-ID och blandad text kan användas direkt. Båda serierna ryms inom det svenska alfabetets mått. Äldre kort kan därför kombineras med tilläggen. Övriga fem familjer har svenska grundpaket. Den som skriver ett tecken som saknas får en varning. Appen byter aldrig typsnitt för att fylla luckan.

## Kontroll och begränsningar

Kör `npm test -- tests/studio3Nine` och `npm run studio3:alphabets -- ../Studio3-Schabloner.zip`. Samma exportfunktion används i webbläsaren och för det samlade paketet. Jämför H-mått, antal och baslinjer med läsanvisningen. Prova SS8 och det preliminära SS12-måttet på rätt material före produktion. Fysisk provskärning, borstning och lyft förs separat i protokollet. Ett nytt skriftsystem behöver egna tecken, anslutningar och läsprov.

Kör `npm run studio3:alphabets -- ../Dagg-Grekiska-Kyrilliska.zip --extra` för de åtta kompletterande uppsättningarna.
