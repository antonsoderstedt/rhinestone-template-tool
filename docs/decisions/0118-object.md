# 0118. En arbetskopia, en gemensam historik och kontrollerade objekt

## Beslut

En arbetskopia övergår till ett fryst lager i ett steg. Samma motiv ska förekomma exakt en gång i förhandsvisning, lagring och export. Ett sent generatorsvar får inte återskapa arbetskopian. För en uttrycklig kopia används Duplicera. Radering av arbetskopian är ett separat kommando. Tom manuell källa tillsammans med sparade lager öppnas som lager utan en tom redigeringssession.

Historiken håller upp till 50 steg med delade oförändrade data. Stenkommandon och lagerkommandon delar ordning, även när användaren tar tillbaka ett lager för stenredigering. Tidigare räknare används för knappstatus. Historiken sparas inte i projektfilen. Efter automatisk reparation återställer Ångra de tidigare stenarna som redigerbara. En ny ändring lämnar den tidigare grenen för Gör om.

Projektet använder fortfarande schema 1. Objekt med tilläggsfält får objectVersion 1. Tidigare projekt utan markören läses på vanligt sätt. Okänt objektformat eller okänd radmetod ger ett fel som förklarar att läsaren behöver uppdateras. Originalfilen ändras inte vid inläsning. En äldre klient kan själv behöva uppdateras för att läsa nya lägen. Text- och bildkällor valideras även när de följer en fryst stenlista. För ett omformat konturlager sparas den tidigare källan separat. Användaren måste godkänna att öppning av originalet ersätter den ändrade geometrin. Manuell stenredigering bevarar namn, källinställningar och läge också när användaren sparar mitt i en ändring.

## Mått och geometri

Arbetsytan använder millimeter internt. B/H beskriver hålens ytterkanter och X/Y deras övre vänstra hörn. Frysta mallar skalar centrumavstånd med bibehållna håldiametrar. Faktorn beräknas mot de yttre hålen även när olika stora hål byter plats som ytterst. Proportionslåset verkar på avstånden mellan centrum. En kontur med fyllning räknas om vid ändrad geometri. Dialogen visar båda alternativen med verkliga hålmått och antal före godkännande. Återgång eller Escape ska lämna geometrin orörd.

Omgivande lager kontrolleras även vid förflyttning, spegling, rotation och skalning. En befintlig konflikt får förbättras, men inte förvärras. Den nuvarande jämförelsen utgår från minsta avstånd inom gruppen eller mot övriga lager. Två vektorkonturer kan fortfarande dras över varandra för Kombinera. Slutlig exportkontroll gäller även då. Ett ogiltigt lager behöver kontrolleras efter redigering, eftersom ett oförändrat minsta avstånd inte utesluter nya konflikter i andra delar.

En aktiv giltig mätprofil följer med geometrikommandot. Den projekteras på den aktuella reducerstatusen så att en rad snabba kommandon inte använder en gammal kopia av dokumentet. För genererade stenar bevaras även den visade lilla förflyttningen när operatören börjar redigera. Oförändrade lager och tidigare historik behåller originaldata. Importerade fasta hål behåller sina uppmätta diametrar och markeringar för okänd storlek.

## Vy och tangentbord

Verktygsinställningar och inspektör kan döljas oberoende på dator. Visa allt återgår till arbetsområdet. Anpassa till motiv utgår från visade stenar. Verklig storlek kräver att användaren mäter en 200 CSS-pixel lång linje och anger millimeter för aktuell skärm, fönsterstorlek och webbläsarzoom. Upprepa efter förändrad visning. Detta är oberoende av materialkalibrering. Hög kontrast är en lokal visning med ljusa stenar på mörk bakgrund.

På WebKit passerade Tab textfält och listor men hoppade över knapparna i alla 120 steg. Explicit tabIndex 0 på Export lät knappen behålla sin naturliga plats efter Öppna i denna miljö. Enter på ett numeriskt fält förhindrar standardaktivering, så att samma tangenttryck inte kan stänga en ny dialog. Kortkommandon på arbetsytan är inaktiva när en dialog är öppen.

## Kontroller och kvarstående prov

- 244 fokuserade enhetstester i 16 sviter gick igenom. Bland annat prövas 126 hål efter tillägg och lagring, 252 efter avsiktlig kopiering, blandad historik, mätprofil, 15 radvärden och avvisning av okända versioner. Två äldre testprojekt med läget focus lästes och sparades om i minnet med samma läge.
- Se e2e/canvas-controls.spec.ts. Vid 1 512 × 739 px var den ritbara ytan 810 × 498 px med öppna sidopaneler och 1 277 × 498 px med båda infällda. Tidigare referens var 806 × 454 px. Skärmtestet angav 50 mm och kontrollerade 4 CSS-pixlar per mm. SVG före och efter ändrad kontrast jämförs byte för byte. Nytt test omfattar även 150,25 mm, två ångrasteg och avbruten samt genomförd omfyllning.
- **Safari på verklig enhet återstår.** Anteckna macOS, Safari-version, skärm, zoom och inställningen för tangentbordsnavigering i systemet och i Safari under Avancerat. Prova båda lägena för Tab-markering av alla objekt. Börja i textfältet, skriv KEYS, tabba till Export, notera ordning, synlig fokusring och antal steg. Enter ska öppna dialogen. Tab och Skift+Tab ska stanna i dialogen. Escape ska stänga den och ge fokus tillbaka till Export. Anteckna separat om Alternativ+Tab krävs. Upprepa från början efter sidladdning.
- Mått på verklig skärm, klippning av decimaler med användarens exakta skärminställningar, originalbilden av katten, användartester och fysiska prov återstår. Status för ett lyckat digitalt prov säger inget om slutlig passning i materialet.
