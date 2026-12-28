# 0223 · Verktyg för markeringen och lokala schablonfamiljer

28 december 2026 · [Bokstavspar](0220-studio3-bokstavspar.md) · [Skrivstil](0221-studio3-sammanbunden-skrivstil.md) · [Färgkanaler](0222-studio3-egna-fargkanaler.md)

## Arbetsytan

Vänsterkanten används för att skapa motiv och öppna projekt. Ovanför arbetsytan finns de verktyg som passar markeringen eller den aktiva pennan. Högerkanten visar lager, färger och detaljer. På en smal skärm hamnar fler val i menyn Fler. När ett ord placerats stängs verktygspanelen så att plagget syns.

`toolbar/items` styr vilka val som erbjuds. `toolbar/edits` beräknar varje förslag från det senast bekräftade projektet. Sena svar från tidigare förslag ignoreras. Använd sparar en ändring i historiken. Avbryt och Escape kasserar förslaget. Lager som uttryckligen avmarkerats i en grupp står kvar när de valda lagren flyttas. Nästa vanliga klick på gruppen markerar hela gruppen igen.

En bokstav kan flyttas i förhållande till grannarna med Tecken. Justeringarna sparas i projektet. För en sparad söm använder verktygsraden och Crystal samma beräkning vid ordbyte och ändrat avstånd. När böjning kräver större bredd visas det nya måttet före godkännande. Befintliga kontroller av hålavstånd och export gäller även här.

## Typsnitt och schabloner

Vanliga typsnitt grupperas efter källa och familj. Varje variant behåller sitt eget id för äldre projekt. Favoriter delas mellan de båda menyerna och kan användas under sessionen om webbläsaren blockerar lagring.

Queen och Simple Sport Narrow använder lokala hålpositioner för SS10. Sport startar med 5 mm extra mellan bokstäverna. Ett äldre projekt behåller sitt sparade värde. Vid identifiering jämförs både bokstavsgeometri och regler för par, tripplar och skarvar. En separat färgmarkering på stenen bevarar kanten vid upprepade färgbyten.

En rak rad i originalstorlek kan ge återanvändbara kort, skarvar och passningsguide. Identiska kort sparas en gång i varje ZIP. Guiden placerar varje förekomst och har en kontrollinje på 50 mm. Måtten kontrolleras digitalt och behöver också kontrolleras på utskriften före skärning.

## Lokal installation och versionshantering

Den spårade modulen `app/studio3/alphabets/localFaces/index.ts` gör att en ren arbetskopia kan starta utan privata alfabet. Den lokala installationen har en separat `localFaces.ts` och data under `faces/`. Den lokala filen har företräde vid bygge. Git och det separata byggsteget för webbpublicering utesluter dessa filer. Ett direkt statiskt bygge avbryts om den lokala modulen finns i arbetskopian.

Tester i en ren arbetskopia använder små syntetiska prov. För den lokala utgåvan jämförs de installerade korten och skarvarna också med originalen.
