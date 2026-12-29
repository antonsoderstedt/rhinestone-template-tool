# 0215 · Font Studio i Eget alfabet

## Beslut
Bygg vidare på Studio 3:s befintliga bildanalys, egna alfabet, ord, kort och JSON-format. Den äldre importen för fyllda bokstäver och enstaka rader ligger kvar. Inga nya tjänster eller externa bildanrop behövs.

## Första etapp
En prickad bild, en aktiv SS-profil och högst 64 unika tecken totalt. Användaren anger bildbredd inklusive marginaler och skriver ett facit rad för rad. Motorn föreslår radgränser i de största luckorna mellan stenarnas y-koordinater. Förslaget kan hamna mellan prick och bokstav. Granska därför gränser och baslinjer i originalbilden. Baslinjen startar vid 84 procent av varje rad. Importen ersätter befintliga tecken först när alla rader klarat kontrollerna och användaren godkänt hela bilden.

## Verifiering
Kör npx vitest run tests/fontSheet.test.ts tests/fontSheetFlow.test.ts tests/studio3AlphabetFlow.test.ts och npm run typecheck. Prova även visuellt med ÅÄÖ och fgy på egna rader. Kontrollera att avbryt lämnar alfabetet orört, att fel på sista raden blockerar hela importen, att JSON kan öppnas igen och att ord och kort använder rätt baslinje.

## Fortsatt arbete
Mät precision och återkallning mot manuellt verifierade bilder för SS6 och SS10. Prioritera redigering av enskilda observationer, per-bildkalibrering och teckenförslag. Bevara originalobservationer separat innan stöd för flera storlekar, genererade tecken och installerbara fonter införs. Fysisk provskärning återstår.
