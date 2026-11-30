# Pladsholdere og sammenfletning

Område-featuren (UC-034, UC-035, UC-036) ligger i trinnet **Detaljer om
anvendelse** i ansøgningen om råden over vejareal. Kladdens sagsnummer er
områdernes `applicationId`. Kortet er Dataforsyningen-kortet fra
`components/ui/map/`.

Dette dokument beskriver, hvad områderne er afhængige af, og hvilke dele i
API'et der stadig er pladsholdere.

## Overblik

| Pladsholder | Hvor | Erstattes af | Svær? |
| --- | --- | --- | --- |
| Testansøgninger (API) | [`apps/api/src/modules/dev-applications/`](../../apps/api/src/modules/dev-applications/) | Ansøgnings-modulet | Let: slet modulet |
| Demo-data | [`application.seeder.ts`](../../apps/api/prisma/seeders/application.seeder.ts) | Holdets rigtige seeders | Let |

Det, der **ikke** er en pladsholder, og som skal blive:

- API: [`apps/api/src/modules/areas/`](../../apps/api/src/modules/areas/) og
  [`common/application-types.ts`](../../apps/api/src/common/application-types.ts).
- Web: [`create-road-permit/areas/`](../../apps/web/src/pages/application-page/create-road-permit/areas/),
  [`UsageDetailsPage.tsx`](../../apps/web/src/pages/application-page/create-road-permit/pages/UsageDetailsPage.tsx),
  [`areas.api.ts`](../../apps/web/src/api/areas.api.ts),
  [`road-search.api.ts`](../../apps/web/src/api/road-search.api.ts) og
  [`types/area.types.ts`](../../apps/web/src/types/area.types.ts).

## Hvad områderne er afhængige af

Områderne kender kun to ting om en ansøgning. Så længe de findes, kan alt
andet udskiftes.

1. **En række i `Application`-tabellen** med:
   - `caseNumber`: sagsnummeret. Det er ansøgningens id, og `Area.applicationId`
     peger på det.
   - `type`: `ExcavationPermit` eller `RoadUsePermit`. Typen bestemmer, om
     området har retning og dybde.
   - `status`: områder kan kun ændres ved `Draft` og `ChangeRequired`.
2. **`GET /api/areas?applicationId=<sagsnummer>`**, som returnerer
   `{ application: { caseNumber, type, status }, areas: [...] }`. Formularen
   henter ansøgningen herfra, fordi der endnu ikke findes et
   ansøgnings-endpoint.

I webappen hedder objektet `AreaApplication`
([`types/area.types.ts`](../../apps/web/src/types/area.types.ts)), og det
sendes som prop til kort- og områdesektionen.

## Testansøgninger (API)

`DevApplicationsModule` med `GET` og `POST /api/dev/applications` opretter en
`Applicant`, en `Application` med status `Draft` og den `ExcavationPermit`
eller `RoadUsePermit`, skemaet kræver, med pladsholderværdier (sagsnummer
`DEV-GRAVE-<n>` eller `DEV-ROV-<n>`). Modulet indlæses ikke i produktion, og
webappen bruger det ikke længere.

Sådan fjerner du det:

1. Fjern `DevApplicationsModule` fra `imports` i
   [`app.module.ts`](../../apps/api/src/app.module.ts).
2. Slet mappen `apps/api/src/modules/dev-applications/`.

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
   en fejl ved hentning af områderne.

Husk reglen fra [API-guiden](../api/modules-and-seeders.md): kun repositories
må bruge `PrismaService`.

I webappen kan formularen blive ved med at hente ansøgningen fra
`GET /api/areas`. Får I et `GET /api/applications/:caseNumber`, kan
[`use-application-areas.ts`](../../apps/web/src/pages/application-page/create-road-permit/areas/use-application-areas.ts)
hente ansøgningen derfra i stedet. Så skal I blot stadig give sektionerne et
objekt med `caseNumber`, `type` og `status`.

Ansøgningstyperne findes to steder, som skal holdes ens:
`supportedApplicationTypes` i
[`apps/api/src/common/application-types.ts`](../../apps/api/src/common/application-types.ts)
og [`apps/web/src/types/application.types.ts`](../../apps/web/src/types/application.types.ts).

## Demo-data

[`application.seeder.ts`](../../apps/api/prisma/seeders/application.seeder.ts)
opretter én kladde, `DEMO-2026-0001` (råden over vejareal), med ansøger og
tilladelse. Den registreres i [`seed.ts`](../../apps/api/prisma/seed.ts).

Områder har ingen seeder. De oprettes i trinnet Detaljer om anvendelse. Erstat gerne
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
