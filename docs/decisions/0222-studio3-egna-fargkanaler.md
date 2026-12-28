# 0222 · Färgkanaler i egna strassalfabet

28 december 2026 · [Avstånd i egna strassalfabet](0220-studio3-bokstavspar.md)

## Bakgrund

En bokstav kan ha en kant i en färg och en mitt i en annan. Vid import av ett eget alfabet nekade läsaren punkter med en färgkanal, trots att förhandsvisningen och skärlagren redan hanterar sådana punkter.

## Beslut

En punkt i en bokstav i `studio3-alphabet-1` kan ha ett frivilligt heltalsfält `channel` i intervallet 0–3. Äldre filer med enbart `x` och `y` fungerar som förut. Andra fält, ogiltiga värden och ogiltiga lägen avvisas vid import. Projektets palett avgör de faktiska färgerna.

## Kontroll

`tests/studio3AlphabetKerning.test.ts` följer en importerad färgkanal från alfabetet via redigerbar text och schablonkort till skärlager. Kontrollera även att ett sparat projekt behåller färgfördelningen när ordet ändras.
