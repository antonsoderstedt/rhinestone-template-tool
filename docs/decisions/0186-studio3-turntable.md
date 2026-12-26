# 0186 · Plaggens material och en roterbar förhandsvisning

Studio 3 visar samma plagg i en plan arbetsvy och i en optisk förhandsvisning.
Båda sidorna utgår från var sin beräkning av det öppna projektet. Rotationen
ändrar endast kameran. Den växlar aldrig projektets aktiva arbetssida.

## Underlag och mått

Garderoben återanvänder de kalibrerade konturerna från Studio 2. För klassiska
plagg används lokala produktbilder när de är installerade. Övriga plagg får
ljus, sömmar, veck och fibrer från förberäknade WebP-material för respektive
sida. Materialkartorna utgår från grå tygprover och ljusstudier av studions
egna plaggkonturer som skapats lokalt i Draw Things med SDXL. De innehåller
inga privata plaggfoton, pins eller projekt. Kör
`node_modules/.bin/tsx scripts/prepare-studio3-cloth.ts` för att bygga om
materialen från de sparade källorna. Vid användning behövs varken bildmodell
eller nätanslutning. Ursprungliga vektorillustrationer ger en reservvy om
en bild saknas.

En överdel är mycket bredare än sin båldel när ärmarna ligger utsträckta.
Vid byte mellan byxa och överdel räknas fria motivpositioner om med båldelen
som referens. Motivbredd och håldiameter ändras aldrig av den omräkningen.
Den är uppskattad och kan behöva justeras, särskilt vid byte till barnstorlek.
Låsta lager flyttas inte.

## Form, ljus och rotation

- Klassisk T-shirt och hoodie återanvänder projektets lokala GLB-modeller med
  anpassad skala, ärmprojektion och tygmaterial. T-shirtens förlaga är
  [T Shirt av funlab117](https://sketchfab.com/3d-models/t-shirt-c1a3e5eb9b5445f4b7d4be82f1127eba)
  under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Raka och utsvängda jeans har modeller med midja, fickor och ben. Andra
  modeller får beräknade ytor ur plaggets båda mönsterdelar. Eget foto
  visas som en relief. Inget av dessa lägen bekräftar faktisk passform.
- Stenarna projiceras på tyget för respektive sida med verklig stendiameter.
  Vinyl följer synliga trianglar. Osäkra träffar rapporteras i förhandsvisningen.
  Tyg i rörelse är ett frivilligt visningsläge. Bilden går att spara som PNG.
- Beräkning av stenlägen, kollisionskontroll och skärfiler använder den plana
  projektgeometrin i millimeter. Varken optiska ytor, rörelse eller PNG
  används som indata till skärmotorn.
- Modellerna laddas vid behov, resurser frigörs när vyn stängs. WebGL-fel
  leder till den plana vyn med ett meddelande.

Geometri och sidbyten täcks av studio3Turntable, studio3GroundProjection
och studio3Ground. Webbläsartesterna i studio3Manual kontrollerar att
baksidan, PNG-filen och ångrahistoriken stämmer med modellen.
