# 0198 · Tygfall och tvåsidiga produktbilder

## Mått och rendering

Studions skärmall och placeringar ligger kvar i millimeter på plana plaggdelar. Tygfall, ljus, material och kamera påverkar enbart förhandsvisningen. Reglaget för tygfall utgår från 35 procent. En egen kalibrerad bild får behålla sin fotorelief. Mössor, kepsar och små fodral får inget extra tyngdfall.

Blender beräknar fyra upphängda tygstycken med gravitation och fixerad överkant. Huvtröja, T-shirt, byxben och väska har olika vikt, form och böjmotstånd. Kör `npm run studio3:drape` från projektroten med Blender i sökvägen för att göra om beräkningen. Version 5.3.0 användes vid införandet. Resultatet i `app/studio3/preview/drape.json` anger djup i tiondels millimeter. Webbläsaren interpolerar rutnätet på plaggets vila och lägger till rörelse från luftströmmen. Blender behövs bara för att beräkna om underlaget.

Sten, fattning och varningsring delar tre hörn och barycentriska vikter på den triangel som träffades. Varje hörn följer samma förskjutning som plagget. Stenen roteras som en stel kropp efter den nya normalen. Att bara läsa fältet i mittpunkten gav upp till 0,77 mm fel i ett prov på hoodien vid 35 procent. I regressionstestet har vi en SS6 vid x 125 och y 367 mm. Kontrollera även 0, 60 och 100 procent. Vinyl följer den synliga tyggeometrin. Måtten i plaggprofilen och verklig passform måste stämmas av på det fysiska plagget.

**Fram + bak** ritar båda sidorna med rak kamera från samma ögonblick, oberoende av startvy, panorering och zoom. En PNG på 3 200 × 1 920 bildpunkter är en visningsbild. Den vektorbaserade skärfilen har en separat export.

## Modeller och material

- Projektägaren har bekräftat att `hoodie-real.glb` är egen. Den ursprungliga filen är bevarad. Khronos rapporterar fyra varningar för tangentberäkning vid visning och en för den inbäddade normalbildens färgprofil. Three.js använder sin beräknade tangentbas. Kontrollera ljuset i den avsedda webbläsaren vid byte av modell eller renderare.
- `tee-real.glb` bygger på [T Shirt av funlab117](https://sketchfab.com/3d-models/t-shirt-c1a3e5eb9b5445f4b7d4be82f1127eba), anpassad för plaggets skala och material enligt [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Källan anges även i 3D-vyn.
- `npm run studio3:models` kör Khronos validator och glTF Transform utan nätverk. Fel, nya varningstyper och oväntade nodnamn kräver granskning. Noderna styr bland annat ärmarnas placering.
- Sex lokala normalbilder i `public/studio3-fabric` kommer från [Poly Haven under CC0](https://polyhaven.com/license). Foto av colormass och bearbetning av Rico Cilliers. [Cotton Jersey](https://polyhaven.com/a/cotton_jersey), [Knitted Fleece](https://polyhaven.com/a/knitted_fleece), [Denim Fabric 03](https://polyhaven.com/a/denim_fabric_03), [Rough Linen](https://polyhaven.com/a/rough_linen), [Ribbed Corduroy](https://polyhaven.com/a/ribbed_corduroy) och [Crepe Satin](https://polyhaven.com/a/crepe_satin). Grovt linne används för canvas och manchester för ribbstruktur. Varje prov upprepas med skanningens mått och påverkar ljuset. Färgen kommer från plagget.
- Endast aktuellt tyg läses in. Ett sent svar får inte byta ut ett nyare val. Bildminne och textur frigörs vid byte eller stängning. Vid saknad textur går det att spara med förenklad struktur. Utan WebGL öppnas den plana vyn.

## Utvecklingsstöd

Projektet har åtta agentprofiler i `.codex/agents` och tre arbetsbeskrivningar i `.agents/skills`. De fördelar granskning av tyg, material, bildanalys, stenar, produktion, Crystal, gränssnitt och slutkontroll. Som extra lokalt stöd installerades fem Three.js-färdigheter för ljus, inläsning, material, prestanda och texturer från [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills/tree/9dd1234d3a3bbc23be6d0d46bce63c2962b940c6) med MIT-licens. Kontrollera råden mot projektets installerade Three.js-version. Appens funktioner och lokala AI körs utan dessa utvecklingsverktyg.
