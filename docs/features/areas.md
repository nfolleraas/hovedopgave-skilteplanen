# Områder (Areas)

Et område er en vejstrækning, som en ansøgning dækker. Featuren dækker
UC-034 (opret område), UC-035 (slet område) og UC-036 (opdater område). Den
bruges i ansøgningswizarden for gravetilladelse (UC-004) og råden over vej
(UC-007).

## Ansøgningstyper

Systemet understøtter kun to ansøgningstyper. Typen bestemmer, hvilke felter et
område har:

| Type                                 | Husnr./beskrivelse, vejelement, vejside, længde, bredde | Retning | Dybde |
| ------------------------------------ | ------------------------------------------------------- | ------- | ----- |
| `ExcavationPermit` (gravetilladelse) | ✅                                                      | ✅      | ✅    |
| `RoadUsePermit` (råden over vej)     | ✅                                                      | ❌      | ❌    |

Prisma-enum'en `ApplicationType` indeholder stadig `RoadUsePermitEvent`, fordi
domænemodellen er fælles for hele holdet og ikke ændres her. Koden bruger kun
listen `supportedApplicationTypes`, som findes i både
[API'et](../../apps/api/src/common/application-types.ts) og
[webappen](../../apps/web/src/types/application.types.ts).

## Data

Et område gemmes i PostgreSQL i tre tabeller
([`apps/api/prisma/domain/`](../../apps/api/prisma/domain/)):

- `Area`: vejnavn, vejstatus, postnummer, husnr. fra/til, alternativ
  beskrivelse, `isManual` (vejen er indtastet manuelt, ikke fundet på
  kortet) og `applicationId` (ansøgningens sagsnummer).
- `AreaDetail` (Områdeinformation): vejelement, beskrivelse af vejelement,
  vejside og retning.
- `AreaSize` (OmrådeAreal): længde, bredde, dybde og areal i m².

`AreaDetail` og `AreaSize` er valgfri. Et område fra vejsøgningen har kun
vejen, indtil ansøgeren udfylder detaljerne. Arealet beregnes af serveren som
længde × bredde.

## API

Koden ligger i [`apps/api/src/modules/areas/`](../../apps/api/src/modules/areas/).

| Endpoint                        | Formål                                 | Use case              |
| ------------------------------- | -------------------------------------- | --------------------- |
| `GET /api/areas?applicationId=` | Ansøgningens type, status og områder   | –                     |
| `GET /api/areas/:id`            | Ét område                              | –                     |
| `POST /api/areas/bulk`          | Ét område pr. vej valgt i vejsøgningen | UC-034 trin 3         |
| `POST /api/areas`               | Ét manuelt oprettet område             | UC-034 A3             |
| `PATCH /api/areas/:id`          | Opdater område og detaljer             | UC-034 trin 5, UC-036 |
| `DELETE /api/areas/:id`         | Slet område med detaljer og areal      | UC-035                |

Reglerne ligger i
[`rules/area-rules.ts`](../../apps/api/src/modules/areas/rules/area-rules.ts):

- Områder kan kun ændres, når ansøgningen har status `Draft` eller
  `ChangeRequired` (UC-035 F2). Ellers returneres `APPLICATION_NOT_EDITABLE`.
- Enten skal begge husnumre eller en alternativ beskrivelse være udfyldt
  (UC-034 F1).
- Vejelement `Other` kræver en beskrivelse. Længde, bredde og dybde skal være
  større end 0.
- Felter, typen ikke bruger, afvises (`AREA_FIELDS_NOT_ALLOWED`).
- Det sidste område kan ikke slettes (`LAST_AREA`, UC-035 F1).
- Status og antal områder tjekkes i samme transaktion som skrivningen, med en
  lås på ansøgningens række. Derfor kan en indsendelse eller en anden
  sletning ikke snige sig ind mellem tjek og skrivning.
- Vejnavn og postnummer kan kun ændres på en manuel vej
  (`AREA_ROAD_NOT_EDITABLE`).
- Bogstavet i et husnummer gemmes med stort, fx `5a` → `5A`
  (BEK nr. 271 af 2018, § 16, stk. 2). Formatet og rækkefølgen af husnumrene
  kontrolleres ikke.

Maks. længder og formater (fx postnummer med 4 cifre) tjekkes i DTO'erne i
[`dto/create-area.dto.ts`](../../apps/api/src/modules/areas/dto/create-area.dto.ts):
vejnavn og beskriv vejelement 200 tegn, husnr. 20 tegn og alternativ
beskrivelse 500 tegn. Webappen bruger de samme grænser.

Ved indsendelse af en ansøgning om råden over vej bruger
[`road-permit.repository.ts`](../../apps/api/src/modules/road-permit/road-permit.repository.ts)
de områder, der allerede er gemt på kladden. Der oprettes ikke et område ud
fra `usageDetails`. Har kladden ingen områder, svarer API'et 422 med koden
`AREAS_REQUIRED`, og intet gemmes.

## Web

| Del                                                             | Fil                                                                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| API-kald                                                        | [`api/areas.api.ts`](../../apps/web/src/api/areas.api.ts)                                                               |
| Typer                                                           | [`types/area.types.ts`](../../apps/web/src/types/area.types.ts)                                                         |
| Redigeringstilstand (reducer)                                   | [`areas-page/area-edit-state.ts`](../../apps/web/src/pages/areas-page/area-edit-state.ts)                               |
| Validering, talformat og maks. længder (spejler API'ets regler) | [`areas-page/area-validation.ts`](../../apps/web/src/pages/areas-page/area-validation.ts)                               |
| Hentning af områderne og deres tilstand                         | [`areas-page/use-application-areas.ts`](../../apps/web/src/pages/areas-page/use-application-areas.ts)                   |
| Trinnet "Detaljer om anvendelse" (kort + områder)               | [`pages/UsageDetailsPage.tsx`](../../apps/web/src/pages/application-page/create-road-permit/pages/UsageDetailsPage.tsx) |
| Kort-sektion og pop-op                                          | [`areas-page/map-step/`](../../apps/web/src/pages/areas-page/map-step/)                                                 |
| Områder-sektion                                                 | [`areas-page/areas-step/`](../../apps/web/src/pages/areas-page/areas-step/)                                             |

Kort og områder ligger i trinnet **Detaljer om anvendelse** i ansøgningen om
råden over vejareal (`/ansoegning/opret-vejtilladelse?draft=<sagsnummer>`).
Kladdens sagsnummer er også områdernes `applicationId`.

1. Formularen henter ansøgningen og dens områder én gang. Tilstanden ligger i
   formularen, så den bevares, når man skifter trin.
2. **Kort** (øverst): ansøgeren søger en vej eller tegner en vejstrækning på
   kortet. Begge dele åbner en pop-op med vej, husnr., postnr., by,
   vejstatus, anvendelse, start- og slutdato og yderligere beskrivelse.
   "Gem område" opretter området (`isManual: false`) og fylder
   ansøgningens anvendelsesdetaljer (`usageDetails`) ud. Anvendelse og datoer
   er fælles for hele ansøgningen, så pop-op'en er udfyldt med de seneste
   værdier næste gang. "Indtast vej manuelt" tilføjer et tomt område nederst
   og flytter fokus ned til det (UC-034 A3).
   - Vejsøgningen bruger den fælles Adressevælger-klient
     ([`addresses.api.ts`](../../apps/web/src/api/addresses.api.ts)) via
     [`road-search.api.ts`](../../apps/web/src/api/road-search.api.ts).
     Tokenet ligger i `VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN`, det samme som
     kortet og adresseopslaget bruger. Vite lægger det i browserkoden, så det
     er synligt for brugerne af siden.
   - Søgeteksten er højst 100 tegn, og listen viser højst 20 veje.
   - Klik eller Enter på en vej åbner pop-op'en. "Ingen veje fundet" vises i
     listen, og en fejl i søgningen vises som en `Alert` under feltet.
   - En vej, der krydser flere postnumre, vises én gang pr. postnummer, fordi
     et område kun har ét postnummer.
   - Dataforsyningen oplyser ikke, om vejen er kommunal eller privat. Ansøgeren
     vælger vejstatus i pop-op'en.
   - Pop-op'en validerer med de samme regler som før
     (`validateUsageDetails` og krav om vejstatus).
   - Placeringsbeskrivelsen fra pop-op'en gemmes som områdets alternative
     beskrivelse (højst 500 tegn).
   - Kan ansøgningen ikke ændres (status er ikke `Draft` eller
     `ChangeRequired`), vises beskeden om det, og søgningen skjules. Ændres
     status i en anden fane, viser oprettelsen samme besked.
3. **Områder** (nederst): hvert område er et kort, og kun ét er åbent ad gangen.
   - Kortets overskrift er "Område N" (h4), derunder vejnavnet (h5) og en
     linje med vejstatus og om vejen er "Fundet på kortet" eller "Indtastet
     manuelt".
   - Et lukket kort viser et kortudsnit
     ([`AreaMapExcerpt.tsx`](../../apps/web/src/components/ui/map/AreaMapExcerpt.tsx)).
     [`findAreaStretch.ts`](../../apps/web/src/components/ui/map/findAreaStretch.ts)
     slår husnumrene op i Adressevælger og tegner vejen mellem dem langs
     Vejdirektoratets vejnet. Uden husnumre vises et punkt på vejen. Findes
     vejen ikke, står der, at kortudsnittet ikke kan vises. Fejler opslaget i
     Adressevælger eller vejnettet, står der, at kortudsnittet ikke kunne
     hentes. Udsnittet er skjult
     for skærmlæsere, fordi samme oplysninger står som tekst i kortet.
   - Vejstatus kan rettes på alle områder. Vejnavn og postnummer kan kun
     rettes på en manuel vej. `Area.isManual` gemmer det, så det også gælder
     efter en genindlæsning. Feltet sættes kun ved oprettelse og kan ikke
     ændres med `PATCH`.
   - Hjælpeteksten om husnumre står lige under husnr.-felterne i samme stil
     og på samme linje som tegntælleren under alternativ beskrivelse.
   - "Gem område" validerer først lokalt og gemmer derefter. Efter "Gem
     område" og "Annuller" lukkes kortet igen.
   - Formatfejl (fx `abc` i længde) vises, så snart man forlader feltet.
     Manglende felter vises først, når man prøver at gemme.
   - Tal skrives på dansk: komma er decimaltegn, og punktum er
     tusindtalsseparator (`0,6`, `1.000`, `1.000,5`). `1.5` afvises.
   - Postnummer-feltet tager kun cifre. Tekstfelterne har samme maks. længde
     som API'et, og alternativ beskrivelse og beskriv vejelement viser antal
     tegn.
   - Sletning kræver bekræftelse (UC-035 trin 4).
   - Skifter man område med ugemte ændringer, spørger en dialog om man vil
     gemme eller kassere.
4. **Validering af trinnet**: "Næste" er blokeret, så længe
   anvendelsesdetaljerne mangler, der ikke er mindst ét gemt område, et
   område mangler felter, eller et område har ugemte ændringer. Fejlene vises
   i master-detail'ens fejlboks og i trinlisten.

## Test

Testene er unittests af kernen og API-test af endpointsene. Komponenterne
testes manuelt efter testarket for UC-034, UC-035 og UC-036.

| Slags                                             | Hvor                                           | Kør                             |
| ------------------------------------------------- | ---------------------------------------------- | ------------------------------- |
| API unittest (regler, service og repository)      | `apps/api/src/modules/areas/**/*.spec.ts`      | `bun run --filter api test`     |
| API-test (endpoints mod PostgreSQL)               | `apps/api/src/modules/areas/areas.api-spec.ts` | `bun run --filter api test:api` |
| Web unittest (validering, reducer)                | `apps/web/tests/areas/*.test.ts`               | `bun run --filter web test`     |
| Web unittest (API-klient, vejsøgning, vej-mapper) | `apps/web/src/api/**/*.test.ts`                | `bun run --filter web test`     |

- Service-testene bruger en falsk `AreasRepository`, og repository-testene en
  falsk `PrismaService`, så de kræver ikke databasen.
- API-testen starter hele `AppModule` med den globale `ValidationPipe` fra
  `main.ts` og skriver til databasen i `DATABASE_URL`. Den opretter sine egne
  ansøgninger og sletter dem igen.
- Vejsøgningstestene erstatter `fetch`, så Dataforsyningen kaldes ikke.

## Sammenfletning

Hvad områderne er afhængige af, og hvordan de flettes sammen med holdets
øvrige features, står i [Pladsholdere og sammenfletning](placeholders.md).

## Ikke bygget endnu

- Vejstatus (kommunal eller privat) hentes ikke automatisk. Den skal på sigt
  komme fra en datakilde, så ansøgeren ikke selv skal vælge den.
- Man kan ikke vælge et eksisterende område direkte på kortet (UC-035 A2).
- Kortudsnittet gemmer ikke den tegnede strækning. Det findes igen ud fra
  husnumrene, så en strækning uden husnumre vises som et punkt.
- Sagsbehandleren får ikke besked, når et område ændres eller slettes under
  `ChangeRequired` (UC-035 A3, UC-017). Det er markeret med TODO i
  `areas.service.ts`.
- Sletning bliver ikke logget (UC-035 trin 8).
- Område-endpoints har ingen login-kontrol, så det tjekkes ikke, at
  ansøgeren ejer ansøgningen (UC-035 forudsætning).
