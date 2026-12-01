# Pladsholdere og sammenfletning

Kontaktperson-featuren (UC-031, UC-032, UC-033) bruges i trinnet
»Kontaktoplysninger« i formularen til råden over vej. Da den blev bygget,
fandtes aktør-trinnet ikke endnu. Derfor indeholder branchen nogle
pladsholdere, så kontaktpersonerne kan testes.

Dette dokument er til dig, der bygger en af de rigtige features eller fletter
branchen. Det beskriver, hvad kontaktpersonerne faktisk er afhængige af, hvilke
dele der kun er pladsholdere, og hvordan du udskifter dem.

## Overblik

| Pladsholder | Hvor | Erstattes af | Svær? |
| --- | --- | --- | --- |
| Demo-data | [`application.seeder.ts`](../../apps/api/prisma/seeders/application.seeder.ts) | Holdets rigtige seeders | Let |
| Demo-aktører på nye vejtilladelser | [`placeholder-actors.ts`](../../apps/api/src/modules/road-permit/placeholder-actors.ts) (bruges i `RoadPermitRepository.create`) | Et aktør-trin i formularen (UC-040–042) | Let: slet filen og `connect` |

Det, der **ikke** er en pladsholder, og som skal blive:

- API: [`apps/api/src/modules/contact-persons/`](../../apps/api/src/modules/contact-persons/)
  og [`common/application-types.ts`](../../apps/api/src/common/application-types.ts).
- Web: trinnet **Kontaktoplysninger**
  ([`contacts-step/`](../../apps/web/src/pages/application-page/steps/contacts-step/)),
  [`features/contact-persons/`](../../apps/web/src/features/contact-persons/),
  [`contact-persons.api.ts`](../../apps/web/src/api/contact-persons.api.ts) og
  [`types/contact-person.types.ts`](../../apps/web/src/types/contact-person.types.ts).

## Hvad kontaktpersonerne er afhængige af

1. **En række i `Application`-tabellen** med `caseNumber` (sagsnummeret, som
   `ContactPerson.applicationId` peger på), `type` (bestemmer tilgængelighed)
   og `status` (kontaktpersoner kan kun ændres ved `Draft` og
   `ChangeRequired`).
2. **Mindst én aktør på ansøgningen** (relationen `Actor.applications`), fordi
   en kontaktperson hører til en aktør. Uden aktører viser trinnet en besked i
   stedet for »Opret kontakt«.
3. **Sagsnummeret i URL'en**: formularen åbnes på
   `/ansoegning/opret-vejtilladelse?draft=<sagsnummer>`.
4. **`GET /api/contact-persons?applicationId=<sagsnummer>`**, som returnerer
   `{ application, actors, contactPersons }`. Siden henter ansøgningen og
   aktørerne herfra, fordi der endnu ikke findes et ansøgnings- eller
   aktør-endpoint.

I webappen hedder ansøgningsobjektet `WizardApplication`
([`types/application.types.ts`](../../apps/web/src/types/application.types.ts)),
og det sendes som prop til trinnet.

## Demo-data

[`application.seeder.ts`](../../apps/api/prisma/seeders/application.seeder.ts)
opretter én kladde, `DEMO-2026-0001` (råden over vejareal).

[`actor.seeder.ts`](../../apps/api/prisma/seeders/actor.seeder.ts) opretter
tre demo-aktører (entreprenør, ledningsejer og projektkoordinator) med en
adresse, så kontaktpersoner kan testes. De knyttes til `DEMO-2026-0001` og til
alle kladder, der ikke har aktører endnu. Seederen bruger faste UUID'er, så den kan
køres igen uden dubletter. Kør den med `bun run db:seed` i `apps/api`.

Erstat seederne med aktør-featurens egne, når den er flettet ind.

## Sammenfletning

### Med `Feature-CreateArea` (områder)

- `Feature-CreateArea` importerer `PrismaService` fra `src/prisma/`, mens
  `main` og denne branch bruger `src/modules/prisma/`.
- Begge branches tilføjer `app.setup.ts`,
  `common/application-types.ts`, `web/src/api/client.ts` og
  `utils/focus-by-id.ts`. De er næsten ens, så behold foreningsmængden.
- `Feature-CreateArea` har en tom side på `/kontaktpersoner`. Den skal ikke
  med, fordi kontaktpersonerne ligger i formularen til råden over vej.
- Databasen bygger videre på `Feature-CreateArea`: `area.prisma`,
  `area-detail.prisma`, `area-size.prisma` og migrationen
  `20261109114658_restore_area_optional_fields` er kopieret derfra uændret.
  Oven på dem ligger migrationerne fra `AktørUseCase` (se nedenfor). Den
  delte udviklingsdatabase `app` har alle migrationerne fra denne branch.
  Skifter man tilbage til `Feature-CreateArea`, mangler den branch de fire
  aktør- og kontaktperson-migrationer, så `prisma migrate dev` vil foreslå at
  nulstille databasen. Brug `bun run db:deploy`, eller vent til begge er
  flettet ind i `main`.

### Med `AktørUseCase` (aktører)

- `actor.prisma`, `address.prisma` og `contact-person.prisma` og migrationerne
  `20261103144206`, `20261104101955` og
  `20261104134121_allow_multiple_contact_persons_per_application` er kopieret
  derfra uændret.
- Holdet har besluttet, at en aktør kan have flere kontaktpersoner. Denne
  branch fjerner derfor `@unique` fra `ContactPerson.actorId` med migrationen
  `20261112120000_allow_multiple_contact_persons_per_actor`. `AktørUseCase`
  skal have samme ændring, og kun én af de to migrationer skal beholdes.
- `AktørUseCase` tilføjer `src/modules/contact-person/` (ental), som kun er
  NestJS-skabelon, men dens `create-contact-person.dto.ts` bruges af
  `CreateActorDto`. Behold `modules/contact-persons/` til endpoints, og aftal
  én DTO.

### Andre steder med konflikter

| Fil | Hvorfor |
| --- | --- |
| `apps/api/src/app.module.ts` | Alle moduler registreres her |
| `apps/api/prisma/seed.ts` | Alle seeders registreres her |
| `apps/web/locales/*/translation.json` | Alle tekster ligger i én fil pr. sprog |

Ret konflikter i oversættelsesfilerne ved at beholde begge sider og køre
`bun run locale:check` bagefter.

`apps/api/test/app.e2e-spec.ts` fra `main` har ingen tests, så
`bun run test:e2e` afslutter med fejl, selvom alle andre tests består.
