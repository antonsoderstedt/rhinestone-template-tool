# Studio 3 på din Mac

Öppna **Starta Studio 3.command** i projektmappen. Genvägen startar [Studio 3](http://localhost:3033/studio3) på datorn. Studio 2 har kvar sin egen start och sina projekt. Behåll samma webbläsare och adress när du vill fortsätta på ett lokalt utkast.

## Från bild till mall

1. Välj **Egen bild → Välj bild** och öppna originalfilen.
2. Klicka på **Gör om min bild till strass**. Du behöver varken en bildbeskrivning eller en AI-modell.
3. Om bilden redan består av prickar, kontrollera antalet i **Befintliga prickar**. Jämför alternativen i tabellen. Om bilden är ett porträtt, prova **Detaljer**. Förstora ögon och tunna linjer innan du bestämmer storlek.
4. Välj **Lägg till på plagget** och kontrollera måtten. Om motivet är för stort för din placering kan du välja en annan storlek eller, när det erbjuds, öppna det på en ny T-shirt.
5. Använd **Förhandsvisa** för att se plagget. Öppna **Exportera → Hämta provmallar och guide** för skärfilerna. Kontrollera måtten i skärprogrammet och provskär med ditt material. Om du ändrar storlek i skärprogrammet ändras även håldiametern.

| Val för en prickbild | När det passar |
| --- | --- |
| Originalskala | Bevarar prickarnas relativa lägen och försöker återge deras typiska storlek i förhållande till motivet. Bilden anger ingen säker fysisk storlek. |
| Exakta lägen | Minskar bredden så långt den valda profilen tillåter med samma relativa lägen. |
| Kompakt | Flyttar vissa stenar lite för att få plats på en mindre yta. Läs största förflyttningen och kontrollera antalet ark. |
| Luftigare | Ökar mellanrummen när den ursprungliga tätheten redan kräver mer plats än bilden antyder. |

Tillgängliga förslag beror på motivet och stenstorleken. Alla behåller de upptäckta prickarna. Om prickar ligger ihop kan två ha lästs som en. Jämför med originalet.

## Skapa under tiden du designar

Öppna **Skapa med AI** direkt ovanför plagget.

- **Fri AI-bild** skapar en ny illustration. Beskriv motivet och välj **Skapa AI-bild och strassförslag**. För en ny tolkning av ett foto, lägg till en referens och välj **Skapa ny AI-bild från min bild**. Draw Things kan ändra detaljer.
- **Exakt text** gör ett namn eller ett ord till strass. Skriv ordet och välj **Visa texten i strass**.
- **Strassmotiv** skapar redigerbara former. Beskriv en form och välj **Skapa strassförslag**.
- **Egen bild** utgår från bilden du väljer. **Förenkla med lokal AI** kan ge en annan teckning när originalet har för många detaljer.

Spara en egen kopia under **Projekt → Spara projektfil**. Använd **Öppna Studio 3-fil** för att läsa in den igen. Webbläsarens automatiskt sparade utkast kan försvinna om du rensar webbplatsdata.

## Bygg på en ny dator

Kör följande i projektmappen med Node och npm installerade. Första installationen av paket kräver nätverk.

```sh
npm ci
NEXT_PUBLIC_STUDIO_PRIVATE=1 NEXT_PUBLIC_SYNC_ENABLED=0 NEXT_TELEMETRY_DISABLED=1 npm run build
npm run studio3:local
```

Genvägen använder det färdiga bygget. Lokala modeller och privata bibliotek ingår inte i Git. Servern letar efter modeller i `../work/local-design` eller `STUDIO_MODEL_DIR`. Modellstatus visas i verktyget. Bildkonvertering, text och former fungerar även utan modell. Mer om bakgrunden finns i [underlaget](STUDIO3_RESEARCH.md) och [beslut 0157](decisions/0157-studio3.md).
