# Glossary

Shared vocabulary for this project. Managed via the `/glossary` skill.

Consult this file before using domain terms in specs, designs, and code. If a term is missing or ambiguous, use `/glossary add <term>` to propose a definition.

---

## Organization

**Organisatie** (Organization)
A tenant of the installation, e.g. Fortuna or the KNKV. Owns all data except the global tables (Season, Club, Player, PlayerImage, Setting): productions, callsheets, crew, positions, skills, sponsors, matches, templates and settings. Chosen on the start screen ("Kies een organisatie") and stored on the device (`localStorage`, `organization` = slug); every `/api` request carries it as `X-Organization`. Identified by its `slug` in requests, but files are keyed on its id. Only active organizations are on the start screen. Not the same as a Club: an organization may be linked to one (logo fallback, own club).

**Startscherm** (start screen)
The screen with a large button (logo + name) per active Organisatie, shown before LIVE and Beheer when none is chosen, the stored one is gone or inactive, the API refuses it (401/403), or the user clicks the organization in the nav ("Wissel organisatie"). With exactly one active organization it is skipped.

**API-sleutel** (API key)
A secret of an Organisatie for devices that can't choose one: vMix data sources and triggers and scoreboard displays send it as `?key=` (or `X-Api-Key`). Opens only the feed routes, never Beheer. Shown once at creation (`sk_…`); afterwards only its prefix is visible. Can be revoked.

**Standaardset** (standard set)
The skills, positions with links, title templates and draaiboek templates with their hoofdstukken every new Organisatie gets (`applyStandardSet`). Idempotent: only adds what is missing. Fortuna's own crew and sponsors are not part of it.

**Wedstrijdbron** (match source)
Where an Organisatie's match schedule is imported from (`MatchSource`): provider (now Sportclub Vrijwilligersmanagement), address (https) and token. The token is never shown, only whether it is set; changing provider or address clears it. Managed at Beheer → Setup → Organisatie → Wedstrijdimport. A failing source is reported as a category (`SOURCE_*` code with a Dutch message and hint), never with the source's own answer.

**Zaalcompetitie** (indoor competition)
The indoor part of the korfball season (roughly November to April). Its start date is national (KNKV) and differs per season, so it is stored on the global Season (`indoorStartDate`, Beheer → Instellingen → Seizoen → Seizoenen). The match import preset **Zaalcompetitie** (`date=indoor`) imports from that date through the end of the published programme.

## Production & Show

**Production**
A single live broadcast event. Links a MatchSchedule to all resources needed to produce the show: crew, callsheets with their hoofdstukken, production events, and vMix titles. A match can exist without a production, but a production always references exactly one match.

**Active Production**
The one production with `isActive=true` within an Organisatie. Each organization has at most one active production (so two organizations can be live at the same time). All show control operations and Socket.io live state are scoped to the organization's active production. Activation is transactional — activating one production atomically deactivates the organization's others.

**Schotklok bij doelpunt**
The seconds the shot clock still showed when a goal was scored (`ShotClockGoal.shotClockSeconds`; null when unknown). Detected from the venue-bridge's score and shot clock readings during a running production, so the crew sees how early or late in the attack each goal fell. A goal that was wrongly detected is removed by a lower score or by hand.

**Segment** *(retired)*
Former name of a production's time block with its own duration and anchor, and of segment templates. Replaced by **Hoofdstuk**; don't use it for new work. Only older backups and exports still contain `segments` (read on restore), and the bezetting routes keep the path `/segments/:segmentId/...`.

**Volgorde** *(retired)*
Former ordering field of segments. A hoofdstuk's place is `orderIndex`, written with the whole structure at once (see **Hoofdstuk**).

**ProductionEvent**
A single entry in the live show timeline — a "cue" that the show caller steps through during the broadcast. Has a status (WAITING → ACTIVE → COMPLETED), an optional vMix input name for automatic triggering, and optional auto-advance. Not the same as a CallSheetItem, though items can be promoted to events via sync.

**Show Control**
The set of operations that advance the live show through its ProductionEvents: start, next, previous, and stop. Operated via the `/api/show` endpoints. Show control also drives the production clock and triggers Socket.io broadcasts.

**Time Anchor**
The single reference point for absolute time calculations within a production. One callsheet item is marked `isTimeAnchor=true` (a hoofdstuk has no anchor of its own). Its time is set to a known absolute value (e.g. match kick-off); all other items are calculated relative to it — backwards for items before the anchor, forwards for items after.

**Auto-Advance**
A flag on a ProductionEvent (`autoAdvance=true` with a `durationSec > 0`) that causes the show to automatically advance to the next event after the configured duration expires, without manual intervention. A scheduled timer is set on event activation and cancelled if the operator advances or stops manually.

**Production Time**
The server-side elapsed time (in seconds) since the show was started, incremented every second by the server's clock interval. Broadcast to all clients via Socket.io. Distinct from Scoreboard Time.

**Scoreboard Time**
The clock value received from the venue scoreboard hardware (e.g. the match clock). Injected via `POST /api/show/clock` and propagated to all clients as a separate value alongside Production Time.

---

## Season

**Season (Seizoen)**
A korfbal season, named `YYYY/YYYY+1` (e.g. "2026/2027"). Always runs from 1 July to 30 June of the next year, in Europe/Amsterdam local time. Stored in the `Season` table with a unique `startYear`. MatchSchedules and Players belong to exactly one season; Productions belong to a season through their match. Clubs, crew (Persons), sponsors and templates are not season-bound.

**Active Season (Actief seizoen)**
The season selected in Settings (`activeSeasonId` setting). Season-bound lists (productions, candidate matches, manual matches, reports, club rosters) show only this season unless a `seasonId` is passed explicitly. When unset, it falls back to the season containing today. Not to be confused with Active Production.

