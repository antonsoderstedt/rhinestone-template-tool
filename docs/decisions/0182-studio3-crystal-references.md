# 0182 · Referensbilder i Crystals fria kompositioner

## Beslut

Upp till tre bilder kan styra ett förslag. Första bilden ger en idé om placering, nästa anger stämning och den tredje bidrar med färger. Användaren kan byta roll för varje bild, justera orden och välja en annan palett. Den gemensamma beskrivningen ger plats åt varje källa inom stilminnets gräns på 180 tecken och fem färger.

Bilder läses en i taget i webbläsaren. Studio använder samma inläsning och färgprov som Inspiration. Den lokala uppskattningen av placeringen bygger på bildens visuella tyngdpunkt. Den tolkningen påverkar stilorden. Projektets mått och tillåtna plaggområden styr fortfarande var hålen får ligga.

Användaren kan välja en favorit eller hämta sin sparade stil från Inspiration. När panelen öppnas läser den kortens metadata. Endast en uttryckligen vald favorit öppnas som bild. Kortets text, filnamn och tidigare instruktioner följer inte med till ritmodellen.

## Lokal bildanalys

Knappen **Analysera med lokal AI** skickar en förminskad bild i taget och en fråga om dess roll till den [lokala bildmodellen](0178-studio3-crystal-vision.md). Om en bild inte kan tolkas står dess tidigare ord kvar. Vid avbrott kasseras hela analysen. Modellens ord är ett redigerbart förslag. Färgproven hämtas från själva bilden även efter analys.

Endast de valda stilorden och färgerna lämnas till ritmodellen. Ingen referensbild eller instruktion sparas automatiskt. **Spara i Crystals stilminne** sparar användarens val genom det [befintliga stilminnet](0177-studio3-memory.md). När minnet raderas behålls det aktuella urvalet och favoriterna i Inspiration.

## Kontroll

[Paneltesterna](../../tests/studio3CrystalReferences.test.ts) täcker rollbyte, färgurval, gränser, favoritval, profilbyte i en annan flik, avbrott, sena svar, lokal reservtolkning och lagringsfel. En visuell tyngdpunkt kan påverkas av en stökig bakgrund. Användaren kan därför ändra både de enskilda orden och det samlade förslaget.
