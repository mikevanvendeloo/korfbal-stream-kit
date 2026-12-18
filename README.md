# Korfbal StreamzKit

Korfbal StreamzKit (in productie ook **Streamz**) is het productiesysteem achter de livestreams van korfbalwedstrijden van Fortuna/Ruitenheer. Eén applicatie voor alles wat een productieploeg rond een uitzending nodig heeft:

- **Voorbereiding (Beheer)**: draaiboeken met hoofdstukken en tijden, callsheets, bezetting van de crew, sponsors en hun logo's, clubs en spelers, wedstrijdimport.
- **Tijdens de uitzending (LIVE)**: de show caller volgt het draaiboek in real time; alle schermen (ook een telefoon van 360 px breed) zien dezelfde stand via Socket.io.
- **Graphics**: vMix-databronnen (sponsorticker, carrousel, slides, titels, wedstrijdgegevens) en vMix-aansturing.
- **Apparaten in de zaal**: scorebord, schotklok en het statistiekensysteem, gelezen door de venue-bridge.
- **Na afloop**: productierapporten (PDF) en statistieken.

## Waarom

Een livestream maken met vrijwilligers betekent veel losse lijstjes, spreadsheets en handwerk in vMix. StreamzKit brengt dat samen: wat in de voorbereiding vastligt (draaiboek, crew, sponsors) stuurt tijdens de uitzending direct de graphics en de planning aan, zodat de ploeg zich op de uitzending kan richten.

Het begon als interne LAN-tool voor één club. Het is inmiddels **multi-tenant** (organisaties) zodat het ook voor andere clubs en sportorganisaties kan draaien, in de toekomst als SaaS in de cloud. Omdat vMix, scorebord, schotklok en statistieken lokaal in de zaal staan, is er een hybride opzet: de API kan centraal draaien, de **venue-bridge** draait in de zaal en maakt zelf een uitgaande verbinding met de API.

## Hoe het in elkaar zit

