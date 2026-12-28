# 0219 · Hitta och jämföra strasstypsnitt med bibehållna mått

28 december 2026 · [Alfabetens form](0215-studio3-rena-alfabet.md) · [Kontrollprotokoll](../STUDIO3_OMPROV_11_18.md)

## Valet av bokstäver

Användaren ska kunna börja med ett ord, hitta en stil, se om den ryms och välja höjd i samma vy. Vi använder egna bokstavsformer. Dekor placeras separat. Handstil, skrivstil, block, sport, siffror, modern, gotisk, retro, bubblor, art déco, seriff, monogram, enkelrad och kontur är sökbara stilar. En källa kan passa flera stilar. Ett nummer är ett användningsområde för exempelvis sportalfabet. Enbart sifferkällor behöver inte stödja text.

Underlaget för indelningen var användarens kategoriöversikt och jämförelser av [populära strasstypsnitt](https://www.therhinestoneworld.com/popular-rhinestone-fonts), [moderna typsnitt](https://www.therhinestoneworld.com/Modern-Fonts--Rhinestone_c_3393.html), [skrivbara alfabet på Etsy](https://www.etsy.com/market/typable_rhinestone_fonts) och Rhinestone Genies [bokstäver](https://rhinestonegenie.com/rhinestone-templates/letters/) och [typsnitt](https://rhinestonegenie.com/templates/fonts/). Referenserna gav idéer till hur sökningen kan ordnas. Externa teckningar, typsnittsfiler och privata tavlor ingår inte i de nya alfabeten.

## Samma val från första prov till fil

- Identiteten är källans ID. Ett namn kan förekomma hos en font och flera schabloner med olika hålplacering. Behåll tidigare projekts källor. Okända och flertydiga namn i Crystal måste förtydligas. En sökning med SS10 ska använda SS10 även i miniatyr och vid val.
- Textverktygen delar ett ännu oplacerat ord. Avbryt jämförelsen med Escape för att behålla utkastet och återgå till öppnaren. Efter misslyckad fonthämtning kan samma fil efterfrågas igen.
- Grundskalan utgår från största synliga prov på varje axel, avrundat uppåt till nästa tiotal mm. Den visas med måttband. Förstoring är till för detaljer. Färgantalet bestäms av kanaler i det aktuella ordet. Visa faktiska mått, närmaste fria hålkant, eventuell omvandling till versaler och stenbudget inklusive kopior. Största fria cirkel uppskattas på ett 32 × 16-rutnät i hela ordets omskrivande rektangel. Värdet kan ligga mellan bokstäver och säger inget säkert om exempelvis öppningen i ett e.
- För Studio 3-alfabet är Normal förval. En uttrycklig stor höjd sparas som `large: true` på texten och i kortpaketet. [Motorspecifikationen](../RHINESTONE_ENGINE_SPEC.md) beskriver mellanförankringar och avstånd. Hålen behåller vald diameter. Gamla filer som saknar fältet får ursprunglig geometri.
- På ett lokalt inspirationskort kan ett ord provas med justerbart mått, båge och fristående krans. Jämför mot grundformen och öppna provet som egna lager. Privata bilder, länkar och anteckningar följer inte med i den delbara provfilen.

## Skydd för tidigare arbete

Profilflytt kontrollerar urval och aktuella revisioner innan filen hämtas. Lokalt arkiv skiljer på väntande, bekräftade och misslyckade kopior. Filgränsen 25 000 000 byte räknas på sparad UTF-8. En för stor fil får inte byta ut det öppna arbetet. Kontrollera återöppning och avbrott med flera flikar.

## Reproducera

Kör `npm test -- tests/studio3DisplaySize.test.ts tests/studio3ElevenRoundtrip.test.ts tests/studio3ProfilePanel.test.ts tests/studio3Sources.test.ts tests/studio3SixteenFaces.test.ts`. Kontrollera även `e2e/studio3Typography.spec.ts` i Chrome. Skapa prov i en separat utdatakatalog.

```sh
npx tsx scripts/studio3-font-proofs.ts ../Rena-typsnitt.html
npx tsx scripts/studio3-alphabets.ts ../Studio3-12-alfabet.zip
npx tsx scripts/studio3-alphabets.ts ../Studio3-12-alfabet-stor.zip --large
npx tsx scripts/studio3-alphabets.ts ../Dagg-extra.zip --extra
npx tsx scripts/studio3-alphabets.ts ../Dagg-extra-stor.zip --extra --large
```

Öppna ett uppackat `alfabet.studio3.json` via Text → Strasstypsnitt → Öppna alfabetspaket. Kontrollera arkets mått vid import. Genomför läsprov och materialprov separat.
