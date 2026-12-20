# Cash Flow – rodinné účty (pilot, v2026.12.20.04)

Táto vetva **nezmení osobnú aplikáciu na main**. Nový režim je na `family.html`; prechod z nastavení je dobrovoľný. Rodinný režim používa samostatné dokumenty Firebase, nezapisuje do pôvodného localStorage a pri importe lokálne údaje nemaže. Nepripájajte skutočné finančné údaje, kým neprejdú bezpečnostné a integračné testy.

## Firebase (Spark)
1. V existujúcom projekte `cash-flow-f98f2` zapnite Authentication → Email/Password. Overenie e-mailu je povinné; povoliť treba aj doménu nasadenej aplikácie.
2. Vytvorte Cloud Firestore Standard v produkčnom režime, ideálne v regióne EÚ. Spark má jednu bezplatnú databázu.
3. **Pred nasadením** otestujte `firestore.family.rules` v emulátore. Ak projekt už má Firestore pravidlá, integrujte len nové match/funkcie do existujúcich pravidiel, nie prepis celého rulesetu. Skontrolujte, že neexistuje širší allow pre familyV1 alebo familyProfileV1.
4. V testovacom nasadení vyskúšajte 4 overené účty a všetky prípady v emulátorovom teste. Najmä neprihláseného používateľa, nepozvaného používateľa, práva čítať/potvrdzovať/upravovať, odobratie práv pri otvorenej aplikácii, opätovný vstup, súbeh dvoch zariadení, predchádzajúce mesiace a migráciu kópie údajov.
5. Až po úspešných testoch spojiť vetvu s main. Nikdy nezapínať verejné alebo testovacie Firestore pravidlá.

## Testy
`node family-model.test.mjs` (prešiel lokálne).
`node --check family.mjs` (prešiel lokálne).

Emulátor: v izolovanom testovacom priečinku s Node nainštalujte firebase, @firebase/rules-unit-testing a firebase-tools kompatibilných verzií. Firestore emulator nastavte na rules súbor a demo projekt; spustite `firebase emulators:exec --only firestore --project demo-cash-flow-family "node family-rules.test.mjs"`. Test nebol v aktuálnom prostredí spustený: Firebase CLI/emulátor nie sú dostupné. Pred nasadením je povinný.

## Práva a migrácia
- Zakladateľ je neodstrániteľný administrátor; môže pridať ďalších adminov. Admin môže čítať všetky položky, vytvárať ich, nastavovať práva a archivovať.
- Člen dostane iba položky, ktoré mu administrátor sprístupnil; práva potvrdzovať alebo upravovať automaticky zahŕňajú čítanie. Pozvánka je viazaná na konkrétny overený e-mail a je jednorazová.
- Potvrdenie splátky sa zapisuje spolu s dátumom, UID člena, serverovým časom a revíziou; transakcie odmietnu zastarané revízie. Pri zmene stavu zostáva v tejto pilotnej verzii posledný potvrdený stav, nie nemenný audit všetkých zmien.
- Import je ručný, po položkách s deterministickým ID; opakovanie rovnakých údajov nevytvorí duplicitu. Uchováva sa pôvodný záznam vrátane histórie; najprv je viditeľný iba pre adminov. Pred importom exportujte lokálnu zálohu.
- Členovia sa odhlasujú samostatne; finančné cloudové dáta sa neukladajú do pôvodného localStorage. Offline rodinný režim nie je podporovaný.
- Pilotný rodinný prehľad a editácia sú oddelené od kompletnej osobnej obrazovky. Ešte chýba plná integrácia všetkých pôvodných funkcií (podrobné polia, úplný finančný prehľad, udalosti, notifikácie, export rodinných údajov), iOS testovanie a overenie bezpečnostných pravidiel. Pôvodný režim zostáva nedotknutý.


## Pripravená verzia v2026.12.20.13 – súkromný a rodinný účet (testovacia vetva)
- Predvolená rodinná obrazovka zostáva zachovaná. Prechod na súkromný prehľad je v hlavičke; samostatný používateľ môže pristupovať k súkromnému účtu bez rodiny.
- `personalCashFlowV1/{uid}/items` a ich stavy sú dostupné len overenému vlastníkovi UID. Pravidlá sú oddelené od administrátorov rodiny. Nevytvárať všeobecné allow nad týmito kolekciami.
- Po pripojení/zmene členstva sa na prehľade ponúkne výber lokálnych a súkromných položiek. Každý člen vyberá svoje údaje, predvolene sú všetky súkromné. Pri zdieľaní sa predvolí čítanie a potvrdzovanie pre aktuálnych členov; administrátori vidia všetky rodinné položky. Lokálna záloha sa nemení. Sprístupnenie presunie súkromnú položku do rodinnej aktívnej evidencie a archivuje súkromný originál v jednej transakcii. História zostáva zachovaná. Existujúce rodinné položky sa automaticky neduplikujú ani nezlučujú.
- Oprávnenia sa rozširujú tak, aby overený člen rodiny mohol vytvoriť novú rodinnú položku s vlastným čítaním, potvrdením a editáciou. Existujúce položky a role nemeníme automaticky.
- Pred nasadením treba spustiť rozšírený `family-rules.test.mjs` proti Firestore emulátoru, overiť pravidlá produkčného projektu (najmä žiadne širšie allow pre nové cesty), následne otestovať reálne dva testovacie účty, súbeh a migráciu. Bez týchto testov sa vetva nesmie publikovať do main ani nasadiť jej pravidlá do produkcie.
