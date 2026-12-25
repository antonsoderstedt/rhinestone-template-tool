# 0176 · Framhäv ögonen i ett placerat stenporträtt

## Bakgrund

Ett sparat porträtt kan bestå av enbart stenar. [Detaljverktyget för bilder](0174-studio3-companion-and-detail.md) behöver en förlaga vid konvertering. En ny konvertering kan flytta stenar över hela motivet. Här ska alla hål behålla sina lägen och mått.

## Beslut

Crystal visar det valda lagrets synliga stenar före rotation, vändning och spegling. Bilden centreras i en kvadrat med samma skala i båda led. Verktyget arbetar med två flyttbara ellipser i den vyn. Användaren kan markera själv med pekare eller tangentbord, ändra bredd och höjd för varje öga och granska en närbild utan ringar.

Webbläsaren letar först efter två liknande öppningar i stenmönstret. Två olika avstånd för att sammanföra närliggande märken gör att sökningen fungerar vid olika täthet. För en teckning med markerade pupiller används även kontrastsökningen från bildverktyget. Kontrollera att det finns stenar vid pupill och ögonlock och mellanrum intill pupillen. En eventuell munmarkering tas bort.

På begäran kan en lokal bildmodell föreslå ögon. Den får en PNG på 512 × 512 med det enskilda stenmotivet mot plaggets grundfärg. Projektfil, plaggfoto, markeringar och föreslagna färgändringar hålls utanför bilden. Svaret behöver innehålla två avgränsade områden med synliga stenar. En avbruten sökning eller ett ogiltigt svar lämnar markeringarna kvar. Alla förslag behöver granskas. Mönster kan likna ögon och ett porträtt i profil kan sakna ett synligt ögonpar.

Enbart stenar vars mittpunkt ligger i någon av ringarna kan byta färg. Vid tillräcklig täthet kan en sten nära centrum ge en mörk pupill och en annan ge en ljusreflex. Öppningar förblir öppna. Färgerna påverkar materiallistan. Stenarnas position, storlek, ordning och antal förblir oförändrade.

När en stengräns döljer en del av lagret används samma urval av skalade punkter som vid visning för att hitta rätt index i originalet. Dolda punkter bevaras. Ett länkat spegelpar delar källa och båda kopiorna följer med. Projektformatet är oförändrat.

Den vanliga scenkontrollen för placering, kollisioner och låsta fyllningar gäller också för färgändringen. Markeringarna sparas bara medan verktyget är öppet. Ett ändrat urval eller färgval gör ett tidigare förslag inaktuellt. Först när användaren godkänner förslaget läggs en ändring i historiken.

## Kontroll

[Geometritesterna](../../tests/studio3CrystalEyes.test.ts) använder syntetiska ansikten med öppningar respektive tecknade ögon. De jämför stenarna före och efter, inklusive spegelpar, sänkta stengränser, övriga lager, sparning och ångring. [Paneltesterna](../../tests/studio3CrystalEyesPanel.test.ts) täcker tangentbord, närbild, manuell markering, sena modellsvar och ändringar efter en förhandsvisning.
