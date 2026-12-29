# 0216 · Font Studio, andra etappen

Studio 3 behåller ordgränsen 64. Ett eget alfabet kan nu ha 128 tecken totalt och högst 12 000 stenar. All analys sker i webbläsaren. Font Studio lagrar en lokal kopia per namn. JSON är det flyttbara originalet. Källbilden sparas inte i alfabetet.

Användaren kan räta upp ett foto med fyra hörn. Bildanalysen mäter ljusa och mörka komponenter separat, så att en vit bakgrund med svarta kort kan innehålla vita stenar. Gruppindelning och teckenförslag är heuristiska. Välj A–Z endast om bilden verkligen har den ordningen. Tröskelvärdet kan ändra antalet hittade stenar. Den uppskattade bildbredden förutsätter att prickarnas mediandiameter avser det aktiva hålet. Ange känd bildbredd innan produktion.

Editorn behåller originalets koordinater relativt baslinjen och vänster sten. En ändring kan ångras i den aktuella redigeringssessionen. Nya tecken godkänns uttryckligen. Förslag använder befintliga grundtecken för svenska tillägg och annars en befintlig Studio 3-familj. Genererade tecken kan avvika från originalet.

ZIP innehåller JSON, SVG, DXF, CSV, PNG och de fonter som klarar återläsning. Installerade fonter använder typografiska enheter. Filer för produktion använder samma håldiameter i hela alfabetet. Översiktsarket kan vara större än skärmattan. Välj enskilda filer eller ord i Studio 3 för produktion.

Verifiera kontrasterna, avbryt, nya och gamla JSON-filer, svenska underhäng och utbytta tecken. Kontrollera installation, mått i Design Space och fysisk skärning separat.
