# 0205 · En grundform för länkade kopior och redigerbara stenrader

## Bakgrund

Samma figur kan behövas en gång i spetsen av en V-ringning, åtta gånger i en krans och över en hel yta i förskjutna rader. En ändring ska slå igenom i de kopior som fortfarande hör ihop. En frigjord kopia ska kunna flyttas separat. När stenstorleken ändras måste det gå att se hur mycket plats de nya hålen behöver före en flytt.

## Beslut

Låt **Verkstad → Mönsterdel** fungera helt manuellt. Spara både inställningarna i `Layer.repeat` och de beräknade hålen i ett vanligt stenlager. Förhandsvisning, historik, fil och skärkontroll använder samma lager. Det krävs ingen nätanslutning. Äldre projekt kan sakna fältet.

- **Upprepa** samlar stenlägen från synliga, olåsta lager på aktuell sida. Grundformen är en kopia av deras fysiska geometri vid hämtningstillfället. Originalen ligger kvar och kan redigeras separat. Ena sidan av ett spegelpar används. En ändring i grundformen gäller alla dess länkade kopior. Vid frigöring får kopian ett eget lager och dess plats undantas från kommande beräkningar. Räkna om mittpunkten med lagrets rotation och spegling så att återstående stenar ligger kvar.
- **Bana** använder längd i millimeter. V-ringningen behöver udda antal och har en enda mittfigur. En krans och en sluten egen bana använder första läget en gång. Startmån, slutmån, riktning, fas, vridning och förskjutning styr kopiorna. Mitten, första eller sista platsen kan fästas på plagget. Ett valt penseldrag kan ge en egen redigerbar bana. Originaldraget döljs vid godkännande.
- **Stenrad** använder separata stopp längs banan för storlek, färg och extra mellanrum. Beräkna avstånd utifrån båda hålens radier och mät också den raka sträckan när banan böjs. På en ensam rad kan korsningen få en plats innan övriga stenar läggs. Flera rader kan utgå från samma punkt och öppna sig som en solfjäder. Visa antalet lägen som inte fick plats.
- **Schack** skiljer på att växla storlek, byta varannan sten i följd och lägga extra stenar i luckorna. Ett eget val av färg eller storlek knyts till platsens löpnummer i radordning. Luckorna numreras sist.
- **Strössel** beräknar hur många platser som ryms med den största valda håldiametern och valt mellanrum. Ett sparat frö styr spridningen. Fördela procent efter största rest med palettordning vid lika rest. Vid 95 platser och 70/20/10 procent blir det 67/19/9 stenar. Be om godkännande om färre stenar ryms än användaren begärt.

## Kontroll och gränser

Kontrollera alla hål med materialprofilens kantavstånd och avrundningsreserv. Visa för täta lägen och exempel på skarvar, inklusive mötet mellan första och sista kopian. Kontrollera hela plaggsidan före varje tillägg och behåll spärren för låsta fyllningar. En förhandsvisning ändrar inte projektet. En ändring som godkänns är ett steg i historiken.

**Byt storlek och jämför avstånd** visar ursprungliga och föreslagna mått i samma skala. Flytta centrum först efter uttryckligt godkännande. Lägg förslaget i ett nytt lager och dölj originalet. Skyddsytor behåller sina koordinater på plagget. Om ett mönster har ändrats utanför verkstaden behöver användaren bekräfta att stenarna får ersättas innan grundformen kan tillämpas igen.

Ett mönster kan innehålla högst 40 000 hål, en grundform högst 10 000 stenar och en egen bana högst 512 punkter. Projektets gränser gäller dessutom. Favoriter sparas separat i webbläsaren. En favorit används som en ny, självständig grupp. Projektfilen är rätt plats för att spara exakt placering och frigjorda kopior.

## Verifiering

Proven i `tests/studio3Repeat.test.ts`, `tests/studio3RepeatProject.test.ts` och `tests/studio3RepeatPanel.test.tsx` täcker bland annat sista skarven, fästpunkter efter rotation, förskjutna hörn, frigöring, återöppning, kurvbyten, färgstopp, fördelning vid platsbrist och SVG med 35 cirklar för sju figurer. Storleksprovet visar 21 för täta hål vid byte av en tät rad från SS6 till SS10. Kontrollera material och passning med en fysisk provskärning före produktion.