Een [Nx](https://nx.dev)-monorepo met pnpm.

```
apps/
  korfbal-stream-api/      Express + Prisma + PostgreSQL, poort 3333 (routes onder /api, Swagger op /api/docs)
  korfbal-stream-kit/      React 19 + Vite + TanStack Query + Tailwind, poort 4200 (LIVE op /, Beheer op /admin/*)
  korfbal-stream-kit-e2e/  Playwright e2e-tests
  venue-bridge/            De enige component in de zaal (eigen Docker-image, poort 3340, geen database)
libs/
  venue-protocol/          Gedeelde events, zod-schema's en regels tussen API en venue-bridge
distribution/              Alle compose-files, start/upgrade-scripts en *.env.example (productie, dev, localtest, monitoring)
openspec/                  Specificaties van bestaand gedrag (openspec/specs) en lopende wijzigingen
docs/claude/               De gedetailleerde regels per onderwerp (zie "Richtlijnen")
```

| Laag | Techniek |
|------|----------|
| Backend | Node.js, Express 4, TypeScript, Prisma 7 (pg driver adapter), zod, Socket.io, winston |
| Frontend | React 19, Vite, Tailwind CSS, TanStack Query, React Router v6 |
| Database | PostgreSQL 16, Prisma-migraties |
| Tests | Vitest (API unit + integratie, kit), Playwright (e2e) |
| Build | Nx 21, esbuild (API), Vite (kit), Docker (Docker Hardened Images) |

Belangrijke begrippen:

- **Organisatie**: elke tabel behalve Season, Club, Player, PlayerImage, Organization en Setting hoort bij een organisatie (`organizationId`). De kit kiest een organisatie op het startscherm en stuurt die mee als `X-Organization`; de Prisma-client in `services/prisma.ts` filtert daar automatisch op. Er is geen login: het is een tool voor het interne netwerk. Apparaten (vMix, venue-bridge) gebruiken een API-key van een organisatie.
- **Live state** staat in het geheugen van de API, één per organisatie (`productionState.ts`), en gaat via Socket.io naar alle schermen.
- **vMix en apparaten** worden nooit direct door de API aangeroepen, altijd via de venue-bridge.

Alle API-endpoints en de volledige mappenstructuur staan in [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md); de domeintermen in [GLOSSARY.md](GLOSSARY.md). De gebruikershandleiding zit in de kit zelf (`apps/korfbal-stream-kit/src/handleiding/`).

## Lokaal draaien

Nodig: Node.js 24 (zoals in CI), pnpm en Docker.

```bash
pnpm install
cp apps/korfbal-stream-api/.env.example apps/korfbal-stream-api/.env   # DATABASE_URL, PORT, LOG_LEVEL

npm run db:up              # PostgreSQL in Docker (poort 5432)
npm run prisma:migrate     # migraties toepassen en de Prisma-client genereren
npm run prisma:seed        # seizoen en standaardrollen

npm run dev                # API (3333) en kit (4200) samen
```

Daarna: kit op http://localhost:4200, API-documentatie op http://localhost:3333/api/docs.

Losse onderdelen:

```bash
npm run api:dev            # alleen de API (tsx watch)
npm run kit:dev            # alleen de kit (Vite)
npm run bridge:dev         # de venue-bridge
npm run prisma:generate    # client opnieuw genereren (na install of schemawijziging; staat in src/generated, gitignored)
npm run prisma:studio      # database bekijken op http://localhost:5555
npm run db:restore-backup  # de dev-database vervangen door een pg_dump-backup
```

De hele applicatie in Docker, gebouwd uit de lokale code (app op 80, API 3333, PostgreSQL 5434, pgAdmin 5050):

```bash
docker compose -f distribution/docker-compose-dev.yml up -d --build
```

Productie-installatie en upgrades (Windows-scripts, Docker Hub-images, venue-bridge): zie [distribution/README.md](distribution/README.md) en [docs/claude/docker.md](docs/claude/docker.md).

## Testen

Tests gebruiken altijd een aparte database, `korfbal_stream_test` (`apps/korfbal-stream-api/.env.test`). De test-setup maakt en migreert die zelf en weigert een database waarvan de naam niet op `_test` eindigt. `npm run db:up` is genoeg.

```bash
npm run api:test-no-db     # API unit-tests, zonder database
npm run api:test           # API unit- en integratietests (REQUIRE_DB=true)
npm run kit:test           # componenttests van de kit
npm run bridge:test        # venue-bridge
npm run e2e                # Playwright; eenmalig eerst: npx playwright install chromium

npm run lint               # ESLint, geen waarschuwingen toegestaan
npm run typecheck
```

Eén testbestand draaien (vanuit de root, paden relatief aan `apps/korfbal-stream-api`):

```bash
REQUIRE_DB=true npx vitest run --config apps/korfbal-stream-api/vitest.config.ts src/routes/sponsors.int.spec.ts
```

De e2e-tests starten hun eigen API (poort 3335) en dev-server (4300) op de testdatabase. In CI (`.github/workflows/ci.yml`) draaien lint, typecheck en unit-tests altijd; de integratie- en e2e-tests draaien op een PostgreSQL-service en blokkeren een release als ze falen.

## Richtlijnen

De volledige regels staan in [CLAUDE.md](CLAUDE.md) en [docs/claude/](docs/claude/). De belangrijkste:

**API**
- **Zod valideert elke invoer** (body, query, params): schema's in `apps/korfbal-stream-api/src/schemas/`. Ongeldige invoer geeft 400 met een duidelijke melding.
- **OpenAPI**: de spec staat in `apps/korfbal-stream-api/src/main.ts` en is te zien op `/api/docs` (Swagger UI) en `/api/openapi.json`. Hij beschrijft nog niet alle routes; documenteer een nieuwe of gewijzigde route daar, en zet hem ook in [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md).
- **Foutmeldingen** tonen nooit interne details (`middleware/error.ts`); vaste foutcodes staan in `services/apiErrorCodes.ts` en bestaan ook in de kit (synchroon houden). Een resource van een andere organisatie geeft 404.
- **Multi-tenant**: gebruik `prisma` uit `services/prisma.ts` en schrijf queries alsof er één organisatie is. Raw SQL wordt níet automatisch gefilterd: filter `"organizationId"` zelf. Code buiten een request draait in `runWithOrganization`.
- **Security**: geen CORS behalve op de feed-routes, geen omweg om de CSRF-controle, API-keys nooit in logs. Zie [security.md](docs/claude/security.md).
- **Settings** alleen via `getSetting`/`setSetting`, posities via `services/positions.ts`, vMix via de venue-bridge (`services/vmixBridge.ts`).
- **Tijden** worden in UTC opgeslagen en als Europe/Amsterdam getoond en ingevoerd (`utils/time.ts` / `lib/time.ts`). Draaiboektijden komen uit één plek: `services/laneTimes.ts`; de kit rekent ze niet zelf uit.
- **Database** alleen via migraties (`npm run prisma:migrate`), nooit met de hand aanpassen.

**Tests**
- **Integratietests eerst**: nieuw API-gedrag krijgt een integratietest op de testdatabase; een gemockte Prisma alleen voor pure logica. Flows die tijdens een uitzending belangrijk zijn krijgen een e2e-test.
- Hergebruik testdata: `createProductionScenario` (`test-scenarios.ts`), `testDb` en `inTestOrganization` (`test-helpers.ts`); nooit `new PrismaClient()`. Tests ruimen op wat ze aanmaken.
- Elke route staat in de **leak-suite** (`src/leak.int.spec.ts`), die controleert dat organisaties elkaars data niet zien; de suite faalt bij een route zonder entry. Securitytests staan in `src/security.int.spec.ts`.

**Frontend**
- Sluit aan bij de bestaande componenten en Tailwind-stijlen; LIVE moet werken op 360 px breed.
- De kit zet zelf nooit `X-Organization` en linkt niet direct naar `/api/...`.
- Verandert het gedrag of een label van een scherm, werk dan in dezelfde wijziging het hoofdstuk in `src/handleiding/` bij.

**Werkwijze**
- Lees voor een feature eerst de spec in `openspec/specs/`; nieuwe features gaan via een OpenSpec-wijziging (`openspec/changes/`).
- Gebruik de termen uit [GLOSSARY.md](GLOSSARY.md).
- Commits volgen Conventional Commits (`feat(api): …`, `fix(kit): …`, `docs: …`).
