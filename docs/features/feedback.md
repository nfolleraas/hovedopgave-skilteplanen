# Feedback på ansøgninger (Feedback)

En sagsbehandler læser en indsendt ansøgning og giver feedback på enkelte dele
af den (UC-011). Al feedback sendes samlet, og ansøgningen går tilbage til
ansøgeren. Ansøgerens svar (UC-047) er ikke en del af featuren.

## Vigtigt: databaseskemaet er ændret

**Alle skal køre den nye migration, når branchen er flettet ind:**

```bash
bun run --cwd apps/api db:deploy
```

Kun modellen `Feedback`
([`feedback.prisma`](../../apps/api/prisma/domain/feedback.prisma)) er ændret.
Alle andre modeller er som før. Migrationen hedder
`20261219000000_allow_multiple_feedback_per_application`.

| Ændring                                   | Hvorfor                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `applicationId` er ikke længere `@unique` | En ansøgning kunne kun have én feedback. UC-011 kræver feedback på flere dele          |
| Nyt felt `createdAt` (standard: nu)       | UC-011 kræver en dato på feedbacken                                                    |
| Nyt felt `itemId` (valgfrit)              | Peger på det område, materiale eller den aktør, feedbacken gælder. Null = hele trinnet |
| Nyt indeks på `applicationId`             | Erstatter det unikke indeks ved opslag                                                 |

Domænemodellen og databasediagrammet i rapporten skal rettes tilsvarende.

### Konflikt med `feature-notify-caseworker`

Den branch fjerner også `@unique` på `Feedback.applicationId`, så
`feedback.prisma` giver sandsynligvis en konflikt. Behold felterne fra begge
branches.

Begge migrationer sletter desuden indekset `Feedback_applicationId_key`. Den
her bruger `DROP INDEX IF EXISTS`, men `20261216000000_case_notifications` gør
ikke. Den fejler derfor i en database, hvor migrationen her allerede er kørt.
Ret den til `DROP INDEX IF EXISTS`, inden branchene flettes.

## Afvigelser fra UC-011

Use casen skal rettes, så den passer med det aftalte:

- Status bliver `ChangeRequired` (Ændringer påkrævet) og ikke kladde.
- Statusændring, log og besked sker én gang, når al feedback sendes, og ikke for
  hver kommentar.

## API

Koden ligger i
[`apps/api/src/modules/feedback/`](../../apps/api/src/modules/feedback/).

| Endpoint                           | Formål                                     |
| ---------------------------------- | ------------------------------------------ |
| `GET /api/feedback?applicationId=` | Én indsendt ansøgning og feedbacken på den |
| `POST /api/feedback`               | Send en eller flere kommentarer på én gang |

Reglerne ligger i
[`rules/feedback-rules.ts`](../../apps/api/src/modules/feedback/rules/feedback-rules.ts)
og DTO'erne:

- Feedback kan kun sendes, når ansøgningen har status `InProgress`. Ellers
  returneres `APPLICATION_NOT_IN_PROGRESS` (409).
- En besked skal udfyldes og må højst være 3000 tegn (UC-011 F1 og F2).
- Kategorien er `title`, `areas`, `materials`, `actors`, `roadMarking` eller
  `documents`. `itemId` kan kun bruges på områder, materialer og aktører og skal
  findes på ansøgningen (`FEEDBACK_ITEM_NOT_FOUND`).
- Kladder og ansøgninger fra andre kommuner vises ikke for sagsbehandleren
  (`APPLICATION_NOT_FOUND`).

Afsendelsen sker i én transaktion med en lås på ansøgningens række. Den gemmer
kommentarerne, ændrer status, skriver `application.feedbackSent` i `AuditLog` og
opretter ansøgerens `Notification`. Fejler én del, gemmes intet. `Notification`
har kun plads til én besked pr. ansøger, så en ny besked erstatter den gamle.

`Feedback` uden `caseWorkerId` er skrevet af ansøgeren, ligesom på
`feature-notify-caseworker`. API'et viser den som et svar på den seneste
kommentar med samme kategori og `itemId`.

Endpoints kræver en logget ind sagsbehandler (`CASE_WORKER`). Feedbacken gemmes
med sagsbehandlerens medarbejdernummer, og kun ansøgninger i sagsbehandlerens
kommune kan læses, ligesom i [Behandling af ansøgninger](application-review.md).
Listen over ansøgninger kommer fra `GET /api/applications`.

## Web

| Del                       | Fil                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| API-kald                  | [`api/feedback.api.ts`](../../apps/web/src/api/feedback.api.ts)                                                 |
| Typer                     | [`types/application-feedback.types.ts`](../../apps/web/src/types/application-feedback.types.ts)                 |
| Feedback på en ansøgning  | [`application-feedback-page/`](../../apps/web/src/pages/application-feedback-page/)                             |
| Kommentarer og afsendelse | [`use-application-feedback.ts`](../../apps/web/src/pages/application-feedback-page/use-application-feedback.ts) |

Siden ligger på `/sagsbehandler/ansoegninger/:caseNumber/feedback`. Den åbnes
med knappen "Giv feedback" (eller "Se feedback", når ansøgningen ikke er til
behandling) på ansøgningens side i
[`review-applications-page/`](../../apps/web/src/pages/review-applications-page/).
Nye kommentarer ligger kun i browseren, indtil sagsbehandleren vælger "Send
feedback" i trinnet **Feedback**. Når feedbacken er gemt, vender siden tilbage
til listen over indsendte ansøgninger og viser en bekræftelse. Fejler afsendelsen, bliver de stående (UC-011
F3). Mens der sendes, kan der ikke tilføjes nye kommentarer.

## Test

| Slags                               | Hvor                                                 |
| ----------------------------------- | ---------------------------------------------------- |
| API unittest                        | `apps/api/src/modules/feedback/**/*.spec.ts`         |
| API-test (endpoints mod PostgreSQL) | `apps/api/src/modules/feedback/feedback.api-spec.ts` |
| Web unittest                        | `apps/web/tests/application-feedback/`               |
| Web e2e (browser med falsk API)     | `apps/web/tests/application-feedback/e2e/`           |

## Ikke bygget endnu

- Mail til ansøgeren med link til ansøgningen. API'et skriver kun
  `application.notificationPlaceholder` i konsollen.
- Kommentarer, der ikke er sendt, går tabt, hvis siden forlades eller
  genindlæses.
- Ansøgeren kan endnu ikke åbne og rette en ansøgning med status
  `ChangeRequired` i ansøgningsformularen. Det bygges på
  `feature-look-up-application`.
