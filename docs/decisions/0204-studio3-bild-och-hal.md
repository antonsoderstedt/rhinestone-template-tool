# 0204 · Behåll stenlägen och granska mått före placering

## Bakgrund

I ett prov med röda och vita prickar på svart läste studion bara 50 av 100 prickar. Den saknade färgen gjorde också att en vanlig rutnätsplacering såg diagonal ut. I andra prov räckte en tunn kant, en bokstav eller en reflex för att ändra antalet. En bilds pixelmått säger heller inget säkert om stenarnas fysiska storlek.

## Beslut

Låt användaren välja mellan tre uppgifter i **Egen bild**. Analysera prickar före nedskalningen för illustrationer. Använd bakgrundens färg, kontrast per kanal och genomskinlighet. Visa träffar på originalet och håll alternativen för prickar och illustrationer tillgängliga. Byt mellan dem utan att förlora pågående korrigeringar. En omläsning ersätter bara centrum i valt utsnitt. Om en reflex flyttar ett centrum över kanten ska läsningen stoppas och användaren kunna flytta kanten.

Föreslå färger och storlekar från relativa observationer. Be om godkännande av varje grupp vid osäkra träffar eller flera grupper. Beräkna en gemensam skala från samtliga relevanta par av hål. Spara redigerbara stenar med faktiska diametrar och färger. Behåll analysdata i granskningsvyn. Ett känt bildmått omfattar marginalerna. För en färdig SVG kan användaren dessutom ange måttet över de yttersta hålen. Bevara filens runda hål efter vald skala och stoppa kollisioner, okända stenval och format som inte kan läsas entydigt.

Jämför upp till tre bredder med samma metod, stenstorlek, tröskel och stengräns. Mät hålens faktiska ytterkanter i båda riktningarna. Visa linjer och öppningar som riskerar att försvinna. Ange antalet berörda mätpunkter så att ett tätt mönster med få öppningar går att skilja från ett detaljerat porträtt. En ärvd begränsning som påverkar urvalet eller kan följa med vid omräkning av bildpar kräver ett aktivt val.

**Stansa ut** tar hänsyn till hela skärhålet och största provdiametern redan när stenarna väljs bort. Det ger ett stabilt resultat när användaren byter provhål efter återöppning. **Behåll stenar i masken** fortsätter välja utifrån centrum. Äldre utstansningar saknar sparad mask. Visa en påminnelse för äldre lager med standardnamnet. Omdöpta lager eller senare flyttade stenar behöver kontrolleras manuellt.

## Verifiering och gränser

Se [motorspecifikationen](../RHINESTONE_ENGINE_SPEC.md), [acceptanskriterierna](../ACCEPTANCE_CRITERIA.md) och [användarguiden](../STUDIO3.md). Proven använder egen geometri och kräver inga externa tjänster. Bildstatistik kan varken bevisa att motivet uppfattas rätt eller att stenarna passar i ett visst material. Kontrollera mått, provskär och prova stenarna innan produktion.
