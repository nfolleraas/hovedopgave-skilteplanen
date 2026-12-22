# Dev container setup

Reference til, hvordan dette repos udviklingsmiljø er sat sammen, hvorfor hvert
element findes, og hvordan det ændres. Skrevet efter at have bygget det trin for
trin den 9. oktober 2026.

## Hvad du får

Et enkelt VS Code-devcontainer, der kører to apps fra samme repo samtidig,
en PostgreSQL-database, pgweb som webbaseret databaseklient samt en lokal
Keycloak-installation med sin egen PostgreSQL-database.

| Del                         | Hvor                          | Kører på                                           |
| --------------------------- | ----------------------------- | -------------------------------------------------- |
| React + TypeScript (Vite 8) | `apps/web`                    | container port 5173                                |
| NestJS 12 + TypeScript      | `apps/api`                    | container port 3000, ruter under `/api`            |
| Postgres 17                 | `db` compose service          | hostname `db`, port 5432, kun på compose-netværket |
| pgweb                       | `pgweb` compose service       | `http://localhost:8081`, forbinder til `db`        |
| Keycloak 26                 | `keycloak` compose service    | `http://localhost:8080`, kommunal SSO-simulation   |
| Keycloak Postgres 17        | `keycloak-db` compose service | hostname `keycloak-db`, kun på compose-netværket   |

Keycloak importerer `odense-municipality`-realmet fra
`.devcontainer/keycloak/odense-municipality-realm.json` første gang databasen er
tom. Importen opretter den fortrolige backend-klient, claims, roller og fiktive
medarbejdere. Begge fiktive medarbejdere har med vilje den usikre adgangskode
`password`, fordi kontiene aldrig bruges som rigtige brugere. Klienthemmeligheden
indsættes fortsat fra den lokale `.devcontainer/.env`.

Start alt fra repo-roden inde i containeren:

```bash
bun run dev
```

Åbn derefter web-porten fra VS Code-panelet Ports. Anmodninger til `/api/...`
viderebehandles af Vite til Nest, så browseren kun kommunikerer med én oprindelse.

## Repo-layout

```text
.
├── .devcontainer/
│   ├── devcontainer.json       # hvad VS Code tilslutter sig og installerer
│   ├── Dockerfile              # app-image og systempakker som ripgrep
│   ├── compose.yaml            # containere: app + db + pgweb + Keycloak
│   ├── devcontainer-lock.json  # låste feature-versioner, kom det med i repoet
│   └── setup-zsh.sh            # Oh My Zsh plugins og tema
├── apps/
│   ├── web/                    # Vite + React, package name "web"
│   └── api/                    # NestJS, package name "api"
├── package.json                # bun workspaces root, indeholder "dev"-scriptet
├── bun.lock                    # én samlet lockfile for alle workspaces
└── .gitignore                  # én samlet ignore-fil for hele repoet
```

Bun bruger sin isolerede linker til workspaces: de rigtige pakker ligger i den
skjulte `node_modules/.bun` i roden, og hver apps `node_modules` indeholder
kun symlinks til det, den faktisk erklærer. Kør altid Bun-kommandoer fra roden.

Alle tre `node_modules`-mapper ligger i Docker-navngivne volumes
(`root-node-modules`, `api-node-modules` og `web-node-modules`). Kildekoden er
stadig bind-mountet fra værten, mens afhængigheder læses fra Dockers filsystem
for at reducere filadgang under kompilering og API-opstart.

Efter denne ændring skal du vælge **Dev Containers: Rebuild Container** i
VS Codes kommandopalette. Oprettelsesscriptet giver containerbrugeren ejerskab
over de tomme volumes og kører `bun ci` automatisk. Første installation
kræver netværksadgang. Eksisterende afhængigheder på værten bliver liggende,
men skjules inde i containeren af de nye mounts. `nocopy: true` forhindrer
Docker i at kopiere eksisterende indhold ind i nye volumes.

Volumes bevares ved genopbygning. `bun run dev`, `bun run check` og
`bun run check:fix` kører automatisk `bun ci` fra repo-roden, så installerede
afhængigheder følger `bun.lock`. Ved tilføjelse af en workspace-app skal dens
`node_modules` have et tilsvarende volume og ejerskab i oprettelsesscriptet.