**Season derivation**
A match's season is always computed from its date (month ≥ July → that year starts the season, else the previous year), never chosen by hand. A missing Season row is created automatically on import.

**Roster (Selectie)**
The players and coaches of a club for one season, imported from the KNKV league site. Stored as `Player` rows with a `seasonId`; photos and raw responses are stored under `storage/seasons/<YYYY-YYYY>/`. Production-bound lookups (vMix titles, interviews) use the roster of the production's match season, not the active season.

---

## Callsheet

**CallSheet**
A named run-of-show document within a production. A production can have multiple callsheets (e.g. one per crew role or one for venue, one for livestream). Contains an ordered list of CallSheetItems.

**CallSheetItem**
A single cue entry in a callsheet. Has a title, optional cue code, timing fields (`timeStart`, `timeEnd`, `durationSec`), position assignments (which crew roles see this item), and visibility flags (`isInVenue`, `isInLivestream`). Can be promoted to a ProductionEvent via the sync operation.

**Hoofdstuk** (chapter)
A named part of a draaiboek (template or production) that groups its items in show order, e.g. "Voorbereiding" (a checklist: is everything connected), "Voorbeschouwing", "Oplopen", "Eerste helft", "Rust", "Tweede helft", "Nabeschouwing". Every item belongs to exactly one hoofdstuk. Its start, end and duration follow from its items, laid out in **Banen**, and it lasts at least its **Minimale duur** when it has one. It is a heading, not a step: the Show Caller advances per item. Carries the standard positions and the per-production bezetting that segments carried. Replaces Segment (OpenSpec change `chapters`).

**Minimale duur** (minimum duration)
The optional shortest length of a **Hoofdstuk** (`minDurationSec`, entered as mm:ss; empty = as long as its items), e.g. Rust 10:00, Eerste/Tweede helft 35:00. The next hoofdstuk starts at the later of *start + minimale duur* and the end of its items; when the items run longer the editor says *loopt m:ss langer dan de minimale duur*. Replaces the made-up 10-minute item (OpenSpec change `parallel-lanes`).

**Baan** (lane)
One of the two parallel tracks of a draaiboek: the **zaalbaan** (items with only Zaal) and the **streambaan** (items with only Stream). Between two **Samenkomstpunten** both banen start together and each lays out its own items; the next samenkomstpunt starts when the longer baan ends. Banen never cross a **Hoofdstuk**. In LIVE, Volgend follows the streambaan while the zaalbaan runs by itself (**Zaal ›** moves it on by hand); a stretch without stream items is followed with Volgend through the zaal. Shown with a green (zaal) or blue (stream) edge. Not a position or a CallSheet: a property of an item derived from its Zaal/Stream flags (OpenSpec change `parallel-lanes`).

**Samenkomstpunt** (join point)
An item where the **Banen** meet: an item with both Zaal and Stream (or neither), every time anchor, and the first item of a **Hoofdstuk**. It starts when the longer baan before it is done; pressing Volgend onto it ends a zaal item that still runs (*Zaal nog m:ss bezig*). Example: *Start tweede helft* after the rust.

---

## Crew & Roles

**Position**
A named crew seat for a production (e.g. "Commentator 1", "Camera links"). Positions are what crew members are assigned *to*. Each position optionally requires a Skill and belongs to a category (GENERAL, TECHNICAL, ENTERTAINMENT).

**Skill**
A crew capability (e.g. "Commentaar", "Camera", "Presentatie"). Skills are what Persons *have*. Positions *require* a skill. Skills have gendered name variants (`nameMale`, `nameFemale`) for display.

**Person**
A real crew member identified by name and gender. Persons are marked as present in a production (presence) and assigned to specific Positions within that production (assignment). Person data is shared across productions.

**InterviewSubject**
A specific player or coach selected by the production to appear in a vMix lower-third title for a given production. Overrides the default club roster lookup when resolving TitleDefinition names. Linked to a production, a player, and a TitleDefinition.

---

## vMix Integration

**TitleDefinition**
A named vMix data source definition that resolves to one or more person names at runtime. Can be defined globally (as a template) or per-production. Each definition has one or more TitleParts, each with a SourceType that determines how the name is resolved (from crew, team players, free text, etc.).

**TitlePart**
A single name source within a TitleDefinition. The SourceType determines resolution logic: `COMMENTARY` pulls the crew commentator, `TEAM_PLAYER` looks up a player from the match team, `FREE_TEXT` returns a fixed string, `PRESENTATION_AND_ANALIST` merges presenter and analyst names.

**vMix Input Name**
The name of an input in the vMix software project (e.g. "Sponsor Ticker", "Intro Sting"). When a ProductionEvent has a `vMixInputName` set and that input goes live, vMix calls `/api/vmix/sync/activate-event?inputName=<name>` to automatically advance the show to that event.

**Sponsor Feed**
A vMix HTTP data source endpoint that returns sponsor data formatted for a specific graphic context: ticker (`/sponsor-names`), carousel (`/sponsor-carrousel`), logo grid (`/sponsor-rows`), or slides (`/sponsor-slides`). Each feed filters sponsors by a configurable set of sponsor tiers. The slides feed gives one slide per player image that the organization has switched on (images are global, the on/off choice is per organization).

**Sponsor Tier**
The classification of a sponsor: `premium`, `goud`, `zilver`, `brons`, or `event`. Determines sort order in feeds (premium first) and which sponsors appear in which feed contexts (configured via Settings).

**DisplayName**
An optional override on a Sponsor that replaces the canonical `name` in vMix feed outputs (ticker, carousel). Does not affect the sponsor's identity or how it is referenced elsewhere in the system.
