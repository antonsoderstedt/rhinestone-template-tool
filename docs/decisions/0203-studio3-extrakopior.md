# 0203 · Valbara externa dagskopior på Mac

## Beslut

Den befintliga lokala arkivtjänsten fortsätter skriva senaste projektversion och högst 14 dagskopior per projekt. Användaren kan välja en extra privat mapp genom att högerklicka på appen i Dock. Det går att välja en lokal mapp i iCloud Drive, en synkroniserad Google Drive-mapp i Finder eller en annan disk. Appen tillhandahåller ingen egen molnanslutning. Extrakopior är avstängda från början.

Appen skapar en egen undermapp med ett slumpmässigt suffix och ett separat mapp-id. Sökväg och id sparas i användarens Application Support under Rhinestone Studio i `Extra.json`. Ingen webbförfrågan kan välja lagringsplats. Mappen måste finnas kvar, vara en riktig katalog och ha rätt id. En förlorad eller bortkopplad mapp ska aldrig skapas automatiskt. Om den bytts ut, välj en ny mapp i Dock. Stäng av extrakopior via samma meny. Tidigare kopior lämnas kvar.

Kopieringen körs efter den lokala dagskontrollen vid start och var femtonde minut när appen är igång. **Kontrollera extrakopior** begär ett extra varv. Källorna är de befintliga daterade projektfilerna för samtliga Studio 3-profiler på Mac-kontot. Dygnet börjar klockan 02. Förändringar senare samma dygn följer med nästa dagskopia. Inställningar, fristående inspirationsbilder, projekt från andra verktyg och övriga plagg i garderoben överförs separat. Projektbilder följer med. Filnamnen innehåller projektnamn. Filerna är läsbara för dem som har tillgång till mappen.

En temporär fil kontrolläses och publiceras med en hård länk inom samma mapp. På filsystem som saknar stöd för länkar används exklusiv kopiering. Inget befintligt mål skrivs över. Om innehållet skiljer sig visas ett fel. Spara då den avvikande filen under annat namn och kontrollera igen. Arkivtjänsten läser tillbaka innehållet och jämför med källan. För redan bekräftade par kontrolleras filidentitet, storlek och tidsstämplar på nytt under samma körning. Kontroll av molntjänstens uppladdning sker i Finder. Fel i extrakopieringen påverkar inte lokalt sparande.

## Verifiering

`studio3ExtraCopies` och `studio3LocalArchive` provar bland annat normal kopiering, avstängning, saknad mapp, ersatt katalog, symlänk, oförenliga filer, versionsgräns, åtkomst från båda portarna och en separat kontroll av den lokala tjänsten. Proverna använder egna tillfälliga mappar. En verklig molnmapp kräver användarens aktiva val.
