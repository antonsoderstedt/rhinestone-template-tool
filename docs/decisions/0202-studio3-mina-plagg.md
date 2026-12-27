# 0202 · Mina plagg i Studio 3

## Beslut

Under **Plagg → Mina plagg** kan du spara nya kopior av det aktuella plagget och återanvända dem i andra projekt. Välj först en grundmodell som liknar ditt plagg. Vid behov lägger du till egna foton och justerar konturen för varje sida. Välj sedan **Spara aktuellt plagg**.

- Ange modellnamn eller artikelnummer och storleken från etiketten. Märket är valfritt. H&M, Pull&Bear, Bershka och Zara är skrivhjälp. Du kan skriva ett annat märke.
- Mät plagget plant från ytterkant till ytterkant. Både bredd och höjd anges i millimeter inom det befintliga intervallet 40–1 200 mm. Kontrollera båda sidorna när du har använt plaggfoto.
- **Spara kopia** lämnar nuvarande projekt orört. **Spara och använd** tar också in plagget i projektet. Sök senare på märke, modell eller storlek och välj **Använd i projekt**.

## Modell, mått och skärfiler

Märket och etikettstorleken är användarens uppgifter. Grundmodellens storlek styr standardformen. Inga mått hämtas från butiker. Vid en ny profil lämnas mätfälten tomma om projektet bara har uppskattade mått. Mått som redan finns i projektet eller i fotoinställningarna ska bekräftas före sparning. Ändrar du måtten krävs en ny bekräftelse.

Projektet behåller den aktiva sidan, lager och motivens fysiska storlek. Placeringen följer samma regler som vid ett vanligt plaggbyte. Heltäckande fyllning kan räknas om. Låsta fyllningar skyddas och bytet kan ångras. Kontrollera placering, sömmar och fickor på båda sidor av det riktiga plagget. Plaggbenämningen visas i produktionsöversikten, instruktionen och placeringsguiden. Enbart en ny etikett påverkar inga skärdata.

## Lagring och överföring

Webbläsaren sparar fristående kopior utan motiv i en separat IndexedDB-databas på den aktuella adressen. Det krävs ingen migrering av utkasten. Varje post innehåller grundmodell, storlek, färg, etikett, mått och eventuella foton med kalibrering. Projektet har sin egen kopia. Att ta bort ett plagg ur garderoben påverkar därför inga projekt.

Nattliga projektkopior inkluderar uppgifterna för det plagg som används i respektive sparat projekt. Hela garderoben kopieras separat via **Projekt → Flytta profil → Mina plagg**. Valet är avmarkerat från början. Du kan ta med enskilda plagg och deras privata foton i profilfilen. Förvara filen privat. Gränserna är 300 plagg och 64 MB per fil. Import lägger till nya kopior. Äldre projekt och profilfiler går att läsa utan de nya fälten.

## Verifiering

I `tests/studio3OwnGarments.test.ts` och `tests/studio3OwnGarmentsPanel.test.tsx` testas egna etiketter, mått, foton på ena eller båda sidorna, ångra, låst fyllning, skärfiler, fel vid lagring och valfri profilöverföring. Kontrollen i en separat webbläsarprofil omfattar även omladdning, export och återläsning av profilfil, sökning och borttagning med oförändrat öppet projekt.
