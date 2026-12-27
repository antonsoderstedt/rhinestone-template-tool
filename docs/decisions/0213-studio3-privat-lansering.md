# 0213 · Studio 3 på privat webb och Mac

## Start och äldre arbeten

Den privata webbplatsen och den lokala appen öppnar Studio 3 för nya arbeten. Den statiska ingången på `/` och `/rhinestone/` tolkar även äldre frågesträngar och fragment innan ett utkast kan öppnas. Den ersätter webbläsarens aktuella historikpost och erbjuder en vanlig länk. Tidigare Studio 2-projekt och sparade samlingar får öppnas i arkivet på `/rhinestone/studio/`. Äldre generatorlänkar och delade mallar går till `/rhinestone/recover/`. Projektimport i Studio 3 skapar en separat kopia och kan omvandla motiv till fasta stenar.

Dock öppnar den gemensamma startsidan på `http://localhost:3031/workspace`. Adressen på 3033 finns kvar för profilflytt enligt ADR 0197. Lokala byggen använder `NEXT_PUBLIC_STUDIO_PRIVATE=1` och `NEXT_PUBLIC_SYNC_ENABLED=0`. Testservern använder samma navigering även utan licensmaterial. Publicering av GitHub Pages kräver ett separat manuellt beslut.

## Bibliotek och Crystal

Det privata motivpaketet läses med den befintliga inloggningen på samma webbplats. Omdirigering till en annan adress avbryter läsningen. Pinterest-tavlor från datorn förblir lokala. På webben kan användaren konvertera egna bilder och använda Crystals direktkommandon. Fri bildgenerering och modellanalys startas i Mac-appen. Länkarna öppnar bara en bestämd lokal verktygsadress. Användaren väljer själv om text ska kopieras eller en projektfil flyttas. Inga externa AI-tjänster tillkommer.

## Lokalt sparande

Ett projektbyte låser redigeringen tills det nya utkastet har sparats. Om lagring nekas behålls en uttrycklig projektlänk så att den går att prova igen. En direktlänk till Crystal knyter första samtalet till utkastet så snart lagringen är tillgänglig.

Inspirationsbilder ligger kvar i samma lokala databas. WebKit kan avbryta en hel transaktion om originalet är ett File-objekt. Därför läser vi in filens byte innan transaktionen börjar och sparar dem med filnamn, typ och ändringsdatum. Äldre File-objekt går att öppna direkt.

## Kontroll och återgång

GitHub kör webbläsartesterna i fyra grupper med varsin lokal Worker och D1. Varje grupp kör en testprocess i taget så att ordningen inom en testfil bevaras. Samtliga grupper måste lyckas. Ett samlat prov tog hela jobbets 45 minuter. Två längre prov får två minuter var i CI för tangentbordsflödet med återöppning av plagg respektive två högupplösta PNG-exporter med mjukvarurendering. Samma kontroller gäller lokalt och i CI.

Vid återgång kan äldre läsare visa miniatyrer men sakna stöd för nya bildoriginal i IndexedDB. Exportera en profil med inspirationsbilder innan en sådan återgång om de behövs under tiden. Behåll databasen så att originalen kan läsas igen med den nya versionen.

1. Kontrollera rättigheter, separat D1-export och återställning av nattkopian enligt ADR 0141. Spara nuvarande Workers-version och Mac-app. Håll kopior, konfiguration, testprofiler och privata bibliotek utanför Git.
2. Kör typkontroll, lint, modellkontroll, tester, statisk paketering och webbläsarprov. Jämför autentiserade sidor med anonym åtkomst. Kontrollera att rätt Workers-underdomän är aktiv på kontot och att förhandsadresser är avstängda.
3. Kör `scripts/deploy-private.sh --with-libs --stage=/absolut/ny/katalog` före publicering. Kontrollera Studio 3, länkade skript, tygfiler, typsnitt, index och frånvaro av lokala data. Kräv rätt Cloudflare Access-applikation på ingångar, synk och bibliotek samt matchande befintliga D1- och Access-bindningar. Ange `CF_STUDIO_ORIGIN` utan avslutande snedstreck för uppladdningen.
4. När den granskade ändringen godkänts i GitHub-testerna, slå ihop den och publicera från ren main med `scripts/deploy-private.sh --with-libs`. Kontrollera sedan `/studio-version.txt`, skyddet, ordinarie inloggning, verktyg, arkiv, biblioteksfiler och export. Den separata nattjänsten har egen driftsättning. Arkivformatet i ADR 0214 behöver ingen tabelländring.
5. Stoppa vid avvikande inloggning, saknade privata tillgångar eller bruten projektöppning. Vid fel efter uppladdning återställ föregående aktiva version med Wrangler rollback för rätt Worker. Återställ föregående signerade app på samma sökväg vid startfel. Behåll projektdatabasen intakt. Inga automatiska återläsningar till produktion ingår.
