# 0220 · Avstånd i egna strassalfabet

28 december 2026 · [Jämförelse av strasstypsnitt](0219-studio3-jamfor-typsnitt.md)

## Bakgrund

Ett fast mellanrum mellan omskrivande rektanglar ger stora luckor i skrivstil, särskilt när en lång ögla når långt åt höger. Justeringar efter position i ett ord försvinner när texten ändras. Två bokstäver kan dessutom passa ihop var för sig medan en överhängande sten når nästa tecken i en följd av tre.

## Beslut

Ett eget alfabet och dess redigerbara projektlager kan innehålla `kerning`. Det följer med vid import, sparning och återöppning. Uppgifterna gäller endast den uppsättningen bokstäver. Befintliga filer utan fältet behåller sina mått. De uppdateras genom att öppna det nya alfabetet eller projektet.

- `ss` och `tracking` anger ursprunglig stenstorlek och grundavstånd i mm.
- `pairs` ger en korrigering i mm för två intilliggande tecken. `triples` kan lägga till friyta före det tredje tecknet om det första når förbi det andra. Varje tabell får ha högst 4 096 poster. En nyckel måste bestå av kända tecken. Mellanslag och radbyten bryter följden.
- Vid förstoring skalas avståndet mellan bokstävernas första hålcentrum i x-led med bokstäverna. Den valda håldiametern, användarens ändring av grundavståndet och den manuella finjusteringen anges i mm.
- De manuella justeringarna i `LetterDesign.pairs` är fortfarande bundna till det aktuella ordet. När texten ändras behålls alfabetets tabeller och manuella justeringar återställs. När bokstavsunderlaget byts ut måste avstånden komma från det nya underlaget.
- Studio 3 skickar de sammanlagda avstånden till motorns vanliga kontroll av läsordning och fria hål. Individuella bokstavskort behåller sin geometri. Ett underkänt ord får inte placeras.

## Kontroll

`tests/studio3AlphabetKerning.test.ts` provar bland annat upprepade tecken, sammansatta tecken, mellanslag, radbyten, förstoring, manuella ändringar, byte av alfabet, sparning, återöppning, kort och kollisioner. En fil med uppmätta avstånd ska dessutom provas visuellt med flera namn. Kontrollera både för stora mellanrum och för små avstånd till tidigare bokstäver. Kontroll av grundstorleken täcker inte nya böjningar eller en fysisk provskärning.
