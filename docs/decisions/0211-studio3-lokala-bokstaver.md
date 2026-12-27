# 0211 · Lokala strasstypsnitt och SVG-alfabet

## Bakgrund

När anslutningen till det lokala API:t bröts kunde en tillgänglig fontfil hoppas över. Ett misslyckat anrop eller en saknad bokstav kunde bli kvar i minnet tills sidan laddades om.

## Beslut

Webbläsaren provar först API:t. Om svaret saknas eller fonten inte går att läsa provar laddaren den privata OTF-filen för vald stenstorlek och därefter samma typsnitts gemensamma fil `-any.otf`. För SVG-bokstäver används alfabetets lokala JSON-fil för vald storlek. Utan storleksval gäller alfabetets originalstorlek. HTML-sidor avvisas även om de innehåller SVG-ikoner.

Samtidiga anrop delar pågående läsningar. Laddaren behåller lyckade resultat i minnet och släpper misslyckade försök. Om en efterfrågad bokstav saknas får nästa försök läsa paketet igen. De privata filerna måste finnas lokalt enligt ADR 0117.

## Verifiering

`tests/offlineLetterLoaders.test.ts` provar avbrott, oläsbara svar, saknade filer, delade läsningar och återhämtning på samma sida med en syntetisk font och små SVG-exempel.
