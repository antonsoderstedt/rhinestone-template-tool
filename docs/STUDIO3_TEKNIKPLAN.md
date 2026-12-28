# Studio 3 · Från referens till redigerbar design

**Aktuell plan 28 december 2026.** Efter den privata lanseringen i etapp 10 gäller [etapp 11–18](STUDIO3_PLAN_11_18.md). Börja med säker text och placering i 11 samtidigt som de första originalorden ritas i 16A. Se [den oberoende granskningen med och utan Crystal](STUDIO3_GRANSKNING_11_18.md) för öppna fynd och tillfälliga arbetsvägar.

## Bakgrund till etapp 1–9

Den här planen prioriterar nästa utvecklingsomgång efter genomgången av 970 sparade referenser. Underlaget för funktionsjämförelsen är version `88280d5`. Filmklippen granskades visuellt med tidsbilder utan ljud. Upprepade motiv förekommer. Prioriteringen utgår från risken att förlora motivet och hur många arbetsflöden som kan använda samma förbättring. En observation är ett förslag till test, ingen garanti för tillverkning.

Källänkar och observationer finns i ett separat privat register. Använd egen geometri och egna eller godkända bilder för tester i projektet. [Manuella verktyg](STUDIO3_PARITY.md) och [nuvarande arbetssätt](STUDIO3.md) beskriver det som går att göra i dag.

## Första leveransen

En användare ska kunna upptäcka om studion tappat en färg eller en detalj innan en missvisande storlek eller fyllning väljs. Granska samma arbetsgång med Crystal dold och utan internet. Börja med reproducerbara motorprov före gränssnittet. Dokumentera ändrade motorregler i [motorspecifikationen](RHINESTONE_ENGINE_SPEC.md).

### 1. Trogen bildtolkning, storlek och detaljskydd

- [x] Gör valen **Befintliga prickar** och **Tolka om bilden** åtkomliga även när den första analysen missar prickarna. Låt användaren korrigera tolkningen. Första vägen börjar i [prickanalysen](STUDIO3_DOT_PATTERN.md), den andra i [porträttmetoden](STUDIO3_PORTRAIT.md). En ny illustration kräver ett aktivt val.
- [x] Ge **Bild eller SVG** två tydliga vägar. Egen bild i Studio 3 läser PNG, JPG och WebP. Återanvänd **Färdig hålmall** från Studio 2 för SVG. Skilj mellan sidans bredd och bredden över de yttersta hålen. Prova en mall med känd marginal och kontrollera både håldiametrar och avstånd efter import.
- [x] Jämför ljushet och färg mot bakgrunden i `dotPattern.ts`. Testa fyra 10 × 10-rutnät med olika färger och diametrar. Rött och vitt på svart gav 50 av 100 och ett felaktigt diagonalförslag. Kräv 100 centrum och rätt rutnät i alla fyra. Kontrollera även rött, blått, rosa och grönt på ljust och mörkt underlag med 196 kända centrum. Mät missade och felaktigt tillagda punkter separat. En tom bild får inte ge något motiv.
- [x] Visa säkra och osäkra träffar över originalet före förslag om fyllning eller fysisk bredd. Låt användaren korrigera ett utsnitt, välja känt mått och bekräfta respektive färg- och storleksgrupp. Prova både stora marginaler och figurer som når bildkanten. Kräv exakt en träff per känt centrum och inga extra punkter. Behåll 378 kända centrum, två färger och två diametergrupper genom import och återöppning. Pixelstorlek i en bild kan inte ensam fastställa en fysisk stenstorlek.
- [x] Jämför upp till tre bredder inom den uppmätta ytan med samma stenprofil. Visa höjd, stenantal, förlorade detaljer och minsta kantavstånd. Skydda ögon, mun och tunna stygn i ett porträttprov. Om inget alternativ ryms, förklara varför. Ett stentak kräver ett uttryckligt beslut om ändringen.

