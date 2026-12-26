# 0200 · Crystal granskar skissen före godkännande

## Beslut

**Skapa på plagget** kontrollerar det nya förslaget på datorn. Projektets befintliga lager ligger kvar. Kontrollerna fungerar även med **Lokal geometri** och utan bildmodell.

- När stenarnas och tygets grundfärger har ett kontrastförhållande under 2 visar Crystal hur många nya stenar som kan vara svåra att se. **Prova tydligare kontrast** går i steg mot ljusare eller mörkare nyanser tills förhållandet når 3. Förslaget behåller variant, placeringar, storlekar och starkare accentfärger. Kontrollen utgår från relativa ljusstyrkor i sRGB. Den hoppas över vid eget plaggfoto. Glans, belysning och verkligt tyg kan ge ett annat intryck.
- Om stengränsen har tagit bort fler placeringar än 15 procent av det återstående antalet kan **Prova luftigare fördelning** minska tätheten från början. Åtgärden gäller fria stenskisser utan låsta placeringar eller särskilt angivet mellanrum. Om fler delar försvinner eller antalet bortvalda placeringar inte sjunker ligger den gamla skissen kvar.

**Visuell granskning** skickar en bild av sidan som visas till Macens lokala modell först efter ett aktivt val. Ett sidbyte avbryter pågående granskning och rensar inaktuella råd. Ett nytt förslag kan påverka båda sidor även när modellen bara har sett den ena. AI kan misstolka bilden.

Varje ändring går igenom den vanliga kontrollen av placeringar, stengräns och skärark. I en pågående skiss kan användaren jämföra det senaste förslaget med föregående steg på plagget, gå tillbaka till det senaste eller återta föregående steg. **Original** visar fortfarande projektet före skissen. Bara **Använd förslag** ändrar projektet.

## Sidval och historik

När användaren öppnar **Jämför med föregående steg** minns Crystal vilken sida som visas. Om det äldre steget bara har ett motiv på motsatt sida visas den sidan under jämförelsen. **Visa senaste förslaget** återställer sidvalet. Om både fram och bak har motiv behåller **Använd förslag** den synliga sidan och markerar dess första tillagda lager. Visningsbytet lämnar stenarnas placeringar och fördelningen mellan sidorna orörda.

Skissen sparas först när projektet godtar ändringen. Samma projektobjekt används för canvasen och den tillfälliga historiken. Webbläsarens journal kontrollerar också att projektet fortfarande motsvarar den godkända versionen innan skissen går att återuppta.

När den godkända sidan skiljer sig från den ursprungliga sparas den tidigare utgångssidan i `sourceSide` för varje steg som saknar den uppgiften. Det gör att **Aktuell sida**, handritade linjer, lasso och ordningen vid fördelning av ett gemensamt stenantal kan återskapas exakt. En ny markering utgår från den godkända sidan. Äldre sparade steg utan `sourceSide` använder den källsida som finns i journalen. En sida som redan skrivits över av en tidigare version kan därför inte alltid återställas.

## Verifiering

`studio3CrystalSketchCheck.test.ts` kontrollerar bland annat de enskilda stenarnas positioner. `studio3CrystalSketchPanel.test.tsx` kontrollerar jämförelse, återgång och godkännande. `studio3CrystalReviewPlan.test.ts` kontrollerar sidbyte och avbrott. `studio3CrystalFreeSession.test.ts` och `studio3CrystalJournal.test.ts` kontrollerar sparade skisser och återupptagna steg.

I en isolerad Chrome-profil började skissen på baksidan av raka jeans i storlek M. Efter godkännande på framsidan och omladdning återkom de 862 ursprungliga stenarna på baksidan vid jämförelse. Senaste förslaget visades på framsidan. Förloppet kontrollerades med både en dubbelsidig skiss och en skiss enbart på framsidan. Den fysiska provskärningen görs separat.
