# 0201 · Hitta verktyg i HTV, Plagg och Papercraft

## Beslut

Med **Hitta verktyg**, ⌘/ eller Ctrl+/ kan du söka direkt i den öppna studion. På små skärmar visas ett förstoringsglas i verktygsfältet. Du kan söka på svenska och engelska, till exempel efter **tryckyta** i HTV, **egna mått** i Plagg eller **limflik** i Papercraft. Sökningen körs i webbläsaren och fungerar utan Crystal.

Enter väljer första träffen. Med piltangenterna kan du välja en annan träff och med Esc stänger du sökningen. Kortkommandot lämnar inmatningsfält och öppna dialogrutor i fred.

## Arbetsytan och projektet

Varje studio anger vilka reglage och vyer som går att hitta. När sökningen öppnas hämtas namnen från de aktiva kontrollerna i studion. Det gör att tillgängliga verktyg kan variera med projektet. Sökningen läser varken projektets innehåll eller användarens filnamn.

Vid val av ett reglage öppnas rätt panel och eventuella hopfällda avsnitt. Reglaget får fokus. Att välja en träff för import, sparande eller export genomför alltså ingen filåtgärd. Vyer som 3D och förhandsgranskning av skärfilen öppnas direkt. I HTV ligger ett påbörjat namntryck kvar när du tittar på plagget och återvänder till arbetsytan. Texten ingår i projektet när du väljer att placera den.

## Verifiering

I `tests/studioToolSearch.test.tsx` testas tangentbord, filtrering, fokus, sidopaneler och att innehåll finns kvar vid navigering. Kontrollera även i webbläsaren med en smal och en bred skärm.

- Skriv ett namn i HTV, sök efter **3D** och gå sedan tillbaka med **arbetsyta**. Namnet ska finnas kvar.
- Ändra **egna mått** i Plagg och sök efter **flytta skarvarna** och **plaggfoto**. Kontrollera det sparade fältvärdet när du återvänder till måtten.
- Sök efter **limflik** och därefter **skapa en modell** i Papercraft. Rätt sida ska öppnas med oförändrat projektnamn.
