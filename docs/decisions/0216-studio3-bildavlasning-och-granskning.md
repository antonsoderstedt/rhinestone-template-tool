# 0216 · Läs om bilden och granska förslaget

## Beslut

Kant, insida och lokalt ljus är valbara bakgrundsmetoder. Automatiken får bortse från en sammanhängande ram vid alla fyra kanter. Med lokalt ljus skattas bakgrunden på ett glest nät i bilden. En genomskinlig bakgrund bedöms med alfakanalen. Avläsningen sker på datorn.

Vid omräkning jämförs träffar parvis i bildpunkter. Ett centrum kan matchas högst en gång. Bortfall och tillkomna träffar markeras på originalet. Manuellt tillagda och borttagna träffar följer med till ny avläsning av samma bild. Ett nytt förslag kan ta över SS och färg från en entydig tidigare grupp. Granskaren får godkänna ändringar och osäkra träffar innan placering.

Öppningar, tunna linjer och möjliga hörn kontrolleras separat. Samma utsnitt används för bildjämförelsen. Kontrollerna uppskattar var detaljer kan saknas. De kan inte identifiera vad en person tycker är viktigt i ett porträtt. Användaren avgör om mått, budget eller stenar ska ändras.

## Manuellt och med Crystal

Användarens ord, namngivna alfabet, SS, färg och mått går genom samma lokala bokstavsbyggare som manuellt arbete. Okänd familj och för litet mått kräver nya val. Uttryckliga instruktioner behålls även om användaren trycker på knappen för lokal AI. Ett rent färgbyte ska bevara alla stenars lägen och storlekar. Ett par förankras en gång, med hela hålen inom uppskattade fickor vid uttrycklig fickplacering.

Manuell granskning kan öppnas med Crystal dold. Jämförelsen beräknar alternativ från samma oförändrade projekt. En extra rad visas som en möjlighet enbart när den prövats i motivet och mot övriga stenar. Förslaget ändrar projektet först vid godkännande. Kontrollera placeringen mot plagget och provskär separat.

## Verifiering

Kör `npx vitest run tests/studio3DotContrast.test.ts tests/studio3DotRegion.test.ts tests/studio3DotReview.test.tsx tests/studio3CrystalParity.test.ts tests/studio3CrystalParityUi.test.tsx tests/studio3ManualReview.test.ts`. Nio kontrollerade bilder provas med åtta känsligheter per metod. Sex textilbilder med simulerade prickar ger ytterligare prov på varierande underlag. Fotografier av verkliga färdiga strassmotiv behövs för att bedöma hur detta fungerar vid exempelvis reflexer och perspektivförändringar.