## Filerne, linje for linje

### `.devcontainer/devcontainer.json`

```json
{
  "name": "hovedopgave-skilteplanen",
  "dockerComposeFile": "compose.yaml",
  "service": "app",
  "workspaceFolder": "/workspaces/hovedopgave-skilteplanen",
  "features": {
    "ghcr.io/shyim/devcontainers-features/bun:0": {},
    "ghcr.io/devcontainers/features/common-utils:2": {
      "configureZshAsDefaultShell": true
    }
  },

  "forwardPorts": [5173, 3000, 5432, 8081, 9323],
  "portsAttributes": {
    "5173": { "label": "web (vite)" },
    "3000": { "label": "api (nest)" },
    "5432": { "label": "db (postgres)" },
    "8081": { "label": "webui (postgres)" },
    "9323": { "label": "Playwright UI" }
  },

  "mounts": [
    "source=codex-home,target=/home/node/.codex,type=volume",
    "source=codex-sdk-cache,target=/home/node/.vscode-server/data/agent-host/sdk-cache,type=volume",
    "source=claude-home,target=/home/node/.claude,type=volume"
  ],

  "postCreateCommand": "bash .devcontainer/post-create-command.sh",

  "customizations": {
    "vscode": {
      "extensions": [
        "biomejs.biome",
        "mikestead.dotenv",
        "bradlc.vscode-tailwindcss",
        "redhat.vscode-yaml",
        "SalomonKylian.html-quick-wrapper",
        "formulahendry.auto-rename-tag",
        "aaron-bond.better-comments",
        "usernamehw.errorlens",
        "PKief.material-icon-theme",
        "YoavBls.pretty-ts-errors",
        "ms-azuretools.vscode-containers"
      ],
      "settings": {
        "terminal.integrated.defaultProfile.linux": "zsh",
        "workbench.startupEditor": "none",
        "workbench.iconTheme": "material-icon-theme",
        "editor.defaultFormatter": "biomejs.biome",
        "[astro]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[css]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[graphql]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[grit]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[html]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[javascript]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[javascriptreact]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[json]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[jsonc]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[markdown]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[scss]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[snippets]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[svelte]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[tailwindcss]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[typescript]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[typescriptreact]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[vue]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[xml]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "[yaml]": {
          "editor.defaultFormatter": "biomejs.biome"
        },
        "editor.formatOnSave": true,
        "editor.codeActionsOnSave": {
          "source.fixAll.biome": "explicit",
          "source.organizeImports.biome": "explicit",
          "source.action.useSortedAttributes.biome": "explicit"
        }
      }
    }
  },

  "remoteUser": "node"
}
```

- **`dockerComposeFile` / `service` / `workspaceFolder`** erstatter et almindeligt
  `image`. VS Code starter alle services i compose-filen og kobler sig til `app`.
  `workspaceFolder` skal matche bind-mount-målet i `compose.yaml`.
- **`features`** er installationsscripts, der lægges oven på service-billedet på
  build-tidspunktet. Bun-featuret tilføjer bun; common-utils konfigurerer Zsh
  som standardshell. `:0` er feature-versionens major-version, ikke bun-
  versionen; den præcise løste version registreres i `devcontainer-lock.json`.
- **`forwardPorts`** gør containerens porte tilgængelige for værten via browseren.
  Det betyder “gør tilgængelige”, ikke “garanterer dette nummer”: hvis værtsporten
  allerede er optaget, vælger VS Code den næste ledige port, og Ports-panelet
  viser den faktiske port.
- **`portsAttributes`** sætter kun labels i Ports-panelet.
- **`postCreateCommand`** klargør ejerskab for de navngivne volumes,
  konfigurerer Zsh, kører `bun ci` og installerer Playwrights Chromium med
  de nødvendige systempakker, når devcontaineren oprettes.
  Zsh-scriptet kan køres igen sikkert. Root-scripterne til udvikling og Biome
  synkroniserer også automatisk afhængighederne med den låste version.
