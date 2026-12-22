# Godkend eller afvis ansøgning (Application review)

En sagsbehandler gennemgår en indsendt ansøgning og godkender eller afviser
den. Featuren dækker UC-008, både hovedforløbet (godkend) og A1 (afvis).

## Status

En indsendt ansøgning har status `InProgress` (Til behandling). Kun den status
kan godkendes eller afvises:

| Fra          | Handling | Til        |
| ------------ | -------- | ---------- |
| `InProgress` | Godkend  | `Approved` |
| `InProgress` | Afvis    | `Rejected` |

Kladder (`Draft`) er skjult for sagsbehandleren og svarer 404 (UC-008 F1).
Der er ikke noget endpoint, der sletter en indsendt ansøgning.

## API

Koden ligger i
[`apps/api/src/modules/applications/`](../../apps/api/src/modules/applications/).

| Endpoint                                     | Formål                                                           | Use case         |
| -------------------------------------------- | ---------------------------------------------------------------- | ---------------- |
| `GET /api/applications`                      | Ansøgninger med status `InProgress`, `Approved` eller `Rejected` | UC-008 trin 1    |
| `GET /api/applications/:caseNumber`          | Ansøgningens oplysninger og dokumenter                           | UC-008 trin 2–4  |
| `POST /api/applications/:caseNumber/approve` | Godkend ansøgningen                                              | UC-008 trin 6–10 |
| `POST /api/applications/:caseNumber/reject`  | Afvis ansøgningen                                                | UC-008 A1        |

Reglerne ligger i
[`rules/application-decision-rules.ts`](../../apps/api/src/modules/applications/rules/application-decision-rules.ts).

- Alle ruter kræver en sagsbehandler (`@RequireRoles({ actors: ['CASE_WORKER'] })`).
  Uden session svarer API'et 401.
- Forespørgslerne begrænses med `AuthorizationService.applicationScope()`, så
  en sagsbehandler kun ser og behandler ansøgninger i sin egen kommune. En
  ansøgning uden for kommunen giver 404 ligesom en ukendt ansøgning.
- En ansøgning, der ikke findes eller er en kladde, giver 404
  (`APPLICATION_NOT_FOUND`, F1).
- En ansøgning, der ikke længere har status `InProgress`, giver 409
  (`APPLICATION_NOT_DECIDABLE`).
- Statusændringen og logningen sker i samme transaktion. Status ændres kun,
  hvis den stadig er `InProgress`, så to sagsbehandlere ikke begge kan
  behandle den samme ansøgning. Fejler skrivningen, er status uændret (F2,
  F3).
- Beslutningen logges i konsollen med `action` (`application.approved`
  eller `application.rejected`), medarbejdernummer, sagsnummer, type,
  beslutning og tidspunkt. Den gemmes også i tabellen `AuditLog` med
  sagsbehandleren (`actorEmployeeNumber`), ansøgeren (`targetApplicantId`)
  og `details` med sagsnummer, type og beslutning.
- En beslutning, der ikke blev registreret, logges i konsollen som
  `application.approved.failed` eller `application.rejected.failed`.

Alle fejl har formen `{ code, message }`.

## Web

| Del                       | Fil                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| API-kald                  | [`api/applications.api.ts`](../../apps/web/src/api/applications.api.ts)                                                                    |
| Typer                     | [`types/application-review.types.ts`](../../apps/web/src/types/application-review.types.ts)                                                |
| Oversigt                  | [`review-applications-page/index.tsx`](../../apps/web/src/pages/review-applications-page/index.tsx)                                        |
| Gennemgang af ansøgningen | [`review-applications-page/application-review-page.tsx`](../../apps/web/src/pages/review-applications-page/application-review-page.tsx)    |
| Godkend og afvis          | [`components/application-decision-panel.tsx`](../../apps/web/src/pages/review-applications-page/components/application-decision-panel.tsx) |

1. Fanen **Se ansøgninger** åbner `/sagsbehandler/ansoegninger`, en tabel med
   titel, startdato, status og type. Den viser ansøgninger, der er til
   behandling, godkendt eller afvist. Kladder og ansøgninger, der kræver
   rettelse, vises ikke.
   Åbner man en godkendt eller afvist ansøgning, vises dens status, og
   knapperne til at godkende og afvise er skjult.
2. Til venstre (øverst på en smal skærm) kan sagsbehandleren filtrere på
   ansøgningstype og status og sortere efter startdato, nyeste eller ældste
   først. Listen opdateres med det samme, og en statuslinje siger, hvor mange
   ansøgninger der vises. Filtreringen sker i browseren
   ([`application-filters.ts`](../../apps/web/src/pages/review-applications-page/application-filters.ts)).
3. Titlen åbner `/sagsbehandler/ansoegninger/<sagsnummer>`. Siden viser
   ansøgningen som i ansøgerens opsummering: detaljer, materialer, aktører
   og kontaktpersoner, steddetaljer, afmærkning, dokumenter og ansøger.
   Dokumenterne åbnes i en ny fane og kan ikke slettes herfra.
4. **Godkend ansøgning** og **Afvis ansøgning** åbner en bekræftelse, fordi
   beslutningen ikke kan fortrydes. Efter beslutningen vises en bekræftelse,
   som får fokus, og knapperne forsvinder.
5. Fejler beslutningen, vises fejlen i dialogen, og ansøgningen er uændret.
   Svarer API'et ikke (timeout, mistet forbindelse) eller med et ugyldigt
   svar, er udfaldet ukendt: dialogen beder sagsbehandleren genindlæse siden
   for at se den aktuelle status.
6. Alle svar fra API'et valideres i `applications.api.ts`, før siden bruger
   dem.

## Test

| Slags                                | Hvor                                                                      | Kør                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| API unittest (regler, service m.m.)  | `apps/api/src/modules/applications/**/*.spec.ts`                          | `bun run --cwd apps/api test`                                                       |
| API-test (endpoints mod PostgreSQL)  | `apps/api/src/modules/applications/applications.api-spec.ts`              | `bun run --cwd apps/api test:api applications`                                      |
| Web unittest (filtre og sortering)   | `apps/web/src/pages/review-applications-page/application-filters.test.ts` | `bun run --cwd apps/web test:unit`                                                  |
| E2e (Playwright, API-svar er mocket) | `apps/web/tests/application-review/e2e/review-application.spec.ts`        | `bun run --cwd apps/web test:e2e -- --project=chromium-da tests/application-review` |

API-testen opretter sin egen ansøger og sine egne ansøgninger
og sletter dem igen. Databasen skal have alle migrationer (`db:deploy`).

## Ikke bygget endnu

- Mail til ansøgeren (UC-008 trin 9, A1 trin 4) er en pladsholder: API'et
  skriver `application.notificationPlaceholder` i konsollen. Det er markeret
  med TODO i `applications.service.ts`.
- En ansøgning har ingen indsendelsesdato, så oversigten viser tilladelsens
  startdato.
- Filteret »alle eller dine ansøgninger« fra wireframen er ikke bygget. Det er
  markeret med TODO i `application-filters.ts`. »Søg om rettelse« er ikke en
  del af UC-008.
