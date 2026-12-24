# 0167. Lokala förslag i Studio 3

## Bakgrund

Vid redigering ska en användare kunna beskriva en ändring utan att lämna plagget. Bildreferens, ny AI-bild och färdig mall behöver olika steg. Ett förslag kan vara felaktigt eller komma tillbaka efter att användaren bytt lager.

## Beslut

Crystal är en verktygspanel i Studio 3. Den kan öppnas med knappen, med ⌘K eller Ctrl+K och genom att högerklicka på motivet. Den lokala kommandotolken läser svenska mått, riktningar, ord inom citattecken, färg, stenstorlek och en begränsad uppsättning åtgärder. För öppna idéer kan användaren gå till bildpanelen med en förifylld beskrivning. En bild som läggs till från panelen öppnas som en egen förlaga. Bildgenerering kräver en separat handling.

Servern tar emot användarens fråga och aktuell lagertyp. Vid tolkning får språkmodellen bara frågan och en fast lista över kommandon med svenska förklaringar. Webbläsaren anropar samma lokala server som övriga modellverktyg använder. Endast prototypen på port 3033 accepterar Crystal-kommandot. Servern använder den redan startade, versionskontrollerade modellen med molnanslutningen avstängd. Svarsalternativen begränsas till nycklar i en gemensam lista och kontrolleras på båda sidor. Modellen får inga filnamn, bilder eller projektdata automatiskt. En text som användaren skriver kan förstås själv innehålla sådana uppgifter.

Förslagen byggs med projektets vanliga funktioner. Ett förslag knyts till projektobjektet och den valda lageridentiteten. Canvasen kan växla mellan de båda scenerna. Åtgärden får ändra historiken först vid godkännande. En följdändring kan utgå från ett väntande förslag. Jämförelser och lokala ändringar i en lassomarkering utgår alltid från samma original. Vid byte av projekt eller lager avbryts väntande arbete. Användaren får en varning om en ändring skulle påverka låst heltäckande strass, överskrida ett gränsvärde eller ge placeringsfel.

Ett lasso samlar en begränsad polygon i plaggets millimeterkoordinater. Varje markerad sten refererar till sin källsten. Ett länkat spegelpar följer samma urval på båda sidor. Om en åtgärd kräver fristående stenar anger förslaget det. Efter infogning går det att ångra och gå tillbaka till lagerreceptet. Enstaka färgändringar flyttar inte orelaterade stenar. Panorering och zoom är möjliga under granskningen.

Vid två bildförlagor beräknar `applyIdeas` två mittpunkter runt den gemensamma omslutande rektangeln. Varje bild får ett separat lager med en kantlucka på 10 mm i den valda riktningen. Båda lagren måste klara scenkontrollen och rymmas i en projektfil. Importen avbryts om placeringen skulle flytta ett låst heltäckande lager. Båda lagren går att ångra tillsammans.

## Kontroll och begränsningar

- Se `tests/studio3Crystal*.test.ts` och `e2e/crystal.spec.ts`. Prova också en verklig svensk fråga med den lokala modellen och ett projekt i en separat webbläsarprofil.
- Stora scener beräknas vid val av variant. I mindre scener går det att se flera miniatyrer direkt.
- Modellen föreslår en känd handling i taget. Visuell betydelse som ”ögonen” behöver en markering. Lagerkontroll kan inte upptäcka veck eller felmätta sömmar.
- Lokala förhandsbilder är skilda från SVG-skärfiler. Provskärning med användarens eget material återstår.