**Digital kontroll 27 december 2026.** Alla fem delarna finns i den lokala Mac-versionen. Se [slutkontrollen](STUDIO3_RELEASE_AUDIT.md), [arbetsgången](STUDIO3.md#från-bild-till-mall) och [beslut 0204](decisions/0204-studio3-bild-och-hal.md). Användaren ansvarar för fysisk provskärning.

## Verkstad i Studio 3

Digital kontroll av etapp 2–7 är genomförd. Se [slutkontrollen](STUDIO3_RELEASE_AUDIT.md) för resultat och kvarvarande fysiska prov.

### 2. Egen mönsterdel

- [x] Låt flera lager bilda en återanvändbar grupp med start, riktning, mittpunkt och avslut. Behåll en länk till grundformen för kopiorna och låt användaren frigöra en vald kopia.
- [x] Utgå från **Granska upprepning** i Studio 2 och **Sömlös upprepning** i den äldre redigeraren. Flytta över kontrollen av skarvar och kollisioner. Utöka den till sammansatta grupper och kurvor.
- [x] Prova en V-ringning med en enda mittfigur, en krans med åtta sektorer och en förskjuten mönsterruta i ett fält på 3 × 3. Kontrollera hörn, fas, spegling och sista skarven mot den första. Räta ut och böj om banan efter återöppning.
- [x] Skilj luckfyllning mellan stora stenar från ett regelbundet byte av varannan stor sten. Prova en egen färg och storlek per plats i ett schackmönster.

### 3. Rader, färg och storlek längs en kurva

- [x] Ge separata handtag för diametergrupp, mellanrum och färg. Prova SS6 → SS8 → SS10 → SS8 → SS6, en initial med fem storlekar och rader som öppnar sig från en fickas mitt. Visa hur snäva kurvor och korsningar påverkar antalet.
- [x] Behåll en enda sten vid en avsiktlig korsning. Låt användaren ange 70, 20 och 10 procent för tre storlekar i strössel. Kontrollera fördelningen på 100 platser och visa den faktiska fördelningen när bara 95 får plats.
- [x] Behåll en fungerande manuell väg. I kontrollen gav största sten först och mindre storlekar med Lasso 50 stenar på tre ark utan kollisioner. Förstoring på en tät SS6-rad gjorde 21 stenar för täta. Låt användaren jämföra före och efter och flytta punkter endast efter godkännande.
- [x] Skydda hela skärhålet vid ny **Stansa ut**. Tidigare nådde två hål 0,72–0,82 mm in i en skyddad kvadrat på 60 mm med SS6-centrum vid ±30,5 mm. Den nya funktionen tar bort även överlappande hål med centrum utanför. Alla fem provdiametrar ger fri yta i exporterad SVG efter återöppning.
- [x] Behåll en redigerbar skyddsyta för ny kontroll efter senare flytt av stenar. Ett äldre lager med standardnamnet ger en påminnelse vid export. Om lagret döpts om eller masken saknas behöver användaren själv kontrollera och vid behov göra om utstansningen.

### 4. Formbar text och egna alfabet

- [x] Lägg redigerbar text mellan två oberoende kurvor. Byt ord mellan över- och underkant med en bevarad öppning. För skrivstil, jämför en enkel mittlinje mot dubbla konturer och kontrollera korsningar.
- [x] Återanvänd **Schabloner → Klippark** från den äldre redigeraren och teckenkontrollen för registrerade strassalfabet. Ge valet mellan hela ord och lösa kort i Studio 3. Kontrollera att varje förekomst i LILLY får ett eget kort, med samma höjd och baslinje, och att varje ram följer med till SVG.
- [x] Låt användaren dela upp en bild i egna bokstavsmallar med baslinje, SS-storlek och teckenavstånd. Testa Å Ä Ö, en kyrillisk initial och ett saknat tecken med ett eget testalfabet.
- [x] Gör äldre strasstypsnitt och schabloner sökbara under **Text → Strasstypsnitt**. Kontrollera svenska tecken, två färger, grundfärg, skala, stenbudget, text längs söm och namnlista. Behåll varje sten och varje ram när klipparket sparas.

### 5. Sammanhängande design över plaggdelar

- [x] Utgå från måtten i **Mina plagg**. Spara passpunkter och fria områden per del. Prova samma textbåge från ärm över rygg till ärm på två modeller med samma märke och etikettstorlek. Markera passpunkter som behöver kontrolleras när modellen ändras. Spara en separat nacketikett. Visa måttens källa på 3D-vyn.
- [x] Lägg heltäckande strass fram och bak på jeans med fria fickor, sömmar och nitar. Dela upp designen per sida, ben och ark. Återmontera digitalt och kontrollera glipor, dubbleringar och skala innan fysisk provning.

### 6. Gemensam passning för strass och vinyl

- [x] Dela en nollpunkt mellan dekor, tryck och stenar. Kontrollera en asymmetrisk logotyp med två vinylfärger, en utskärning och två stenstorlekar. Efter vändning ska spegelvänd vinyl och rättvänd stenmall mötas med angiven glipa. Visa ordning, passmärken, färg, sida och ark.
- [x] Kontrollera överlämningen från HTV. Kombinera kan nu också öppna en granskad version från Studio 3. Testa en ändring i Studio 3 efter överföring, även på ett projekt med både fram- och baksida.
- [x] Prova för stor vinyl mot nuvarande gräns 287 × 577 mm per färg och sida. Visa vilka delar som inte ryms. Kontrollera att ändrad text ger en ny beräkning eller tydlig varning för inaktuell kontur.

### 7. Lokalt teknikbibliotek

- [x] Separera källpost, bild och teknik. Behåll länkar för samma motiv på flera tavlor. Knyt egna valda stillbilder, seriebild, tidpunkt, instruktion och sparade inställningar till varje källa.
- [x] Stäm av lästa, överhoppade och felaktiga poster vid större import. Sök utan nät och öppna en sparad teknik med en ny form. Bevara tekniken när ett privat original tas bort. Kontrollera exakt vad som följer med vid export av profilen.

## 8. Avgränsat försök med välvda ytor

Av 17 referenser med en huvuduppgift som saknar stöd gäller sju skor och fem hattar. Övriga fem gäller en rundad mask, spegelbitar, överlappande fjäll, ett pärlmönster med färgnyckel och 3D-utskrift på nät. Hantera utskriften som ett separat tillverkningssätt.

Prova en uppmätt häl och ett hattbrätte med plana delar, fri snörning, bandlängd och passpunkter. Passa pappersmall mot underlaget innan någon passform utlovas. Håll spegelbitar, infattningar och andra icke-runda delar i en separat monteringsritning. De får inte bli runda skärhål. Utvärdera färgnycklar för pärlmotiv med ett känt rutnät. Sömnad, brodyr, virkning, smyckesmontering och 3D-utskrift kräver egna tillverkningssteg.

**Resultat i Studio 3.** Välj **Verkstad → Välvda ytor** för häl, hattbrätte, spegelbitar, fjäll eller pärlmönster. Pappersmallar, runda provhål och monteringsritningar har skilda filer. Passform på verkliga föremål återstår att prova. En rundad mask och 3D-utskrift på nät ligger utanför försöket.

## 9. Fler egna strasstypsnitt och schabloner

De sex originalritade familjerna finns bredvid de tidigare alfabeten. Se [användarguiden](STUDIO3.md#sex-alfabet-med-egna-klippark), [kontrollprotokollet](STUDIO3_RELEASE_AUDIT.md) och [beslut 0212](decisions/0212-studio3-egna-strasstypsnitt.md).

- [x] Jämför ditt eget ord i Dagg (enkelrad), Svala (skrivstil med sammanhängande gemener), Arena (sport och tröjnummer), Bubbel (rundade bokstäver), Silke (seriffer) och Eko (dubbelkontur).
- [x] Rita versaler, gemener, ÅÄÖ och åäö, siffrorna 0–9 och tolv symboler inklusive två hjärtan. Visa täckning och rekommenderad minsta höjd för varje stenstorlek.
- [x] Rita och kontrollera SS6, SS8, SS10 och SS12 var för sig. Kontrollera diagonaler, prickar, täta par, skrivstilens möten och hålens kantavstånd med fasta håldiametrar.
- [x] Testa Åsa, Älskling, Örebro, LILLY, Habibi, 08 och 2026 som ord, flera rader och separata kort. Jämför förhandsvisning, återöppnat projekt, baslinje, antal stenar, håldiameter och kortramar mot exporterad SVG.
- [x] Gör typsnitt och schabloner sökbara i Text → Strasstypsnitt och användbara offline utan Crystal. Redovisa digital kontroll, fysisk provskärning, borstning och lyft separat per familj och storlek.
- [x] Komplettera Dagg med två separata teckenserier. Testa nygrekiska samt kyrilliska för ukrainska och ryska, inklusive blandade namn, sökning, återöppning och passning med de svenska korten i alla fyra storlekar.
- [ ] Provskär på valt material och dokumentera borstning och lyft för varje kombination i Provprotokoll.csv.

## 10. Privat lansering

Den privata lanseringens kontroller finns i [beslut 0213](decisions/0213-studio3-privat-lansering.md) och [beslut 0214](decisions/0214-studio3-privata-projektkopior.md). Resultat från lanseringen finns i det lokala protokollet. Fynd från efterföljande granskning följs upp separat.

## 11–18. Text, arbetsflöden och produktion

[Planen för etapp 11–18](STUDIO3_PLAN_11_18.md) följer upp [F01–F15](STUDIO3_GRANSKNING_11_18.md). [Oberoende omprov och kompletterande kontroller](STUDIO3_OMPROV_11_18.md) redovisar alla 51 användningsfall och vilka prov som återstår. [Beslut 0219](decisions/0219-studio3-jamfor-typsnitt.md) beskriver hur man hittar och jämför tolv originalalfabet i två höjder och skapar redigerbara schablonpaket.

## Kontroll för varje leverans

1. Samma åtgärder ska vara åtkomliga manuellt utan uppkoppling eller betalda anrop. Crystal får föreslå de synliga inställningarna. Granska, avbryt och ångra ett helt förslag.
2. Testa att nytt projekt, äldre fil och återöppnat projekt behåller mått, grupper och fria ytor. Jämför antal per storlek och färg.
3. Kontrollera hål, minimiavstånd och kollisioner efter varje ändring. Jämför SVG-cirklar mot stenlägen i mm per ark. Följ [acceptanskriterierna](ACCEPTANCE_CRITERIA.md).
4. Redovisa digital kontroll, provskärning, borstning, lyft och passning på plagg var för sig. Ingen fysisk provskärning eller pressning gjordes i den här genomgången.