- **`mounts`** bevarer både Codex-brugerdata i `codex-home` og VS Code Agent
  Hosts versionsbestemte Codex SDK-cache i `codex-sdk-cache`. SDK-cachen ligger
  ellers i containerens midlertidige filsystem og skal hentes igen efter hvert
  rebuild. Begge er Docker-volumes uden host-stier og fungerer derfor med
  Docker Engine på Linux samt Docker Desktop på Windows og macOS. Kun SDK-cachen
  bevares; resten af VS Code Server genoprettes stadig ved behov.
- **Claude Code-volumes** bevarer samtaletranskripter, brugerindstillinger og
  hukommelse fra `~/.claude` i `claude-home`. Den indbyggede VS Code Agent Host
  bruger denne mappe til Claude Code-sessioner. Volumes bruger kun Linux-stier
  inde i devcontaineren og Docker-navne på værten, så opsætningen er ens på
  Linux, Windows og macOS.
- **`customizations.vscode.extensions`** installeres inde i containeren. Hostens
  extensions bliver ikke overført.
- **Agent Host-harnesses** aktiveres via de indbyggede VS Code-indstillinger
  `chat.agentHost.claudeAgent.enabled`, `chat.agentHost.codexAgent.enabled` og
  `chat.editor.codex.preferAgentHost`. Codex bruger den persistente
  `/home/node/.codex`-mappe, mens den neddownloadede Agent SDK bevares i
  `codex-sdk-cache`. Indstillingerne ligger i `.vscode/settings.json`, så de
  følger workspace-rooten uden at Dev Containers omskriver containerens
  maskinindstillinger ved hver oprettelse.
- **`customizations.vscode.settings`** er editor-indstillinger, der kun anvendes
  inde i containeren. `workbench.iconTheme` vælger Material Icon Theme for alle,
  fordi at installere selve extensionen alene ikke aktiverer den. Resten gør
  Biome til formatter og linter. Eksplicitte formattervalg pr. sprog sikrer,
  at brugerens sprogspecifikke formattervalg ikke tilsidesætter containerens
  Biome-standard. Listen følger de sprog, som Biome-extensionen registrerer;
  selve formateringen afhænger stadig af den installerede Biome-version og
  repoets ekskluderinger. Genopbyg containeren for at anvende ændrede
  editorindstillinger. Formatér ved hver gem, og ved en eksplicit gem
  anvendes også sikre lint-fixes, import-organisation og sortering af JSX-
  attributter. Biome læser den enkelte `biome.json` i repo-roten og finder sit
  binary i `node_modules`, derfor er `@biomejs/biome` en root dev dependency
  låst til en præcis version, som Biomes egen dokumentation anbefaler. Config
  ekskluderer `public/`, `*.svg` og `*.html`, så `index.html` og ikon-assets
  aldrig bliver omskrevet. `apps/api`-overrides slår `useImportType` fra, fordi
  NestJS dependency injection kræver runtime class imports under
  `emitDecoratorMetadata`.
- **`remoteUser`** undgår at arbejde som root. Basisbilledet leverer en `node`
  bruger.

`.devcontainer/setup-zsh.sh` installerer `zsh-autosuggestions` og
`zsh-syntax-highlighting` under Oh My Zsh og vælger temaet `jnrowe`. Scriptet
kloner kun plugins, der ikke allerede findes, så genkørsel er sikker.

### `.devcontainer/compose.yaml`

```yaml
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
    volumes:
      - ..:/workspaces/hovedopgave-skilteplanen:cached
      - type: volume
        source: root-node-modules
        target: /workspaces/hovedopgave-skilteplanen/node_modules
        volume:
          nocopy: true
      - type: volume
        source: api-node-modules
        target: /workspaces/hovedopgave-skilteplanen/apps/api/node_modules
        volume:
          nocopy: true
      - type: volume
        source: web-node-modules
        target: /workspaces/hovedopgave-skilteplanen/apps/web/node_modules
        volume:
          nocopy: true
      - playwright-browsers:/home/node/.cache/ms-playwright
    command: sleep infinity
    environment:
      - DATABASE_URL=postgres://app:app@db:5432/app
      - PLAYWRIGHT_BROWSERS_PATH=/home/node/.cache/ms-playwright
    depends_on:
      - db
  pgweb:
    container_name: pgweb
    image: sosedoff/pgweb
    restart: unless-stopped
    ports:
      - 8081:8081
    environment:
      - PGWEB_DATABASE_URL=postgres://app:app@db:5432/app?sslmode=disable
    depends_on:
      - db
  db:
    image: postgres:17
    environment:
      - POSTGRES_USER=app
      - POSTGRES_PASSWORD=app
      - POSTGRES_DB=app
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
  root-node-modules:
  api-node-modules:
  web-node-modules:
  playwright-browsers:
```

