/**
 * Pure logic of "schotklok bij doelpunt" (openspec shotclock-goals): turns the shot clock and score readings
 * of the venue-bridge into goals with the seconds the shot clock still showed. No database or socket here:
 * the tracker only calls its handlers, so it is testable with fake timers (shotClockGoalLogic.spec.ts).
 */

export type Team = 'home' | 'away';

/** The shot clock history that is kept (ms), and the window around a goal that is looked at. */
export const HISTORY_MS = 10_000;
export const WINDOW_BEFORE_MS = 4_000;
/** A goal is final this long after the score changed: the crew resets the shot clock just after it. */
export const WINDOW_AFTER_MS = 3_000;

export type ShotReading = {time: number; at: number};

/**
 * The seconds the shot clock still showed at a goal at `goalAt`. Looks at the readings in
 * [goalAt - 4 s, goalAt + 3 s] for the LAST reset (a reading higher than the one before it): the value is
 * the reading right before it (a rebound reset before the goal is passed over by the reset after the goal).
 * No reset: the latest reading at or before the goal. No usable reading: null.
 */
export function shotClockAtGoal(history: ShotReading[], goalAt: number): number | null {
  let resetIndex = -1;
  for (let i = 1; i < history.length; i++) {
    const at = history[i].at;
    if (at >= goalAt - WINDOW_BEFORE_MS && at <= goalAt + WINDOW_AFTER_MS && history[i].time > history[i - 1].time) resetIndex = i;
  }
  if (resetIndex > 0) return history[resetIndex - 1].time;
  let latest: ShotReading | null = null;
  for (const reading of history) if (reading.at <= goalAt) latest = reading;
  return latest ? latest.time : null;
}

export type DetectedGoal<M> = {
  team: Team;
  /** The score after this goal */
  homeScore: number;
  awayScore: number;
  shotClockSeconds: number | null;
  scoredAt: number;
  meta: M;
};

export type TrackerHandlers<M> = {
  onGoal: (goal: DetectedGoal<M>) => void;
  /** The score went down: remove the most recent goal(s) of the team that are already stored. */
  onRemove: (team: Team, count: number) => void;
};

type Pending<M> = {team: Team; homeScore: number; awayScore: number; at: number; single: boolean; meta: M; timer: NodeJS.Timeout};

/** The state of one organization. */
export class ShotClockGoalTracker<M> {
  private history: ShotReading[] = [];
  private last: {home: number; away: number} | null = null;
  private pending: Pending<M>[] = [];

  constructor(private readonly handlers: TrackerHandlers<M>) {}

  /** A shot clock reading (seconds remaining, counting down). */
  shotClock(time: number, at = Date.now()): void {
    this.history.push({time, at});
    const cutoff = at - HISTORY_MS;
    while (this.history.length > 0 && this.history[0].at < cutoff) this.history.shift();
  }

  /** A score reading. The first one after a reset is only the baseline. */
  score(home: number, away: number, meta: M, at = Date.now()): void {
    const previous = this.last;
    this.last = {home, away};
    if (!previous) return;
    if (home === 0 && away === 0) {
      // Back to 0-0: a new baseline. Stored goals stay; a goal still pending was corrected within seconds.
      for (const goal of this.pending) clearTimeout(goal.timer);
      this.pending = [];
      return;
    }

    for (const team of ['home', 'away'] as const) {
      const down = previous[team] - (team === 'home' ? home : away);
      if (down > 0) this.remove(team, down);
    }
    // Goals one point at a time, so that a jump of two gives two goals (the shot clock of those is unknown)
    const current = {...previous};
    for (const team of ['home', 'away'] as const) {
      const target = team === 'home' ? home : away;
      const up = target - previous[team];
      for (let i = 0; i < up; i++) {
        current[team] += 1;
        this.addPending({team, homeScore: current.home, awayScore: current.away, at, single: up === 1, meta});
      }
    }
  }

