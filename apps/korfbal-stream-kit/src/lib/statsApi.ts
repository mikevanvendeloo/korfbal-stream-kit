import {createUrl, extractError} from './api';

export type StatsTeamChoice = {value: string; from: 'production' | 'default'};

/** What the venue-bridge needs to read the statistics PC (the API validates it; a refused value comes back as a 400 message) */
export type MatchStatsConfig = {
  pageUrl: string | null;
  mdbPath: string | null;
  mdbEnabled: boolean;
  shareHost: string | null;
  keepCopy: boolean;
};

/** null = not configured, so not tested */
export type StatsCheck = {ok: boolean; ms: number | null} | null;
/** bridge: the bridge itself; the rest is the bridge's own test and only there when the bridge is online */
export type StatsConnection = {
  bridge: {ok: boolean; ms: number | null};
  team?: StatsTeamChoice | null;
  host?: string | null;
  network?: StatsCheck;
  /** 'disabled': the database is switched off on the bridge */
  database?: 'disabled' | StatsCheck;
  page?: StatsCheck;
};

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(createUrl(path));
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export const fetchStatsConnection = () => getJson<StatsConnection>('/api/stats/status');
export const getMatchStatsConfig = () => getJson<MatchStatsConfig>('/api/settings/match-stats');

export async function setMatchStatsConfig(config: MatchStatsConfig): Promise<MatchStatsConfig> {
  const res = await fetch(createUrl('/api/settings/match-stats'), {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

/** The season from the matches the API keeps (GET /api/stats/season); also without the bridge. */
export type SeasonTurnovers = {steal: number; balOver: number; schotklok: number; onnodigeFout: number; total: number};
export type SeasonTeamTotals = {
  matches: number; goals: number; attempts: number; goalPct: number | null;
  attacks: number; withGoal: number; attackGoalPct: number | null; withoutAttempt: number;
  attemptsPerAttack: number | null; byAttempts: number[]; turnovers: SeasonTurnovers;
};
export type SeasonVak = {vak: 1 | 2; attacks: number; withGoal: number; withoutAttempt: number; turnovers: number};
export type SeasonMatch = {
  table: string; date: string; ownTeam: string | null; opponent: string | null; score: {own: number; opponent: number};
  attacks: number; withoutAttempt: number; attemptsPerAttack: number | null; attackGoalPct: number | null; turnovers: number;
  vakken: SeasonVak[]; syncedAt: string;
};
export type SeasonTopScorer = {rank: number; name: string; goals: number; attempts: number; goalPct: number | null; matches: number; strafworpGoals: number};
export type SeasonOverview = {
  season: {id: number; name: string; from: string};
  team: number;
  database: 'ok' | 'unavailable' | 'offline';
  lastSyncAt: string | null;
  teams: number[];
  matches: SeasonMatch[];
  topScorers: SeasonTopScorer[];
  totals: {own: SeasonTeamTotals; opponent: SeasonTeamTotals};
};
export const fetchSeason = () => getJson<SeasonOverview>('/api/stats/season');

/** "Nu bijwerken": the API reads the statistics database(s) now; per team the state and the matches stored. */
export type SeasonSyncResult = {team: number; database: 'ok' | 'unavailable' | 'offline'; at: string; stored: number};
export async function syncSeason(team?: number): Promise<SeasonSyncResult[]> {
  const res = await fetch(createUrl(`/api/stats/season/sync${team ? `?team=${team}` : ''}`), {method: 'POST'});
  if (!res.ok) throw new Error(await extractError(res));
  return (await res.json()).results;
}
