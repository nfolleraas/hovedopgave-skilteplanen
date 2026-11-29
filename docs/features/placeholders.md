# Pladsholdere og sammenfletning

Område-featuren (UC-034, UC-035, UC-036) skal bruges inde i en ansøgning. Da
den blev bygget, fandtes ansøgningsdelen, kontaktpersoner og de øvrige trin
ikke endnu. Derfor ligger Kort og Områder på deres egen side,
`/ansoegning/omraader`, med en række pladsholdere, så områderne kan testes.

Dette dokument er til dig, der bygger en af de rigtige features. Det beskriver,
hvad områderne faktisk er afhængige af, hvilke dele der kun er pladsholdere, og
hvordan du udskifter dem.

## Overblik

| Pladsholder | Hvor | Erstattes af | Svær? |
| --- | --- | --- | --- |
| Testansøgninger (API) | [`apps/api/src/modules/dev-applications/`](../../apps/api/src/modules/dev-applications/) | Ansøgnings-modulet | Let: slet modulet |
| Liste over testansøgninger (master) | [`dev-application-list.tsx`](../../apps/web/src/pages/areas-page/components/dev-application-list.tsx), [`dev-applications.api.ts`](../../apps/web/src/api/dev-applications.api.ts) | Ansøgerens liste over ansøgninger | Let: slet filerne |
| Demo-data | [`application.seeder.ts`](../../apps/api/prisma/seeders/application.seeder.ts) | Holdets rigtige seeders | Let |
| Kortet | [`map-placeholder.tsx`](../../apps/web/src/pages/areas-page/map-step/map-placeholder.tsx) | Interaktivt kort | Let: én komponent |

Det, der **ikke** er en pladsholder, og som skal blive:

- API: [`apps/api/src/modules/areas/`](../../apps/api/src/modules/areas/) og
  [`common/application-types.ts`](../../apps/api/src/common/application-types.ts).
- Web: siden [`areas-page/`](../../apps/web/src/pages/areas-page/) med
  trinene **Kort** og **Områder** (undtagen `dev-application-list.tsx` og
  `map-placeholder.tsx`),
  [`areas.api.ts`](../../apps/web/src/api/areas.api.ts),
  [`road-search.api.ts`](../../apps/web/src/api/road-search.api.ts) og
  [`types/area.types.ts`](../../apps/web/src/types/area.types.ts).

## Hvad områderne er afhængige af

Områderne kender kun tre ting om en ansøgning. Så længe de findes, kan alt
andet udskiftes.

1. **En række i `Application`-tabellen** med:
   - `caseNumber`: sagsnummeret. Det er ansøgningens id, og `Area.applicationId`
     peger på det.
   - `type`: `ExcavationPermit` eller `RoadUsePermit`. Typen bestemmer, om
     området har retning og dybde.
   - `status`: områder kan kun ændres ved `Draft` og `ChangeRequired`.
2. **Sagsnummeret i URL'en**: siden åbnes på
   `/ansoegning/omraader?sag=<sagsnummer>` (og `&trin=map` eller
   `&trin=areas` for at huske trinnet).
3. **`GET /api/areas?applicationId=<sagsnummer>`**, som returnerer
   `{ application: { caseNumber, type, status }, areas: [...] }`. Siden henter
   ansøgningen herfra, fordi der endnu ikke findes et ansøgnings-endpoint.

I webappen hedder objektet `AreaApplication`
([`types/area.types.ts`](../../apps/web/src/types/area.types.ts)), og det
sendes som prop til begge trin.

## Testansøgninger og listen (master-detail)

`/ansoegning/omraader` uden `?sag=` viser en liste over alle ansøgninger med
en knap til at oprette en testansøgning (master). Et klik på et sagsnummer
åbner Kort og Områder (detail). Listen findes kun, så holdet kan teste uden at skrive
URL'en selv.

API-delen er `DevApplicationsModule` med `GET` og `POST /api/dev/applications`.
Den opretter en `Applicant`, en `Application` med status `Draft` og den
`ExcavationPermit` eller `RoadUsePermit`, skemaet kræver, med
pladsholderværdier (sagsnummer `DEV-GRAVE-<n>` eller `DEV-ROV-<n>`). Modulet
indlæses ikke i produktion.

