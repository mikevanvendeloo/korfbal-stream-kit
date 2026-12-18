# Analyse

**Analyse** laat zien wat er in de wedstrijd gebeurt, vooral voor de analist in de rust. Waar **Statistieken** de totalen toont, zie je hier wanneer een ploeg wegzakte, welk vak het lastig heeft, welke duels verloren gaan en waar de schoten vandaan komen.

Deze pagina staat in de *venue-bridge* (in LIVE: **Overig → Statistieken (venue-bridge)**, daarna **Analyse** bovenaan; of `http://<bridge>:3340/analyse`), niet in LIVE zelf. Het team is het team van de actieve productie; met de keuzelijst **Team** bovenaan kijk je tijdelijk naar een ander team (zie het hoofdstuk Statistieken). De cijfers komen uit het statistiekenbestand (de Access-database) op de statistiek-pc, van de wedstrijd waar nu het laatst in is geturfd. De live statistiekenpagina heeft geen tijden en geen duels. Zonder database staat er daarom **De analyse heeft het statistiekenbestand nodig**. De pagina ververst zichzelf elke 15 seconden.

Thuis is altijd de eigen ploeg (geel), uit de tegenstander (rood).

## Tijden

De tijden komen van de klok van de statistiek-pc en tellen per helft: `20:17` is in de eerste helft, `2e 2:17` in de tweede. Die klok loopt langer door dan de zuivere speeltijd van het scorebord (25 minuten per helft), omdat niet elke onderbreking wordt stilgezet. Gebruik de tijden daarom om te zien *wanneer* iets gebeurde en hoe lang iets duurde, niet om ze met het scorebord te vergelijken.

## Verloop

- De **stand** en de helft waarin de wedstrijd zit.
- Een **lijn van de stand** van beide ploegen over de wedstrijd; de stippellijn is de rust.
- **Runs**: drie of meer doelpunten op rij van één ploeg, met de tijd en de stand ervoor en erna. Bijvoorbeeld *4–0 Fortuna, 0:46–4:22, 0-0 → 4-0*.
- **Langste periode zonder doelpunt** per ploeg: vanaf de start, tussen twee doelpunten of vanaf het laatste doelpunt tot nu.

## Per vak

Vak 1 is het vak dat de wedstrijd in de aanval begon, vak 2 het vak dat in de verdediging begon. Een invaller hoort bij het vak van de speler die hij vervangt. Onder **Vak 1** en **Vak 2** staan de spelers die er gespeeld hebben.

Per vak twee kolommen: de **aanval** van dat vak en de **verdediging** van dat vak tegen de aanval van de tegenstander. Per kolom:

- **Aanvallen**: het aantal balbezittingen. Een balbezit loopt tot de bal naar het andere vak gaat.
- **Met doelpunt**: de aanvallen die met een doelpunt eindigden, met het percentage.
- **Schoten per aanval**.
- **Balverlies**: de aanvallen zonder doelpunt.
- **Rebounds gewonnen**: van de aanvallende ploeg, van alle rebounds in die aanvallen.

Onder **Hele ploeg** staan dezelfde cijfers voor beide ploegen. Een aanval waarin geen speler voorkomt telt alleen bij de ploeg; dan staat eronder hoeveel aanvallen geen bekend vak hebben.

## Duels

Per eigen speler en zijn directe tegenstander:

- **Voor**: gescoord/pogingen van de eigen speler.
- **Tegen**: gescoord/pogingen van de directe tegenstander op deze speler.

Groen betekent dat de eigen speler het duel wint (meer doelpunten voor dan tegen), rood dat hij het verliest. Na een wissel begint een nieuw duel.

## Schotkaart en balverlies

- **Per zone**: van de gekozen ploeg per soort schot (afstand, halve afstand, kort, doorloop) en plek (voor, achter, links, rechts) het aantal doelpunten en pogingen. De grijze balk is het aantal pogingen, het groene deel de doelpunten. *Midden* is een schot zonder richting; *onbekend* een schot waarvan de omschrijving niet te lezen was.
- **Per schottype**: beide ploegen naast elkaar, ook vrije ballen en strafworpen.
- **Balverlies per soort**: steal, bal over, schotklok en onnodige fout, voor de ploeg die de bal verloor.

## Per helft

De kaarten **Per vak**, **Duels** en **Balverlies per soort** hebben de knoppen **Totaal**, **1e helft** en **2e helft**. Zo vergelijk je in de rust en aan het eind de twee helften. Tijdens de eerste helft is **2e helft** uitgeschakeld.

## Als het niet werkt

- De pagina opent niet: de venue-bridge in de zaal draait niet. Zie het hoofdstuk Statistieken.
- **De analyse heeft het statistiekenbestand nodig**: de database staat uit, de share is niet bereikbaar, of er is nog niets geturfd. **Statistieken** werkt dan nog wel met de live pagina.
