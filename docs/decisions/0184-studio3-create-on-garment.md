# 0184 · Skapa och ändra mönster direkt på plagget

## Beslut

Crystal öppnar **Skapa på plagget** i sin befintliga panel. Beskrivningen gäller den aktiva sidan, valt område eller en tillfällig linje eller lasso i millimeter. Det finns fyra vägar.

- Fri skiss ber den lokala textmodellen om en komposition. Crystal kompletterar tydliga önskemål om kända motiv och tillämpar fysiska gränser i editorn.
- Bara frihand begränsar modellens geometri till öppna och slutna kurvor med egna punkter. En giltig kurva kan vara en dålig avbildning.
- Lokal geometri placerar kända delar med deterministiska regler utan en modell.
- Illustration ritar en bild lokalt med Draw Things. Originalet kan visas och tolkas som detaljer, kontur eller fylld silhuett. Byte av tolkning kräver ingen ny bild. En illustration använder en stenstorlek. Delar inuti bilden kan inte flyttas som egna motiv.

## Förslag och ändringar

Varje förslag utgår från ett oförändrat projekt. Variantknapparna ändrar geometri och upprepningar från samma skiss i webbläsaren. Exakta följdfrågor, till exempel färgbyte, motivbyte och antal, hanteras med regler där det går. Friare omtolkning kan behöva en ny modellförfrågan. Avbrott och byte av underlag gör pågående svar inaktuella.

När placeringen fortfarande gäller reserverar Crystal först oförändrade delar på respektive yta och fördelar sedan utrymmet för nya delar. Det bevarar koordinater även när vänster och höger sida använder olika antal stenar. När ett lägre tak kräver det räknas placeringen om. Antal i lager är ett totalt tak över båda sidor. En gräns för nya stenar gäller det nya förslaget. Ett enda tak ersätter inte materiallistan per storlek och färg.

Ritläget har upp till tolv steg och två olika bildoriginal i minnet. En WeakMap knyter fortsatt redigering till den godkända projektinstansen. Vid byte av plagg, annan projektredigering eller återöppning från fil kan en gammal dialog därför inte skriva över senare ändringar. Projektfilen lagrar redigerbara lager. Referensbilder, modellens konversation och skisshistoriken följer inte med de genererade lagren.

## Tillverkning

Skissen räknas om till faktiska hål och eventuella vinylkonturer. Plagggränser, skydd för fickor och sömmar, övriga lager, kalibrering, lägsta avstånd och överlappningar kontrolleras på nytt. Granskning med lokal bildmodell är valfri och ger ändringsförslag. Den kan inte godkänna skärning. Ordinarie produktionsplan kontrollerar även varje projekt i en matchande kollektion.

## Följder

Ett markerat penseldrag kan användas som väg och döljas när resultatet godkänns. Tillfälliga hjälpmarkeringar behöver inte sparas som lager. På ett annat plagg i kollektionen beräknas placering och bredd på nytt. Kontrollera faktiska mått och gör en provskärning innan du kör hela motivet.

Se [stenmotorn](0179-studio3-free-engine.md), [placering](0180-studio3-crystal-areas.md), [den lokala skissmodellen](0181-studio3-crystal-planner.md), [referenser](0182-studio3-crystal-references.md), [kollektioner](0183-studio3-crystal-series.md) och [bildgranskning](0185-studio3-crystal-review.md).