### Sådan fjerner du dem, når ansøgningsdelen er klar

API:

1. Fjern `DevApplicationsModule` fra `imports` i
   [`app.module.ts`](../../apps/api/src/app.module.ts).
2. Slet mappen `apps/api/src/modules/dev-applications/`.

Web:

1. I [`areas-page/index.tsx`](../../apps/web/src/pages/areas-page/index.tsx):
   - erstat `<DevApplicationList />` med jeres egen liste, eller send
     brugeren videre til den;
   - fjern linket med `devApplications.backToList`, eller peg det på jeres
     egen liste. Det samme gælder `onNext` på Områder, som i dag går tilbage
     til listen.
2. Slet `components/dev-application-list.tsx` og `api/dev-applications.api.ts`.
3. Fjern gruppen `devApplications` i `apps/web/locales/da/translation.json` og
   `en/translation.json`, og mønsteret `devApplications\.statuses` i
   [`i18next-parser.config.mjs`](../../apps/web/locales/i18next-parser.config.mjs).
4. Kør `bun run locale:check` i `apps/web`.

Brug `applicationUrl()` fra `dev-application-list.tsx` som forbillede, hvis
jeres liste skal linke til siden: `/ansoegning/omraader?sag=<sagsnummer>`.

## Ansøgningsdelen: hent ansøgningen fra jeres eget modul

I dag læser [`AreasRepository.getApplication()`](../../apps/api/src/modules/areas/areas.repository.ts)
selv `caseNumber`, `type` og `status` fra `Application`. Det virker også, når
ansøgnings-modulet findes, så det skal ikke ændres for at flette.

Vil I samle adgangen til `Application` ét sted, er det ét skifte:

1. Lad ansøgnings-modulet eksportere sin service, fx
   `exports: [ApplicationsService]`.
2. Importér modulet i [`areas.module.ts`](../../apps/api/src/modules/areas/areas.module.ts).
3. Lad `AreasService.getApplication()` kalde jeres service og returnere
   `{ caseNumber, type, status }`. Fjern derefter `getApplication()` fra
   `AreasRepository`.
4. Bevar fejlkoden `APPLICATION_NOT_FOUND` (404), som webappen viser som
   "sagen findes ikke".

Husk reglen fra [API-guiden](../api/modules-and-seeders.md): kun repositories
må bruge `PrismaService`.

I webappen kan siden blive ved med at hente ansøgningen fra
`GET /api/areas`. Får I et `GET /api/applications/:caseNumber`, kan
[`areas-page/index.tsx`](../../apps/web/src/pages/areas-page/index.tsx) hente ansøgningen derfra i stedet. Så skal I blot stadig give
trinene et objekt med `caseNumber`, `type` og `status`.

Ansøgningstyperne findes to steder, som skal holdes ens:
`supportedApplicationTypes` i
[`apps/api/src/common/application-types.ts`](../../apps/api/src/common/application-types.ts)
og [`apps/web/src/types/application.types.ts`](../../apps/web/src/types/application.types.ts).

## Demo-data

[`application.seeder.ts`](../../apps/api/prisma/seeders/application.seeder.ts)
opretter én kladde, `DEMO-2026-0001` (råden over vejareal), med ansøger og
tilladelse. Den registreres i [`seed.ts`](../../apps/api/prisma/seed.ts).

Områder har ingen seeder. De oprettes gennem siden. Erstat gerne
demo-seederen med jeres egen, så længe der findes mindst én ansøgning med
status `Draft` til test. Se [API-guiden](../api/modules-and-seeders.md#seeders)
for, hvordan seeders skrives.

## Steder, hvor I sandsynligvis får merge-konflikter

| Fil | Hvorfor |
| --- | --- |
| `apps/api/src/app.module.ts` | Alle moduler registreres her |
| `apps/api/prisma/seed.ts` | Alle seeders registreres her |
| `apps/web/locales/*/translation.json` | Alle tekster ligger i én fil pr. sprog |

Ret konflikter i oversættelsesfilerne ved at beholde begge sider og køre
`bun run locale:check` bagefter.
