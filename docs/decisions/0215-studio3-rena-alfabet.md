# 0215 · Sex nya strasstypsnitt och säker läsordning

## Mål

Ett litet namn, ett ryggtryck och ett tröjnummer kräver olika teckenbredder. Bokstäverna ska kunna läggas utan kringmotiv. Användaren kan lägga till dekorationer i ett separat lager. Ett hjärta skrivs som ett eget tecken.

## Beslut

De sex nya originalen har egna käll-ID:n. De äldre sex behåller sin geometri och sin ordning. Alla tolv kan användas lokalt utan AI. Ritningarna är nya och innehåller inga tecken från externa typsnittspaket.

| Familj | Käll-ID | Utformning |
| --- | --- | --- |
| Signatur | `original:signature` | Smal lutande handstil, korta avslut och uppåtgående öglor |
| Spira | `original:blackletter` | Bruten gotisk skrift med avsmalnande spetsar |
| Läktare | `original:varsity` | Kompakta block med en andra färg längs höger- och underkant |
| Gala | `original:deco` | Smala bågar, låga tvärstreck och vissa dubbla staplar |
| Rök | `original:retro` | Lutande breda, rundade drag |
| Initial | `original:monogram` | Breda proportioner, kontrasterande staplar och markerade fötter |

Originalen utgår från penndrag eller markerade stenlägen. Steg, hål och ramgränser följer ADR 0212. Kurvor anpassas efter sträckan och enskilda kordor. Läktare tilldelar huvudfärgen företräde vid korsande drag. Båda färgerna ingår i samma bokstavskort. För ord på plagg följer färgkanalerna med till projektet. Initial kan sättas som en eller flera bokstäver. Sammanflätning utförs inte automatiskt.

Utökade latinska namn kan skrivas direkt. Exempel är Zoë, José, Renée, Søren, İpek och Łódź. Den fasta standardsatsen innehåller fortsatt 80 tecken per stenstorlek. Extra tecken kan skrivas separat i kortläget. Andra alfabet och sammansatta märken utanför stödet ger ett fel med det tecken som saknas.

Efter manuella parjusteringar måste mittpunkten mellan varje teckens yttersta hål i sidled komma efter föregående mittpunkt på samma rad. En helt omkastad ordning kan annars passera hålkontrollen. Varje rad får en ny startpunkt. Överhäng är tillåtna. Kontrollen av faktiska hål görs fortfarande efter böjning och ändrad bredd.

## Kontroll

Kör `npm test -- tests/studio3NineFlow.test.ts tests/studio3NineOriginals.test.ts tests/studio3SixteenFaces.test.ts`. Prova 25 namn, språkvarianter, 80 kort, SS6, SS8, SS10 och SS12, två färger, återöppning och SVG. F02 återskapas med Dagg Li och −45 mm mellan tecknen.

Skapa det lokala formprovet med `npx tsx scripts/studio3-font-proofs.ts Rena-typsnitt.html`. Jämför ett eget ord på tre underlag och låt provläsaren öppna svaren först efter sin egen läsning. De digitala kontrollerna bedömer mått och lägen. Läsprov med fem personer, provskärning, borstning och lyft återstår som separata prov.