- **`app.image`** er Microsofts forbyggede Node 22-image på Debian bookworm med
  git, zsh og `node`-brugeren. Node 22, fordi Vite 8 kræver mindst 20.19.
- **`app.volumes`** bind-mounts repoet og monterer separate navngivne volumes
  over de tre `node_modules`-mapper. Compose-filen ligger i `.devcontainer/`,
  så `..` er repo-roden. Dependency-mounts er vist i den aktuelle Compose-fil.
- **`app.command: sleep infinity`** holder containeren i live. Billedet har ingen
  langvarig proces, så uden dette lukker den med det samme og VS Code har
  intet at tilslutte sig til.
- **`DATABASE_URL`** bruger hostname `db`, navnet på den anden service. Inde i
  compose-netværket løser service-navne som DNS. `localhost` inde i `app` er kun
  `app` selv. Verificér med `getent hosts db`.
- **`db`** har bevidst ingen `ports`-sektion. Appen når den via
  compose-netværket. pgweb forbinder til den via `db:5432` og udstiller sin
  webgrænseflade på værtens port 8081.
- **`pgweb`** er en let webklient til databasen. Åbn `http://localhost:8081`
  på værten. Dens `PGWEB_DATABASE_URL` bruger Compose-servicenavnet `db`;
  der kræves ingen direkte værtseksponering af Postgres.
- **De navngivne volumes** overlever `docker compose down` og
  container-rebuilds. `pgdata` bevarer databasen, mens de øvrige bevarer
  installerede afhængigheder. `playwright-browsers` gemmer den Chromium-version,
  som Playwright i `bun.lock` bruger. Hver maskine henter sin egen kopi ved
  første oprettelse. Volumes slettes kun, hvis de udtrykkeligt
  fjernes. Bemærk de to forskellige `volumes:`-former: en _liste_ inde i en
  service og et _mapping_ øverst. Hvis dette gøres forkert, får man fejlen
  `volumes must be a mapping`.

Valider efter redigering, inde fra `.devcontainer/`:

```bash
docker compose config
```

### `package.json` (root)

```json
{
  "name": "devcontainer-test",
  "private": true,
  "workspaces": ["apps/*"],
  "scripts": {
    "dev": "bun run scripts/dev.mjs",
    "check": "biome check",
    "check:fix": "biome check --write",
    "lint": "biome lint",
    "format": "biome format --write",
    "format:check": "biome format"
  },
  "devDependencies": {
    "@biomejs/biome": "2.5.15"
  }
}
```

Alle Bun-kommandoer køres fra repo-roden. Root-scripts køres med `bun run`;
app-scripts køres med `bun run --cwd apps/web <script>` eller
`bun run --cwd apps/api <script>`. Biome-scriptene på root går gennem hele
repoet fra roden og respekterer `.gitignore` via `vcs`-indstillingen.
`check` er den, der skal køre i CI, fordi den dækker lint, format og import-order
i et enkelt gennemløb. Nest-appens `dev` blev tilføjet manuelt som et alias:

```json
"dev": "nest start --watch"
```

### `apps/api/src/main.ts`

```ts
app.setGlobalPrefix('api');
```

Hver Nest-route ligger under `/api`. Det er det, der gør, at Vite-proxyn kan
viderebehandle `/api` uden path rewrite.

### `apps/web/vite.config.ts`

```ts
server: {
  host: true,
  proxy: {
    '/api': 'http://localhost:3000',
  },
},
```

