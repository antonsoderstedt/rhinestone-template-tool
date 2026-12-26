# Studio 3 · slutkontroll av den lokala Mac-versionen

Den 26 december 2026 granskades den privata versionen på grenen `codex/rhinestone-studio-3`. [Användarguiden](STUDIO3.md) beskriver hur man öppnar och flyttar ett projekt. [Verktygsguiden](STUDIO3_PARITY.md) visar hur man arbetar utan Crystal.

## Kontroller och resultat

Typkontroll, ESLint, produktionsbygge, Mac-paketering och signaturkontroll gick igenom. Vitest rapporterade 5 224 godkända tester i 422 filer och 53 villkorade undantag. Av dessa gäller 38 pappersmodeller med annan konstruktion och 15 särskilda typsnitt. Inget test stängdes av för den här ändringen.

Samtliga 60 valda Chrome-tester passerade. Arkivprov kördes med en egen datamapp på 3033. Efter den sista justeringen av denim kördes samma svit på en fristående testport där arkivfallen kontrollerar att den lokala funktionen är dold. Därefter startades den signerade appen via skrivbordsaliaset och kontrollerades på 3031 och 3033 med de installerade modellerna.

| Område | Resultat |
| --- | --- |
| Lokal start | Appens signatur, skrivbordsalias och Dock-mål kontrollerades. Samma Node-process svarade med samma bygg-id och arkivstöd på 3031 och 3033. Tio lokala adresser svarade med HTTP 200. |
| Arbete utan nät | En tom Chrome-profil med externa anrop blockerade öppnade startsida, Studio 3, verktygssökning, 3D, inspiration och profilflytt. Inga externa förfrågningar eller sidfel registrerades i detta prov. |
| Lokal AI | Ett svenskt önskemål om ett glesare mönster gav rätt kommando. En begäran om sol och vågor gav tre redigerbara delar. I Chrome skapades och godkändes sex nya lager på två byxben. Draw Things gav en bild på 768 × 768 bildpunkter. Bildtolkningen identifierade en vit cirkel på mörkblå bakgrund. |
| Redigerbar provfil | Exemplet Gyllene sol sparades, öppnades igen och hämtades som projektfil. Alla tio lager och plagginställningar var identiska efter omläsning. 3D-vyn visade 1 658 stenar. En PNG exporterades. |
| Porträtt | Den oberoende granskningen körde 108 syntetiska fall med totalt 11 552 stenar utan kollisioner eller överskriden stengräns. Vid prov på en detaljrik bild med SS6 gav 210 mm bredd 1 789 stenar och 275 mm gav 3 035 utan tak. Utfallet är bildberoende. |
| Inspiration och manuell design | En lokal bild med 168 punkter i sex ringar identifierades och kunde jämföras med en spiral. Verktygssökningen hittade bland annat sömverktyget med Crystal dold. En blommandala med sju kronblad gav 14 redigerbara lager i det provade spegelparet. |
| Plagg | Katalogen har 47 modeller inklusive accessoarer. Rotation, sidbyte, material, ljus, PNG, egna foton och reservläget utan WebGL har kontrollerats. En jämförelse i två skalor användes för att justera tvätten i denim. |
| Äldre projekt | Vid omtest av 360 rotationer efter korrigering av en lodrät rad var största uppmätta avvikelsen 0 mm i detta prov. Båda sidorna i en äldre fil öppnades som en egen kopia. |
| Återställning | Simulerade klockslag, misslyckad lagring, saknade och skadade kopior, två projekt med olika kopieringsstatus och öppning av en fristående kopia provades på testdata. |

## Oberoende granskning och rättningar

Tre agenter granskade andra delar av lösningen än sina egna. En separat omgranskning av projektbyte, import, arkiv och startappen följdes av ytterligare regressionstest.

- En osparad ändring spärrar byte av projekt om skrivningen misslyckas. Projektet går fortfarande att hämta. Skadade utkast hindrar inte att ett annat projekt öppnas.
- Två flikar kan inte tyst radera en ändrad inspirationsbild eller duplicera samma pin. En omdöpt eller raderad tavla lämnar inte kvar en gammal källa för ny import.
- En lyckad kopia av projekt B kunde tidigare få statusen att växla till Aktiv trots att projekt A saknades. Felet reproducerades i Chrome. Omtestet bekräftade att en fullständig kontroll nu krävs för att släcka varningen.
- Vid en omöjlig placering anger Crystal vilken yta som saknas och föreslår en annan plats. Båda begärda sidor kontrolleras före generering. Felprovet med bröstplacering på jeans bevarade användarens text och startade ingen modell.

## Avgränsningar

Webbläsartester använder både kontrollerade modellsvar och separata körningar med riktiga lokala modeller. AI-förslag varierar mellan körningar. Procenttalen i bildjämförelsen gäller ett urval av linjer och öppningar. Små drag kan försvinna vid begränsad bredd eller få stenar.

Dagskopiorna ligger på samma Mac. Tidpunkterna provades med simulerad klocka. Kopiorna kräver att appen körs eller startas igen. Projekt och Crystal-historik ligger kvar per adress och webbläsarprofil. Pinterest kräver egna bildfiler för lokal analys. Flera plagg delar grundsnitt och materialbilder. Egna foton använder beräknat djup. Passform, hålmått och material måste kontrolleras mot det verkliga plagget och en fysisk provskärning.

Den här kontrollen omfattar den lokala installationen. Offentlig driftsättning och fysisk provskärning ingår inte.
