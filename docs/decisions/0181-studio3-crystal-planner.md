# 0181 · Lokala skisser med Crystal

## Beslut

Crystal får ett eget ritkommando på den privata startservern för Studio 3. Webbläsaren skickar en begäran till POST /_atelier/compose för en ny AI-skiss. De fem varianterna beräknas från samma skiss i webbläsaren utan ytterligare modellanrop. Samma ursprung, port 3033, lokal rubrik, högst 16 KiB och ett aktivt jobb gäller. Vid avbrott stängs även modellbegäran. Den befintliga textmotorn kontrollerar att den äger Ollama, att molnfunktionen är avstängd och att Qwen3 4B har rätt kontrollsumma. Ingen ny installation krävs.

Webbläsaren och startservern använder samma validerare. De bygger ett nytt underlag av beskrivning, kort sammanhang, stilord, högst fem färger, alternativnummer 1–5, slumptalsfrö och en eventuell tidigare skiss. Projekt, bildfiler, andra konversationer och inställningar för modellen ingår inte. Vid en fortsatt ändring får modellen föregående skiss och en uppmaning att behålla orörda delar.

Modellen lämnar en rubrik, en palett och en till tio delar som strukturerad JSON. Delarna får innehålla öppna kurvor och slutna konturer med egna kontrollpunkter, grundformer, upprepningar och tomrum. En del anger mittpunkt och utsträckning i procent av ett område. Kontrollpunkterna anger procent i den egna delen. För en ny del flyttar startservern vid behov in den oroterade ramen så att den ryms. Standardvärden för valfria modellfält är enkel kontur, första färgen, noll graders lutning, ett exemplar och fem varv.

Startservern avvisar ofullständiga svar, okända former och värden utanför gränserna. Webbläsaren kontrollerar skissen på nytt före användning. Modellen bestämmer aldrig håldiametrar, godkänner aldrig tillverkning och kan inte köra kod eller ändra projektet direkt. Editorn räknar om till millimeter, kontrollerar kollisioner och ger användaren ett förslag att granska.

## Kontroll och begränsningar

Testerna i tests/studio3CrystalCompose.test.ts täcker modellformat, lokala anrop, indata, tidigare kontrollpunkter, fel, avbrott och kö. Testa även med den installerade modellen. Jämför kurvorna mellan flera svar på samma fråga och kontrollera att en ändring behåller önskade delar. Giltiga koordinater garanterar varken att motivet blir igenkännbart eller att modellen följer alla detaljer i en ändring. Granska alltid skissen och kontrollera materialet med en provskärning.
