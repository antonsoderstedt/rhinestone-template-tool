# 0196 · Plaggens form, material och ljus i Studio 3

## Beslut

Vi behåller de registrerade bilderna, de befintliga skannade modellerna för T-shirt och hoodie samt jeansmodellen. De andra grundsnitten får beräknade volymer från sina plana mönster i millimeter. Vi delar varje triangel i fyra och använder samma mittpunkt längs gemensamma kanter. En midja övergår i två byxben, ett ärmveck utgår från axeln och väskans handtag skiljs åt i djupled. Kepsens skärm möter kronan vid framkanten. Egna kalibrerade foton fortsätter att visas som fotorelief.

Vi använder befintliga grundsnitt med nya proportioner för kort linne, lång sweatshirt, kort ziphoodie, smal piké, tre barnmodeller och ett pennfodral. De är uppskattningar med lokala materialbilder. Användaren kan mäta sitt plagg och korrigera måtten före produktion.

Material och ljussättning finns i förhandsvisningens lokala tillstånd. Sex tygprofiler styr ytans glans, fiberstruktur och styvhet vid rörelse. Fyra ljusmiljöer ändrar belysning och bakgrund. Klassiska materialbilder och sömmar är kvar under den valda ytbehandlingen. Ljus och tyg följer med i 3D-bildens PNG. Dessa inställningar sparas inte i projektfilen.

## Avvägning

För denim varierar färgupptaget i flera skalor längs tyget. På avstånd tonas enskilda trådar ned medan större variationer i tvätten finns kvar. Beräkningen följer plagget vid rörelse och rotation. Den stängs av vid materialbyte och används aldrig på användarens eget foto, stenarna eller folien.

En beräknad form visar hur motiv, veck och lyster samspelar på ett hängande plagg. Den förutsäger inte passform på en viss person. Varianter delar mönster och materialbilder. Vi behöver inga nya externa modeller eller tjänster. Visningskoden placerar stenar och folie efter att den har format plagget. Den använder kopior och ändrar enbart djupet på de beräknade panelerna. Mall, stendiameter, skärfil och historik förblir oberoende av kameran och den optiska simuleringen.

## Kontroll

- `studio3Tailoring.test.ts` kontrollerar tredimensionella ytor, plana koordinater, båda sidor, kepsens söm och att tygbyten lämnar övriga material orörda.
- `studio3GroundProjection.test.ts` kontrollerar projicering, sidbyte, egna foton och frigörande av resurser.
- `studio3Turntable.test.ts`, `studio3Ground.test.ts` och `wardrobe.test.ts` täcker offlinebilder, placeringar, storlekar och Studio 2-formatet.
- Jämför framsida, baksida och profil i Chrome. Kontrollera material och ljus i samma kameravinkel. Verkligt tyg och provskärning behöver kontrolleras fysiskt.
