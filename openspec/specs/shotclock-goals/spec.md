# shotclock-goals Specification

## Purpose
Remembers for every goal of a running production how many seconds the shot clock still showed, so the crew can see how early or late in the attack each goal fell. Detected from the venue-bridge's score and shot clock readings; shown by LIVE and available to vMix.

## Requirements

### Requirement: Detection
The API SHALL, per organization and only while the organization has a running production, derive goals from the `score` readings of the venue-bridge. The first score reading after a bridge connect, after a bridge disconnect or after the production starts SHALL only be a baseline. A rise of a team's score by exactly 1 SHALL be one goal for that team at the time of that reading; a rise by n > 1 SHALL be n goals, one per point, each without a shot clock value. A goal SHALL be stored 3 seconds after the score changed. A reading with 0-0 SHALL be a new baseline.

#### Scenario: First score after connecting
- **WHEN** the first score reading after a bridge connect shows 3-2
- **THEN** no goal is stored

#### Scenario: A goal
- **WHEN** the score goes from 3-2 to 4-2 during a running production
- **THEN** 3 seconds later a goal for the home team with score 4-2 is stored, with the match part and the venue clock at the moment of the goal

#### Scenario: Two points at once
- **WHEN** the score goes from 1-1 to 3-1 in one reading
- **THEN** two goals for the home team are stored (2-1 and 3-1), both with a shot clock value of null

#### Scenario: No running production
- **WHEN** the score rises while the organization has no running production
- **THEN** nothing is stored

### Requirement: Shot clock at the goal
The shot clock history of the last 10 seconds (value and time of arrival) SHALL be kept per organization. The value of a goal at time T SHALL be taken from the readings in [T-4 s, T+3 s]: the reading right before the LAST reset (a reading higher than the one before it); without a reset in that window the latest reading at or before T; without a reading null. The shot clock value SHALL therefore still be seen when the crew resets the shot clock just after the score update.

#### Scenario: Reset after the score
- **WHEN** the shot clock was reset to 25 at T-2 s (rebound), ran down to 23 at T, the score changed at T and the shot clock was reset to 25 at T+1 s
- **THEN** the goal gets shot clock value 23

#### Scenario: No reset
- **WHEN** no reset falls in the window and the latest reading at or before T is 19
- **THEN** the goal gets shot clock value 19

#### Scenario: No readings
- **WHEN** there are no shot clock readings
- **THEN** the goal is stored with a shot clock value of null

### Requirement: Correction
When a team's score goes down, the most recent goal of that team in the running production SHALL be removed, one per point down; a goal that is not stored yet is dropped first. Both scores back to 0-0 SHALL be a new baseline and SHALL NOT remove stored goals.

#### Scenario: Score corrected
- **WHEN** the score goes from 4-2 to 3-2 after the goal is stored
- **THEN** the latest goal of the home team is deleted

#### Scenario: Back to 0-0
- **WHEN** the score goes from 4-2 to 0-0
- **THEN** no goal is deleted and the next score reading starts from 0-0

### Requirement: Storage
Every goal SHALL be stored in `ShotClockGoal` with `organizationId`, `productionId` (deleted with the production), `team` (`home` or `away`), `homeScore`, `awayScore` (the score after the goal), `matchClockSeconds` (venue clock, or null), `matchPart` (the current match part), `shotClockSeconds` (or null) and `scoredAt`. After a goal is stored or removed the API SHALL emit socket event `shotclock_goals_update` to the organization with `{productionId, items, summary}`. The tracker SHALL forget its baseline and history when a bridge connects or disconnects, and when the production changes or stops; a goal pending then is not stored. The table is not part of the production export or backup: the goals are measurements of one live broadcast, not draaiboek data.

#### Scenario: Update event
- **WHEN** a goal is stored
- **THEN** the organization's clients receive `shotclock_goals_update` with the production's full goal list and summary

### Requirement: Summary
The summary SHALL give per team the number of goals and the average shot clock value over the goals that have one (one decimal, null without), and the latest goal.

#### Scenario: Average
- **WHEN** the home team has goals with values 10 and 15 and one without a value
- **THEN** the home summary has count 3 and average 12.5

### Requirement: Routes
`GET /api/production/:id/shotclock-goals` SHALL answer `{productionId, items, summary}` with the goals in order of time; `DELETE /api/production/:id/shotclock-goals/:goalId` SHALL remove a wrongly detected goal (204) and emit the update. Parameters SHALL be validated (400); a production or goal of another organization or production SHALL answer 404. `GET /api/vmix/active-production/shotclock-goals` SHALL answer one flat row with the latest goal (`latestTeam`, `latestHomeScore`, `latestAwayScore`, `latestScore`, `latestShotClockSeconds`, `latestMatchPart`) and per team `homeCount`, `awayCount`, `homeAverageShotClockSeconds`, `awayAverageShotClockSeconds`; without a production or goals the counts are 0 and the other values are empty strings. It is listed in `GET /api/vmix/endpoints`.

#### Scenario: Foreign production
- **WHEN** organization B asks for or deletes a goal of a production of organization A
- **THEN** the answer is 404 and the goal remains

#### Scenario: Empty production
- **WHEN** the active production has no goals
- **THEN** the vMix data source answers one row with counts 0 and empty values, not an error
