# Producties

Een **productie** is één uitzending van één wedstrijd: het draaiboek, de crew, de interviews, de vMix-titels en het rapport. Je beheert ze bij **Producties → Productieoverzicht**.

Het overzicht toont de producties van het **actieve seizoen**, de nieuwste bovenaan. De actieve productie heeft het groene label **Active**.

## De kolom Bezetting

De kolom **Bezetting** laat per productie zien of de **minimale bezetting** gehaald is: genoeg mensen die op het tabblad **Beschikbaarheid** als aanwezig zijn aangevinkt, met de juiste skills (1 regisseur en 3 camera's).

| Je ziet | Betekenis |
|---|---|
| groen **✓ Gehaald** | De minimale bezetting is rond. |
| oranje **✗ nog 1 camera** (of bijvoorbeeld *nog 1 regisseur en 2 camera's*) | Er is iemand aanwezig, maar deze rollen ontbreken nog. |
| grijs **Nog niemand aanwezig** | Er is nog niemand als aanwezig aangevinkt. |

- Houd de muis op het label voor de hele lijst: per rol hoeveel mensen er zijn, ook de optionele rollen (Commentaar, Presentatie, Analist). Die tellen niet mee voor *Gehaald*.
- Klik op het label om naar het tabblad **Beschikbaarheid** van die productie te gaan.
- Iemand telt maar voor één rol: een regisseur die ook camera kan, vult alleen de regie.

Op een telefoon past de tabel niet in de breedte: veeg dan over de tabel naar links om de kolommen **Bezetting** en **Acties** te zien. Een lange tekst wordt afgekort; de volledige tekst staat in de tooltip en op het tabblad **Beschikbaarheid**.

## Een productie aanmaken

1. Klik op **Nieuw**.
2. Kies bij **Kies match** de wedstrijd. De eerstvolgende wedstrijd staat al geselecteerd.
3. Klik op **Opslaan**.

De nieuwe productie krijgt meteen:

- een **livestream-start** 5 minuten voor de aanvang;
- een standaardindeling in **hoofdstukken**; die wordt vervangen door de hoofdstukken van het draaiboek dat je kiest (zie [Draaiboek-templates](/admin/handleiding/draaiboek-templates#hoofdstukken));
- een lege callsheet.

Daarna kies je op het tabblad **Draaiboek** het draaiboek (zie [Het draaiboek](/admin/handleiding/draaiboek)).

> **Ik zie mijn wedstrijd niet in de lijst.** Je ziet alleen wedstrijden uit het actieve seizoen die óf handmatig zijn toegevoegd, óf thuiswedstrijden van een team dat bij **Instellingen → Club & Teams → Productie Teams** is aangevinkt. Staat daar niets aangevinkt, dan zie je alleen handmatige wedstrijden.
>
> Een wedstrijd die al een productie heeft, staat er ook tussen; kiezen geeft dan de melding *Production already exists for this match*.

## Een productie activeren

LIVE volgt altijd de **actieve** productie. Klik bij de juiste productie op **Activeren**: in het overzicht **Producties**, bovenaan de pagina van een productie, of op de kaart bij **Eerstvolgende producties** op de startpagina van Beheer. Er is altijd maar één actieve productie: de vorige wordt automatisch uitgezet. Is er al een andere productie actief, dan vraagt de knop bovenaan een productie en op de startpagina eerst om bevestiging.

> Loopt er op dat moment een show in LIVE van een andere productie, dan wordt die gestopt. Activeer dus niet tijdens een uitzending.

## Wijzigen en verwijderen

- **Wijzig** laat je een andere wedstrijd kiezen. De rest blijft zoals het is, ook de livestream-start.
- **Verwijder** verwijdert de productie met alles wat erbij hoort: hoofdstukken, draaiboek, crew, interviews, titels en het rapport.

> **Verwijder** vraagt geen bevestiging en kan niet ongedaan worden gemaakt. Exporteer de productie eerst als je twijfelt.

## Als de wedstrijd verschuift

Wijzig je de datum of tijd van de wedstrijd (bij [Handmatige wedstrijden](/admin/handleiding/stamgegevens#handmatige-wedstrijden)), of zet een nieuwe [import](/admin/handleiding/instellingen#wedstrijden-importeren) de wedstrijd op een ander moment, dan schuift de productie mee:

- de **livestream-start** schuift evenveel op als de wedstrijd. Gaat de wedstrijd van zaterdag 19:30 naar zondag 20:00, dan gaat een livestream-start van zaterdag 19:25 naar zondag 19:55;
- de tijden in de **callsheet** en de geplande tijden van de items in LIVE schuiven ook mee.

Het overzicht toont meteen de nieuwe datum, tijd en ploegnamen. Ook over de wissel naar zomer- of wintertijd blijft de livestream-start op dezelfde afstand van de aanvang.

> Loopt de show van die productie op dat moment in LIVE, dan schuift er niets mee: alleen de wedstrijd krijgt de nieuwe tijd. Pas de livestream-start daarna zelf aan op het tabblad **Draaiboek**.

## Exporteren en importeren

- **Exporteer** downloadt de hele productie als JSON-bestand: wedstrijd, crew met skills, posities, hoofdstukken, titels, interviews, draaiboek en rapport.
- **Importeer** leest zo'n bestand weer in. Bestaat de wedstrijd al, dan gebruikt de app die; anders wordt hij aangemaakt. Personen worden op naam herkend; onbekende personen en skills worden aangemaakt.

> Heeft de wedstrijd al een productie, dan **overschrijft** de import de hoofdstukken, titels, interviews en het draaiboek van die productie.

## Binnen een productie

Klik op de wedstrijd of op **Details**. Bovenaan staan de ploegen, de knop **Open in LIVE** en de tabbladen. **Open in LIVE** werkt alleen voor de actieve productie, want LIVE toont altijd die; bij een andere productie staat daar de knop **Activeren**. De tabbladen:

| Tabblad | Waarvoor |
|---|---|
| **Draaiboek** | Livestream-start, verzamelen en opbouw, draaiboek kiezen, hoofdstukken en callsheet |
| **Beschikbaarheid** | Wie er aanwezig is, per groep (Crew en Entertainment), en of de minimale bezetting gehaald is |
| **Bezetting** | Wie welke positie heeft, voor de hele productie en per hoofdstuk |
| **vMix-titels** | De naamtitels en de interviewkeuze |
| **Rapport** | Productierapport, callsheet en tijdsanalyse |