- **`host: true`** gør, at Vite lytter på alle interfaces, ikke kun loopback.
  Det er nødvendigt for, at porten kan være tilgængelig fra uden for
  containeren.
- **`proxy`** viderebehandler `/api/...` til Nest. `localhost:3000` er korrekt her,
  fordi Vite og Nest kører i samme container.

### `.gitignore` (root)

Én samlet ignore-fil for hele repoet. Ignore-filer gælder kun for deres egen mappe
og nedad, så per-app-filer blev fjernet. Den inkluderer `node_modules`, `dist`,
`*.local`, `*.tsbuildinfo` og den sædvanlige editor-noise.

## Sådan ændrer du ting

**Enhver ændring i `devcontainer.json` eller `compose.yaml`** kræver
_Dev Containers: Rebuild Container_ i kommandopalette. En kørende container
henter ikke konfigurationsændringer ind.

**Tilføj et værktøj til containeren** (fx en CLI): find en feature på
https://containers.dev/features og tilføj den under `features`. Hvis der ikke
findes en, skift `app.image` til `build: { dockerfile: Dockerfile }` i
`compose.yaml` og installer den der.

**Tilføj en ny service** (Redis, Mailpit, ...): tilføj den under `services:` i
`compose.yaml`, giv den et navngivet volume, hvis den gemmer data, og referér
til den fra `app` via service-navnet. Ingen `ports`-sektion er nødvendig for
trafik mellem appen og tjenesten.

**Skift databasen**: ændr `db.image` og de tre `POSTGRES_*`-variabler til den nye
databaseengines ækvivalenter, opdater `DATABASE_URL` så den matcher, og slet det
gamle volume (`docker volume rm devcontainer-test_devcontainer_pgdata`), fordi
engines ikke kan dele et data-katalog.

**Kobl Nest til Postgres**: vælg en driver eller ORM (Prisma, Drizzle, TypeORM).
Alle læser `DATABASE_URL`, som allerede er sat inde i `app`. Intet i
devcontaineren behøver at ændres.

**Nå databasen fra en host-GUI**: brug pgweb på `http://localhost:8081`.
For en anden databaseklient skal du eksplicit forwarde `db:5432` fra Ports-
panelet; `forwardPorts` ser kun på app-containeren, så dens 5432-post giver
ikke adgang til db-servicen. Port 8081 udstilles af Compose direkte på værten;
den tilsvarende `forwardPorts`-post er derfor ikke nødvendig for pgweb.

**Tilføj en VS Code-extension**: tilføj dens ID i
`customizations.vscode.extensions` og rebuild, eller installer den fra Extensions-
visningen, mens du er i containeren, og vælg _Add to devcontainer.json_.

**Skift en port**: opdater den på tre steder: appens egen konfiguration,
`forwardPorts` og `portsAttributes`.

## Faldgruber, der opstod undervejs

- **Vite vises på en anden host-port.** Et andet projekt på værten udstiller
  allerede 5173, så VS Code viderebehandlede til 5174. Læs den faktiske port i
  Ports-panelet, eller stop det andet projekt, eller flyt Vite til en ledig port.
- **`git rm --cached` siger "pathspec did not match".** Stier er relative til den
  mappe, du kører git fra, ikke repo-roden.
- **Nest CLI spørger om `@nestjs/observe`.** Det er et hostet observability SaaS,
  ikke en linter. Svar nej, eller angiv `--no-observe`.
- **`tsconfig.build.tsbuildinfo` blev committed.** Det er en build-cache. Ignore-
  regler påvirker aldrig allerede trackede filer, så efter at `*.tsbuildinfo` blev
  tilføjet til `.gitignore`, måtte filen også fjernes med `git rm --cached`.
- **`devcontainer-lock.json` dukkede op efter den første build.** Commit den.
  Den låser den præcise feature-version, ligesom `bun.lock`.

## Versioner på skrivningstidspunktet

| Værktøj          | Version |
| ---------------- | ------- |
| Node (container) | 22      |
| bun              | 1.4.2   |
| Vite             | 8.3     |
| React            | 19.2    |
| NestJS           | 12.0    |
| Postgres         | 17      |
| Docker Compose   | v5.5    |
| Biome            | 2.5.15  |
