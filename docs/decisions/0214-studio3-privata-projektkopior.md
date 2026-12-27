# 0214 · Privata projektkopior i Studio 3

## Beslut

Ett Studio 3-utkast sparas automatiskt i IndexedDB för den aktuella webbläsaren och adressen. Den installerade Mac-appen fortsätter också att ta egna dagskopior enligt [0203](0203-studio3-extrakopior.md). Den privata webbversionen erbjuder **Projekt → Privata projektkopior → Spara privat kopia**. Bara ett uttryckligt val skickar det aktuella projektet till kontots webbarkiv. Ändringar efteråt behöver sparas där igen.

**Visa sparade kopior** hämtar en lista för det inloggade kontot. **Öppna som ny kopia** läser projektet, kontrollerar innehållet, sparar originalutkastet vid behov och skapar ett eget lokalt utkast med ny identitet. En sen hämtning får aldrig byta ut en ändrad arbetsyta. En misslyckad läsning eller sparning ska lämna det öppna projektet kvar.

## Vad som följer med

Projektet har samma gräns som en Studio 3-fil, högst 25 MB och färre än 25 miljoner tecken. Det omfattar bland annat namn, plagg med etikett och mått, vektorer, texter, dolda lager, placering, passning och stenar. En egen typsnittsfil kan behövas igen för att redigera ett ord på en annan dator. Separata bibliotek, inspirationsbilder, profil och historik sparas för sig. Ett projekt med egna plaggfoton eller inbäddade bilder kräver lokal filöverföring så att hela projektet bevaras.

Mellan Mac och webben används **Spara projektfil** och **Öppna Studio 3-fil**. För flera projekt används **Flytta profil**, **Spara profil**, välj Projekt, sedan **Läs profil** på mottagaren. Profilimporten skapar separata projektkopior. Filerna kan innehålla bilder och ska förvaras privat.

Lokala projektfiler kan innehålla tillägg från andra versioner. Webbläsaren granskar fält och datatyper på varje nivå före uppladdning, inklusive varje lager, koordinat och plagginställning. Samma kontroll körs i webbarkivet. Vid okända fält behålls hela filen lokalt och användaren hänvisas till **Spara projektfil**.

## Lagring och kontroll

Den privata webbversionen med `NEXT_PUBLIC_SYNC_ENABLED=1` använder samma ursprung och Cloudflare Access som den befintliga D1-tjänsten. En egen lista på `GET /api/sync/studio3` läser bara rubriken i första delen för varje kopia. Det vanliga synkroniseringsmanifestet utesluter `studio3`. Skrivning och läsning sker via `/api/sync/item` med ägare från Access. Ett slumpmässigt id identifierar varje kopia. Projektnamn ingår aldrig i URL:en.

D1 använder befintliga `items` och `chunks`. Första raden har id, namn, tid och SHA-256 för projektfilen. Klienten validerar filen och läser tillbaka hela den lagrade kopian innan den visar en bekräftelse. Servern kontrollerar rubrik, dokumentstruktur, bildfält och kontrollsumma. Kravet `X-Sync-Expected: absent` och kontrollen i samma D1-transaktion hindrar överskrivning. Den här funktionen kan bara lägga till kopior. De ligger kvar i D1 tills de hanteras separat av databasens ägare. Antal och storlek bör följas upp tillsammans med nattarkivets resursgränser.

Nattjobbet tar med alla projektrader i nästa fullständiga databasögonblicksbild och behåller de 20 senaste bekräftade databasversionerna. Kontrollen direkt efter ett sparande gäller den enskilda kopian i D1. Hela databasens återläsning testas separat i en isolerad lokal databas.

## Verifiering

- `tests/studio3PrivateCopies.test.ts` provar två D1-delar, separat lista per ägare, Access, skydd mot ändringar och plaggfoton, läsfel, nattkopia och återläsning i en annan lokal databas.
- `e2e/studio3PrivateCopies.spec.ts` skapar ett textlager, sparar en privat kopia hos den lokala testtjänsten och återöppnar den. Provet kontrollerar både lagret i den hämtade filen och att ett senare redigerat utkast finns kvar.
- `e2e/studio3Transfer.spec.ts` provar lokal filöverföring och selektiv profilimport.
