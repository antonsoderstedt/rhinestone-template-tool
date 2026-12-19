# 0117. Skrivkvitton, synkkonflikter och säkra kopior

## Beslut

En lyckad skrivning innebär att nästa läsning från samma lagringsplats gav avsett innehåll. Arbetsytan skiljer på tom, läsbar, skadad och otillgänglig lagring. Skadade data får aldrig ersättas med ett tomt bibliotek. HTV och bibliotekens aktiva urval ändras efter kvittot. HTV kan ladda ner en egen projektfil även när kvoten är full.

Papercraft sparar modellen vid ändrad ögonblicksbild och ritningen efter ett avslutat redigeringssteg. Tidigare kastades den sista tidsstyrda skrivningen vid avmontering. Vid fel prövas även sessionslagring. Användaren ser fortfarande en varning och kan ladda ner en kopia. Sessionskopian gäller bara samma flik. Om båda lagringsytorna nekas måste filen laddas ner före sidbyte.

Synk kräver en separat raderingsmarkering efter en lyckad lokal radering. En saknad post räcker aldrig. Vid varje åtgärd jämförs den lokala posten igen efter nätverksanrop. Vid samtidig ändring behålls en kopia före ersättning. Konfliktkopior kan hämtas från säkerhetskopieringen. Om kopian inte ryms avbryts ersättningen. En upptagen flik, konflikt, trasig lagring och tillfälligt nätfel får egna utfall.

Nya klienter skickar förväntad serverrevision i x-sync-expected. D1 kontrollerar revisionen även i den transaktion som ersätter innehållet. Äldre klienter kan fortsätta använda samma tabeller. De får det äldre skyddet med tidsstämplar och bör uppdateras samtidigt. Två skilda ändringar med identisk tidsstämpel kan inte säkert urskiljas av det gamla manifestet. Ett framtida protokoll kan använda servergenererade sekvensnummer. Delning av stora värden lämnar UTF-16-par intakta innan varje del kodas som UTF-8.

Återställning läser och verifierar varje Rhinestone-post för sig och skriver HTV, Papercraft och profiler i en gemensam arbetsyta efter en ny läsning. Redovisningen räknar endast bekräftade ändringar och anger fel per post. Omstart behåller den nyaste kopian. Importerade kalibreringar behöver ny provskärning. Separata tillgångar, installerade typsnitt, inställningar och utkast ingår inte i användarens projektkopia. Worker-kopian av D1 är en annan funktion.

## Privata typsnitt

Ange sökvägar i RHINESTONE_FONT_LIBRARY_DIR, avgränsade med kolon på Mac. En rot kan innehålla OTF-paketen, en annan kan innehålla LETTER UTVALDA:s SVG- och ZIP-kataloger och en tredje kan innehålla mappen F13-OLD-ENGLISH-ALPHABET. Kommandot `node --import tsx scripts/check-letter-library.ts` skapar ett ord för varje registrerad storlek och redovisar saknade tecken. En uttrycklig utdatakatalog utanför projektet kan användas för en privat statisk kopia. Använd samma privata font-library för undermapparna alphabets som JSON och rhinestone från build-rhinestone-font-assets.ts. Offentliga Pages-byggen utesluter privata fontmappar i distributionssteget. Redan versionshanterade filer och historiken ändras inte.

## Kontroll

Prova tests/syncIntegrity.test.ts, tests/workerBackup.test.ts, tests/workerRealD1.test.ts, tests/workspaceBackup.test.ts, tests/papercraftSave.test.ts, tests/letterAvailability.test.ts samt e2e/storage-integrity.spec.ts. För sidbredd och språk kör `node scripts/check-studio-widths.mjs http://127.0.0.1:8965` mot en separat lokal testserver med Chrome. Provet blockerar API-anrop och kan därför inte visa innehållet efter lyckad inloggning.
