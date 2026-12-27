# 0195 · Projekthistorik i Crystal och en lokal teknikbank

## Beslut

Crystal har ett eget lokalt register med utkastets beständiga nyckel som identitet. Två plagg kan ha samma projektnamn. En kopia med en ny nyckel får sin egen historik. Att öppna Crystal för första gången skapar ett utkast även om plagget ännu inte ändrats.

IndexedDB sparar de senaste 32 frågorna med svar, senaste förhandsvisade skiss och senaste godkända mönster från **Skapa på plagget**. Skissens befintliga gränser gäller även vid omladdning, högst tolv steg och två skilda raster per skiss. Kommandon för enskilda lagermodifieringar kan återanvändas som text. Osända meddelanden och vanliga engångsförslag sparas inte som skisser. Historiken stannar i webbläsaren på samma adress och följer inte med projektfilen eller profilkopian.

Vid återöppning jämförs hela den aktuella projektbeskrivningen med det sparade projektet. En avvikelse, även en ny sida eller ett låst lager, stoppar återupptagning. Texten går fortfarande att återanvända. Utgångsprojektet läses genom ordinarie projektvalidering. Skissen beräknas på nytt från sina egna kurvor, inställningar och tidigare lager. Inga nya modellanrop krävs för att granska den. **Använd förslag** behövs för att ändra plagget. Det återskapade mönstret ersätter sin tidigare version genom ordinarie förhandsgranskning. När användaren rensar historiken lämnas projekt och lager kvar.

## Originalmotiv

När användaren anger ett igenkänt figurmotiv med dekor, exempelvis en svan med stjärnor, begär Crystal egna konturer från den lokala språkmodellen. Frihandsläget finns kvar för fria motiv. Flera kurvor i en gemensam figur speglas eller skalas tillsammans vid variantval. Delarna behåller sina inbördes lägen även vid sömmar. Vanliga material-, kollisions- och placeringskontroller gäller. En bild kan fortfarande behöva förfinas manuellt.

**Lokal geometri → Blommandala** genererar egna konturer på datorn med tre till nio kronblad. Varje kronblad kan redigeras som ett eget lager. Ett nytt frö via **Ny skiss** varierar böjning, rotation och kronbladens proportioner. Ingen språkmodell behövs.

## Pinterest och inspiration

I **Bibliotek → Inspiration** går det att välja en samling från en tavla eller ange en källänk under **Importera pins med källor**. En tavla kan användas för flera lokala bilder. För olika källor kan användaren hämta en JSON-mall och välja den ifyllda listan och bildfilerna samtidigt. En lista är högst 300 000 byte och innehåller högst 250 rader. Varje rad anger ett filnamn och en Pinterest-adress. Namn, samling och taggar är valfria.

```json
[
  {
    "file": "bild.jpg",
    "url": "https://www.pinterest.com/pin/123456/",
    "name": "Ringar",
    "group": "Tekniker",
    "tags": ["cirkel"]
  }
]
```

Filnamnen måste matcha de valda bilderna entydigt. Hela listan valideras först. Varje godkänd bild och dess metadata sparas sedan tillsammans. Vid fel på en enskild bild kan övriga bilder ändå sparas. Källimport hoppar över redan kända pin-id:n och identiska miniatyrer. Den skriver aldrig över tidigare bilder. Importen läser bara lokala filer. En Pinterest-länk öppnas först vid ett aktivt klick.

**Föreslå och spara teknik från prickarna** är frivilligt. Vid senare analys används originalfilens punktcentrum från samma detektor som vid vanlig bildimport. Upp till 192 punkter används som utgångspunkt för att mäta närmaste grannars riktningar. Regelbundna steg med fyr- eller sextalig rotationssymmetri föreslår rutnät, diagonal eller förskjutna rader. Band med gemensamt centrum måste täcka större delen av varvet för att föreslå ringar. Jämförelsen använder två redigerbara fyllningar på samma form. Mått och stenstorlek väljs separat. Vid osäker geometri kan användaren ändå hämta färger och få ett tydligt märkt förslag från bildens täthet, namn och taggar.

## Verifiering

Automatiska tester finns i `studio3CrystalJournal.test.ts`, `studio3CrystalOriginal.test.ts`, `studio3PinImport.test.ts` och `studio3DotTechnique.test.ts`. Utöver enhetstesterna kontrollerades omladdning före och efter godkännande i Chromium, liksom JSON-import av en lokal referens med 168 prickar i sex ringar och jämförelse med spiral. Språkmodellens gränssnitt testades med ett simulerat svar. Testservern hade ingen ansluten lokal modell.
