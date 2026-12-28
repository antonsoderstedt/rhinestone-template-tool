# 0218 · Närbilder och missade stenar i plaggvyn

## Mål

Det ska gå att se en enskild bakficka i detalj och att upptäcka ett saknat motiv på baksidan. Förhandsvisningen kan använda en annan geometrisk modell än skärningen. Kamerans vinkel, ljuset och tygets rörelse hör bara till vyn.

## Beslut

Under **Vinkel & närbild** visas 0°, 90°, 180° och 270° samt delarna på den aktuella plaggsidan. 0° är alltid framsidan, även när vyn öppnas från ryggen. Vinkeln räknas om till en relativ kameravinkel. Val av plaggdel riktar kameran rakt mot vald sida. Fokus för ärmar använder samma förflyttning som vid montering av stenarna. Eget foto använder i stället den uppmätta bildens koordinater.

Både den plana bilden och 3D-modellen kan sakna träffar. Vi sparar index till stenarnas ursprungliga lista medan projektionsmotorn arbetar med ett filtrerat urval. Vid ett bortfall beräknas en ruta i mm runt de berörda stenarna på respektive sida. Användaren kan öppna en närbild av området från meddelandet. Inga stenar tas bort ur projektet. Storleken och antalet i skärfilen bestäms fortsatt av produktionskontrollen.

Modellvyn använder ett lokalt tygprov. Om det inte kan laddas finns en förenklad tygstruktur. Huvtröjans fyra delar delar samma normaltextur. Texturen läses som linjära normalvektorer och en tangentbas beräknas för de indexerade delarna efter storleksanpassning. Originalfilen ändras inte. GLB-kontrollen ger fortsatt fyra varningar för tangentdata och en för bildprofil i huvtröjan. T-shirten saknar varningar. Båda filerna passerar utan valideringsfel.

## Kontroller

`tests/studio3FifteenPreview.test.ts` kontrollerar 504 kombinationer av modell, storlek och sida. 4 727 namngivna områden testas med två håldiametrar, ett niopunktsmotiv och ett separat prov med söm- och fickskydd. Provpunkter och passform på en verklig vara måste bedömas separat. Testet av två egna plagg använder samma etikett och olika uppmätta mått.

`tests/studio3GroundProjection.test.ts` kontrollerar index och träffytor i båda riktningarna. `e2e/studio3Manual.spec.ts` provar kameravinklar, närbild, tyg, rörelse, båda sidornas PNG-bilder samt reservläget utan WebGL. `npm run studio3:models` validerar källfilerna.
