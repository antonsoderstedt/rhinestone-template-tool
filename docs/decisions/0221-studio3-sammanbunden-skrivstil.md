# 0221 · Sammanbunden skrivstil i egna strassalfabet

28 december 2026 · [Avstånd i egna strassalfabet](0220-studio3-bokstavspar.md)

## Bakgrund

Det minsta avståndet mellan två bokstäver kan ligga långt från avslutet på den första. Då kan bokstävernas kroppar se trånga ut samtidigt som en rad stenar saknas mellan slutet och nästa ingång. En enskild bokstav ska samtidigt fungera som en egen schablon.

## Beslut

Ett eget alfabet får ange extra stenlägen för bokstavspar i `kerning.joins`. Alfabetet bestämmer både ordningen på stenarna och vilket drag som fortsätter. För par som möts direkt räcker ordinarie `pairs`. Varje nyckel i `joins` måste finnas i `pairs`. En skarv omfattar 1–16 stenlägen och totalgränsen för skarvar är 12 000. Samma validering gäller alfabet och projekt.

- Punkterna är angivna i mm i den vänstra bokstavens ursprungliga koordinatsystem. De följer dess skala och får den valda håldiametern. Eventuell extra bredd fördelas längs skarven.
- Endast intilliggande tecken ansluts. Ett mellanslag, ett radbyte eller ett ordslut lämnar avslutet fritt. Separata bokstavskort behåller sina egna punkter.
- I ett ord hör de infogade punkterna till den vänstra bokstaven. De ingår i den ordinarie kontrollen av hålavstånd, stenantal, böjning, uppdelning, lager och export. Vid ändring av ordet görs valet av skarvar på nytt.
- Gamla projekt behåller sin geometri. Öppna ett alfabet eller ett projekt som innehåller skarvar för att använda dem. Data följer med filerna och är oberoende av installerade typsnitt.

## Kontroll

`tests/studio3AlphabetKerning.test.ts` provar fria avslut, mellanslag, radbyten, teckenföljder, separata kort, manuell justering, skala, ogiltiga filer, kollisioner, budget, återöppning och export. För varje nytt alfabet behöver man också kontrollera verkliga bokstavspar och långa överhäng i hela ord. En kontroll av rak text i grundstorlek gäller bara den inställningen. Provskär med rätt material och stenar.
