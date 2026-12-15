# Statistieken via de venue-bridge (statistiek-pc 10.12.5.8)

## Situatie

| | |
|---|---|
| Statistiek-pc | `10.12.5.8`, gast-toegang via SMB, geen wachtwoord |
| Shares | `F2`, `A1`, `KL2122`, `KL2223` |
| Database in F2 | `WEDSTRIJDEN.mdb`, direct in de root van de share |
| Pagina in F2 | `html/index.html` |

F2 is zelf al een teammap. Het pad van de database heeft dus **geen** `{team}`.

> **Let op:** `WEDSTRIJDEN.mdb` in F2 is voor het laatst gewijzigd op 23 juni 2024 (seizoen 23/24, 26 wedstrijden).
> Staan de wedstrijden van dit seizoen niet in F2, kijk dan in een andere share: `A1` heeft een `WEDSTRIJDEN.mdb` van april 2025.

## Stap 1: de oude bridge stoppen

Op poort 3340 draait nog de oude container `korfbal-dev-statistics-bridge-1`, met de database uit. Zolang die draait, kan de venue-bridge niet starten.

```bash
docker stop korfbal-dev-statistics-bridge-1
docker rm korfbal-dev-statistics-bridge-1   # optioneel, als hij niet meer nodig is
```

## Stap 2: de API starten

```bash
npm run db:up
npm run api:dev     # of: npm run dev (API + Kit)
```

## Stap 3: de share mounten (Mac)

```bash
distribution/scripts/mount-share-mac.sh 10.12.5.8 F2 ~/stats-F2
ls ~/stats-F2/WEDSTRIJDEN.mdb ~/stats-F2/html/index.html
```

Loskoppelen: `distribution/scripts/mount-share-mac.sh --unmount ~/stats-F2`

## Stap 4: env-bestand voor de bridge

Maak een API-sleutel in de Kit bij **Beheer > Organisatie-instellingen > API-sleutels** (bijvoorbeeld "venue-bridge dev").

Zet daarna in `distribution/venue-bridge.env`. Dit bestand niet inchecken.

```env
API_URL=
API_KEY=<de sleutel>
BRIDGE_NAME=Zaal Fortuna
BRIDGE_PAGE_URL=
LOG_LEVEL=info
STATS_SOURCE_DIR=/Users/mike/stats-F2
```

Laat je `API_URL` leeg, dan gebruikt de bridge de dev-API op het Docker-netwerk. Draait de API met `npm run api:dev` op de Mac zelf, gebruik dan `API_URL=http://host.docker.internal:3333`.

**Alternatief zonder mount op de Mac (variant `cifs`).** Dan mount de container de share zelf, met deze regel in het env-bestand:

```env
STATS_CIFS_DEVICE=//10.12.5.8/F2
```

Nadeel: staat de pc uit, dan start de bridge niet.

## Stap 5: de venue-bridge starten

Vanuit `distribution/`:

```bash
VENUE_BRIDGE_ENV_FILE=venue-bridge.env scripts/venue-bridge-start.sh mac     # of: ... cifs
curl http://localhost:3340/health
```

## Stap 6: de instellingen in de Kit

Ga naar **Beheer > Instellingen > Venue > Statistieken**:

| Veld | Waarde |
|---|---|
| Statistiekenpagina | `html/index.html` |
| Pad van de database | `WEDSTRIJDEN.mdb` |
| Adres van de statistiek-pc | `10.12.5.8` |
| Database gebruiken | aan |
| Lokale kopie van de database bewaren | aan |

Klik op **Statistieken opslaan**. De verbindingsstatus onder het formulier hoort netwerk, database en pagina groen te tonen.

## Controle

- `http://localhost:3340`: de pagina van de bridge, met verbinding en bron.
- De statistiekenpagina in de Kit: de lijst met wedstrijden komt uit de database (bron "share"), niet alleen "live" (bron "page").

## Bekende aandachtspunten

- **Traag netwerk naar de pc.** Een verbinding met SMB-poort 445 duurde 0,5 tot 2,2 s, terwijl de bridge maar 2 s wacht. Bij een time-out slaat de bridge de share een tijd over en antwoordt hij uit de lokale kopie. Gebeurt dat in de zaal vaak, verhoog dan `CONNECT_TIMEOUT_MS` in `apps/venue-bridge/src/services/smbReach.ts`, bijvoorbeeld naar 4000.
- **Leesactie die blijft hangen.** Eén keer duurde het lezen van het bestand 218 s, en daarna viel de mount weg. De bridge stopt elke leesactie na 3 s en valt dan terug op de lokale kopie. Mount bij problemen opnieuw (stap 3).
- **Aanvallen.** Pagina en database geven dezelfde score (21–18 bij Fortuna – PKC), maar een ander aantal aanvallen (59 op de pagina, 38 uit de database). Dit is nog niet uitgezocht.