  /** Forgets baseline, history and pending goals (bridge connect/disconnect, production start/stop). */
  reset(): void {
    this.history = [];
    this.last = null;
    for (const goal of this.pending) clearTimeout(goal.timer);
    this.pending = [];
  }

  private addPending(goal: Omit<Pending<M>, 'timer'>): void {
    const entry: Pending<M> = {...goal, timer: setTimeout(() => this.finalize(entry), WINDOW_AFTER_MS)};
    entry.timer.unref?.();
    this.pending.push(entry);
  }

  private finalize(entry: Pending<M>): void {
    this.pending = this.pending.filter((p) => p !== entry);
    this.handlers.onGoal({
      team: entry.team, homeScore: entry.homeScore, awayScore: entry.awayScore, scoredAt: entry.at, meta: entry.meta,
      shotClockSeconds: entry.single ? shotClockAtGoal(this.history, entry.at) : null,
    });
  }

  private remove(team: Team, count: number): void {
    let left = count;
    // A goal that is not stored yet is simply dropped, the latest first
    for (let i = this.pending.length - 1; i >= 0 && left > 0; i--) {
      if (this.pending[i].team !== team) continue;
      clearTimeout(this.pending[i].timer);
      this.pending.splice(i, 1);
      left--;
    }
    if (left > 0) this.handlers.onRemove(team, left);
  }
}

export type GoalRow = {
  id: number;
  team: string;
  homeScore: number;
  awayScore: number;
  matchClockSeconds: number | null;
  matchPart: number | null;
  shotClockSeconds: number | null;
  scoredAt: Date;
};

export type GoalJson = Omit<GoalRow, 'scoredAt'> & {scoredAt: string};

export type TeamSummary = {count: number; averageShotClockSeconds: number | null};
export type GoalSummary = {home: TeamSummary; away: TeamSummary; latest: GoalJson | null};

export function goalJson(row: GoalRow): GoalJson {
  const {id, team, homeScore, awayScore, matchClockSeconds, matchPart, shotClockSeconds, scoredAt} = row;
  return {id, team, homeScore, awayScore, matchClockSeconds, matchPart, shotClockSeconds, scoredAt: scoredAt.toISOString()};
}

/** Goals per team, the average shot clock over the goals that have a value (one decimal) and the latest goal. */
export function summarizeGoals(rows: GoalRow[]): GoalSummary {
  const sorted = [...rows].sort((a, b) => a.scoredAt.getTime() - b.scoredAt.getTime() || a.id - b.id);
  const of = (team: Team): TeamSummary => {
    const goals = sorted.filter((g) => g.team === team);
    const values = goals.map((g) => g.shotClockSeconds).filter((v): v is number => v !== null);
    const average = values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
    return {count: goals.length, averageShotClockSeconds: average};
  };
  const latest = sorted[sorted.length - 1];
  return {home: of('home'), away: of('away'), latest: latest ? goalJson(latest) : null};
}

/**
 * The flat row a vMix data source needs: the latest goal and per-team averages and counts. Everything is a
 * string (an empty one when unknown); an empty production gives zero counts and empty values.
 */
export function shotClockGoalsVmixRow(summary: GoalSummary): Record<string, string | number> {
  const text = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value));
  const latest = summary.latest;
  return {
    latestTeam: latest?.team ?? '',
    latestHomeScore: text(latest?.homeScore),
    latestAwayScore: text(latest?.awayScore),
    latestScore: latest ? `${latest.homeScore} - ${latest.awayScore}` : '',
    latestShotClockSeconds: text(latest?.shotClockSeconds),
    latestMatchPart: text(latest?.matchPart),
    homeCount: summary.home.count,
    awayCount: summary.away.count,
    homeAverageShotClockSeconds: text(summary.home.averageShotClockSeconds),
    awayAverageShotClockSeconds: text(summary.away.averageShotClockSeconds),
  };
}
