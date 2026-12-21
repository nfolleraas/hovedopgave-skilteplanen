# Hovedopgave for skilteplanen.dk

Et projekt udviklet i forbindelse med 5. semester på Datamatiker-studiet på UCL i samarbejde med [Skilteplanen](https://skilteplanen.dk).

Projektet består af følgende:

| App     | Stack                         | Sti             | Port (i containeren)                    |
| ------- | ----------------------------- | --------------- | --------------------------------------- |
| `web`   | React 19 + TypeScript, Vite 8 | `apps/web`      | 5173                                    |
| `api`   | NestJS 12 + TypeScript        | `apps/api`      | 3000, alle ruter ligger under `/api`    |
| `db`    | Postgres 17                   | compose service | 5432, tilgængelig som hostname `db`     |
| `pgweb` | Webbaseret PostgreSQL-klient  | compose service | 8081, åbnes via `http://localhost:8081` |

For en linje-for-linje forklaring af container-opstillingen, hvorfor hver
indstilling findes, og hvordan den ændres, se [DEVCONTAINER.md](DEVCONTAINER.md).

## Forudsætninger

- [Docker](https://docs.docker.com/get-docker/) med Docker Compose v2
- [VS Code](https://code.visualstudio.com/) med
  [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers)-udvidelsen

Intet andet er nødvendigt på værten. Node, bun og Postgres ligger alle i
containerne.

## ENV

Når du har klonet projektet, skal du oprette tre lokale `.env`-filer. De indeholder de indstillinger og hemmelige værdier, projektet skal bruge for at køre, og de bliver ikke delt via Git.

| Fil                  | Bruges af                                                                           |
| -------------------- | ----------------------------------------------------------------------------------- |
| `.devcontainer/.env` | Dev containeren og PostgreSQL, inklusive `DATABASE_URL`.                            |
| `apps/api/.env`      | API'ets indstillinger, fx Cloudflare R2, ved lokal opstart og i Playwright-testene. |
| `apps/web/.env`      | Vite, inklusive frontendens API-sti og det offentlige Dataforsyningen-token.        |

### Opsætning

1. Kopiér `.env.example` i hver af mapperne `.devcontainer/`, `apps/api/` og `apps/web/`, og omdøb kopien til `.env`.
2. Åbn hver `.env`, og erstat alle værdier med `<>` omkring (inkl. `<` og `>`) med de rigtige værdier fra Discord.
3. Åbn projektet i dev containeren: tryk `Ctrl+Shift+P` og vælg `Dev Containers: Open Folder in Dev Container`.

## Brug af dev containeren

En dev container er en Docker-container, som VS Code åbner repoet inde i.
Din editor, terminal, udvidelser og de værktøjer, du kører, ligger alle i
containeren, så hver bidragyder får den samme Node-version, samme bun og
samme database uden at installere noget på sin maskine.

Alt, som containeren har brug for, er beskrevet i `.devcontainer/`:

| Fil                      | Formål                                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `devcontainer.json`      | Hvad VS Code kobler til, hvilke porte der videresendes, hvilke udvidelser der installeres, og hvad der køres efter oprettelse |
| `compose.yaml`           | Containere til `app` (Node 22 + bun, indeholder repoet), `db` (Postgres 17) og `pgweb` (database-GUI)                         |
| `devcontainer-lock.json` | Låste versioner af de installerede features. Commit den, ligesom `bun.lock`                                                   |
| `setup-zsh.sh`           | Henter Zsh-plugins og vælger standardtema for terminalen ved oprettelse af containeren                                        |

### Åbn projektet i containeren

1. Klon repositet og åbn mappen i VS Code.
2. Når du bliver bedt om det, vælg **Reopen in Container**. Hvis der ikke vises
   en prompt, skal du åbne kommandopaletten og køre **Dev Containers: Reopen in Container**.
3. Vent på builden. Ved første kørsel henter VS Code billederne, installerer bun
   og de fælles værktøjer, starter Postgres og pgweb og kører `bun ci`
   automatisk. Devcontaineren installerer også Chromium til Playwright og gemmer
   browseren i et Docker-volume. Zsh konfigureres med Oh My Zsh, autosuggestions,
   syntax-highlighting og temaet `jnrowe`.

Repositet monteres på `/workspaces/hovedopgave-skilteplanen` inde i containeren.
Ændringer foretaget i VS Code lander direkte i din lokale checkout, så git fungerer
som normalt fra begge sider.

### Hverdagskommandoer

| Handling                                                              | Indtastning i kommandopaletten                      |
| --------------------------------------------------------------------- | --------------------------------------------------- |
| Genopbyg efter redigering af `devcontainer.json` eller `compose.yaml` | **Dev Containers: Rebuild Container**               |
| Genopbyg fra bunden og slet cache for billeder                        | **Dev Containers: Rebuild Container Without Cache** |
| Forlad containeren og arbejd lokalt på værten                         | **Dev Containers: Reopen Folder Locally**           |
| Se videresendte porte og deres aktuelle vært-port                     | **Ports**-panelet i nederste bjælke                 |

En kørende container opfanger ikke ændringer i konfigurationen. Enhver
ændring under `.devcontainer/` kræver en genopbygning.

### Ting at vide

- `bun ci` køres automatisk, når containeren oprettes, og før `bun run dev`,
  `bun run check` og `bun run check:fix`. Kommandoen synkroniserer de
  installerede pakker med `bun.lock` uden at ændre lockfilen.
- Hvis en port allerede er i brug på værten, vælger VS Code automatisk en anden
  ledig port, som vises i **Ports**-panelet.
- `api`-appen når databasen som `db:5432` via miljøvariablen `DATABASE_URL`,
  som allerede er sat i `app`-containeren. pgweb er tilgængelig på
  `http://localhost:8081` og forbinder til samme database. Porten er bundet
  direkte til værten i Compose; pgwebs databaseforbindelse går over
  compose-netværket.
- Databasedata ligger i et navngivet volumen (`pgdata`), så de overlever
  container-genopbygninger. Slet volumenet, hvis du vil have en ren database.
- Udvidelser, der er angivet i `devcontainer.json`, installeres inde i
  containeren. Værtens udvidelser bliver ikke overført.
- [Biome](https://biomejs.dev/) er linteren, formatteren og import-sorteren,
  leveret af den enkelte Biome-udvidelse. Editoren formaterer ved gem og
  anvender sikre lint-fixes ved en eksplicit gem, organiserer imports og
  sorterer JSX-props alfabetisk. En enkelt `biome.json` i roden konfigurerer
  alt dette. Der er ingen ESLint, Prettier eller oxc i repositoriet.

## Kørsel af projektet

Alle kommandoer køres fra repo-roden, inde i containeren.

```bash
bun run deps:sync  # valgfri manuel synkronisering med bun.lock
bun run dev        # starter api, venter på et sundhedstjek og starter derefter web
bun run check      # synkroniserer pakker og kører Biome uden at skrive
bun run check:fix  # synkroniserer pakker og skriver sikre Biome-rettelser
bun run lint       # kun lint
bun run format     # kun format, skriver
bun run format:check  # kun format, rapportér
```

Biome dækker TypeScript, JSX, CSS og JSON. Markdown-, YAML-, HTML- og SVG-filer
lades uberørt.

`bun run dev` starter først API'ets `dev`-script og venter på et vellykket svar
fra `GET /api`, før web-appens `dev`-script startes. Åbn derefter porten for
**web** i **Ports**-panelet. Vite viderestiller alle `/api/...`-anmodninger til
Nest, så browseren kun nogensinde taler med én enkelt origin. API'et eksponerer
i øjeblikket en enkelt `GET /api`-rute, der returnerer en hilsen.

For at køre én app for sig:

```bash
bun run --filter web dev
bun run --filter api dev
```

For at afprøve profilredigering og ansøgningsoversigten lokalt, kør først
`bun run --cwd apps/api db:seed`, og start derefter
udviklingsserverne fra roden med `bun run dev`. Uden et angivet ansøger-ID
bruges den seedede **Testansøger** automatisk i udviklingsmiljøet.

Seed-kommandoen opretter 20 vejbrugsansøgninger for **Testansøger** (fire i
hver status) og 10 for **Testansøger 2** (to i hver status). Alle 30 har
forskellige oprettelsesdatoer. Ansøgningerne tilhører Demokommune; indsendte
ansøgninger er knyttet til demo-sagsbehandleren **DEMO001**. For at bruge
**Testansøger 2**:

```sh
NODE_ENV=development DEV_PROFILE_APPLICANT_ID=bca7108d-d4dd-4fef-a9c9-a90eb60abc83 bun run dev
```

Åbn **Profil** i brugermenuen. Alle, der kan tilgå denne udviklingsinstans,
kan redigere den valgte testansøger, så brug kun syntetiske testdata. API'et
bruger kun denne midlertidige profil, når `NODE_ENV=development`.

Når login endnu ikke er tilkoblet, knyttes nye vejbrugsansøgninger i
udviklingsmiljøet til samme testansøger allerede ved oprettelse af kladden.
Den midlertidige adgangsguard bruger også denne identitet til oversigten.
Hvis `DEV_PROFILE_APPLICANT_ID` er angivet, bruges i stedet den aktive
ansøger med det ID. Profilen giver ikke automatisk adgang i produktion.

### Lokal test af administratoroprettelse

Kør fra repoets rod med den lokale udviklingsdatabase:

```sh
NODE_ENV=development ENABLE_LOCAL_ADMIN_CREATION=true bun run --cwd apps/api db:seed
ENABLE_LOCAL_ADMIN_CREATION=true bun run dev
```

Åbn **Opret administrator** på
`http://localhost:5173/admin/brugere/opret`. Auditloggen registrerer den
seedede testadministrator som opretter. Flaget virker kun i udvikling for
lokale browseranmodninger fra samme origin.

### Superbrugere for kommuner

- **Første superbruger:** Start udviklingsserverne fra repo-roden med
  `ENABLE_LOCAL_FIRST_SUPERUSER=true bun run dev`. Åbn webappen via
  `http://localhost:5173`, og vælg **Opret kommune** i venstre adminmenu.
  Når den nye kommune er gemt, vælg **Opret første superbruger** i
  bekræftelsen. Formularen opretter brugeren direkte.
- **Flere superbrugere:** En eksisterende superbruger kan oprette en
  sagsbehandler i sin egen kommune og slå **Giv sagsbehandleren
  superbrugerrettigheder** til. Det almindelige sagsbehandlerflow bruger sin
  eksisterende adgangskontrol.

Ved begge typer oprettelse udfyldes kun brugeroplysninger. Adgangskoden
håndteres i et separat flow, når det bliver implementeret.

`ENABLE_LOCAL_FIRST_SUPERUSER` aktiverer kun oprettelsen af kommunens første
superbruger i lokal udvikling. Funktionen er slået fra som standard, indtil
API'et kan kontrollere administratorrollen.

### Per-app scripts

Kør dem fra roden med et workspace-filter, eller med almindelig `bun run` inde
i appens mappe:

```bash
bun run --filter web lint     # fra roden
bun run lint                  # inde i apps/web
```

| Script       | `web`                     | `api`                                                  |
| ------------ | ------------------------- | ------------------------------------------------------ |
| `dev`        | Vite dev server med HMR   | Genererer Prisma Client og starter NestJS i watch mode |
| `build`      | `tsc -b && vite build`    | `nest build` til `dist/`                               |
| `lint`       | `biome lint .`            | `biome lint .`                                         |
| `test`       | Vitest og Playwright      | Vitest unit tests                                      |
| `test:unit`  | Enhedstests med Vitest    | –                                                      |
| `test:e2e`   | E2E-tests med Playwright  | Vitest e2e tests                                       |
| `test:ui`    | Playwright UI             | –                                                      |
| `test:api`   | –                         | Vitest API tests                                       |
| `preview`    | serverer produktionsbuild | –                                                      |
| `start:prod` | –                         | `node dist/main`                                       |

Se [frontendens testdokumentation](docs/web/README.md#tests) for opsætning af Playwright.

### Database

Legitimationsoplysninger er faste til lokal udvikling og angivet i `compose.yaml`:

```bash
postgres://app:app@db:5432/app
```

Ingen app bruger databasen endnu. Når en gør det, skal du vælge en driver eller
ORM, der læser `DATABASE_URL`, og så behøver der ingen ændringer i
container-opstillingen.

## Repository-layout

```text
.
├── .devcontainer/          # container-definition, se DEVCONTAINER.md
├── .agents/skills/         # genbrugelige agent-workflows
├── .codex/                 # Codex-projektopsætning og hook-scripts
├── apps/
│   ├── web/                # Vite + React frontend
│   └── api/                # NestJS backend
├── DEVCONTAINER.md         # detaljeret reference for container-opstillingen
├── AGENTS.md               # fælles instruktioner til kodeagenter
├── docs/agents/            # dokumentation for agentopsætningen
├── package.json            # bun workspaces root, indeholder "dev"-scriptet
├── bun.lock                # enkelt lockfile for alle workspaces
└── .gitignore              # én samlet ignore-fil for hele repositoriet
```

Bun bruger sin isolerede linker til workspaces. Reelle pakker ligger i
`node_modules/.bun` i roden, og hver apps `node_modules` indeholder kun
symlinks til det, som appen erklærer. Kør altid `bun install` fra roden.

## Relateret dokumentation

- [DEVCONTAINER.md](DEVCONTAINER.md): alt om hver fil i `.devcontainer/`,
  hvordan du tilføjer værktøjer, services eller udvidelser, og faldgruber
  der blev stødt på under opbygningen.
- [docs/development/run-project.md](docs/development/run-project.md): hvordan
  du starter web og API sammen, bruger VS Code-tasken og kører API-kommandoer.
- [apps/web/README.md](apps/web/README.md): noter til Vite React-templaten.
  Dets oxlint-afsnit gælder ikke længere; dette repo bruger Biome.
- [apps/api/README.md](apps/api/README.md): noter til NestJS starteren.
- [Dev Containers-specifikationen](https://containers.dev/) og
  [featurekatalogen](https://containers.dev/features) til at tilføje værktøjer
  til containeren.
- [VS Code Dev Containers-dokumentation](https://code.visualstudio.com/docs/devcontainers/containers).
- [Bun workspaces](https://bun.com/docs/install/workspaces) for hvordan
  `--filter` og den delte lockfile opfører sig.

## Versioner

| Værktøj          | Version |
| ---------------- | ------- |
| Node (container) | 22      |
| bun              | 1.4     |
| Vite             | 8.3     |
| React            | 19.2    |
| NestJS           | 12.0    |
| Postgres         | 17      |
| Biome            | 2.5     |
