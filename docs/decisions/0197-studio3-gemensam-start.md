# 0197 · Gemensam start, lokala kopior och äldre projekt

## Beslut

Mac-appen öppnar /workspace på localhost port 3031. Bygget med `NEXT_PUBLIC_STUDIO_PRIVATE=1` länkar till Studio 3 och öppnar den tidigare redigeraren endast för äldre arbeten. HTV, plagg, kombinationer och papper använder sina befintliga verktyg. En lokal process delar modellkö mellan 3031 och den tidigare adressen 3033. Dock kontrollerar stöd för kopior och bygg-id före öppning. Om port 3033 är upptagen fungerar 3031 fortfarande. En annan server på 3031 måste stängas separat.

Webbläsaren håller isär lagring per profil, värd och port. Välj aktivt vilka projekt, inställningar, inspirationsbilder, Pinterest-länkar och teknikfavoriter som ska flyttas med en profilfil. Crystal-historiken stannar vid ursprungsutkastet. Inga modellvikter, privata typsnitt, personliga bilder eller kopior ingår i Git. Den lokala installationen innehåller biblioteket i public och letar efter ytterligare alfabet på användarens dator vid körning.

## Skydd mot förlorade ändringar

En ändring sparas först i IndexedDB. Vid projektbyte måste det aktuella arbetet kunna sparas. Vid fel ligger det kvar för hämtning. Skadade utkast får inte hindra att friska projekt öppnas. Ett ändrat utkast i en annan flik får en separat kopia vid versionskonflikt.

När webbläsaren bekräftat en skrivning köas en lokal filkopia efter 450 ms. Alla utkast kontrolleras vid start, när fliken visas igen och var femtonde minut i en synlig flik. Efter ett misslyckande måste en ny kontroll av hela listan bekräfta alla versioner innan statusen kan bli Aktiv igen. Återställning öppnar en ny kopia. En saknad eller ändrad fil får skrivas om från en känd version.

Den lokala arkivtjänsten kontrollerar port, värd, ursprung, innehållstyp, storlek och den lokala rubriken. Den tar bara emot identifierare i UUID-format och fasta åtgärder. Filer ligger under `~/Library/Application Support/Rhinestone Studio/Projektkopior/<profil>/<utkast>/`. En temporär fil kontrolläses och byter sedan namn till `latest.studio3.json`. Dagskopian får en egen fil och installeras en gång för varje datum. Arkivet sparar upp till 14 dagar med kopior per utkast utöver den senaste filen.

Tjänsten kontrollerar datum vid start och var femtonde minut. Dygnet börjar 02 lokal tid. När datorn sover eller appen är avstängd sker nästa kontroll efter väckning eller start. En dag utan körning återskapas inte i efterhand. Kopiorna innehåller Studio 3-projekt inklusive eventuella inbäddade bilder. De lagras på samma disk utan separat kryptering i appen. Spara även på en annan enhet för skydd vid diskfel.

## Import och manuell redigering

Vid import beräknar den äldre motorn båda sidorna i en tillfällig ram på samma ursprung. Studio 3 granskar placeringar och genererar fristående lager med fasta stenar. Ursprungliga lagergrupper, sida och lås bevaras där formatet stöder dem. En tom yta eller ett eget foto kräver ny placering och får en tydligt angiven ersättningsyta. Tidigare produktionsgodkännanden är inte giltiga för kopian.

Sökbara arbetsuppgifter leder till manuella paneler även när Crystal är dold. Vid maskning väljs hela stenar på det undre lagret utifrån sina centrum eller mellanrummet till övre lagrets stenar. Kontroller av avstånd, skydd och produktionsmått gäller även resultatet. Crystal validerar begärda ytor på båda sidor före lokal generering och visar en korrigering när den valda ytan saknas.

Se [slutkontrollen](../STUDIO3_RELEASE_AUDIT.md) för verifieringen.
