import {createUrl, extractError} from './api';
import {labels} from '../config/scoreboardLabels';

export type ShotClockGoalTeam = 'home' | 'away';

/** One goal with the seconds the shot clock still showed (openspec shotclock-goals) */
export interface ShotClockGoal {
  id: number;
  team: ShotClockGoalTeam;
  homeScore: number;
  awayScore: number;
  matchClockSeconds: number | null;
  matchPart: number | null;
  shotClockSeconds: number | null;
  scoredAt: string;
}

export interface ShotClockTeamSummary {
  count: number;
  averageShotClockSeconds: number | null;
}

export interface ShotClockGoalsPayload {
  productionId: number;
  items: ShotClockGoal[];
  summary: { home: ShotClockTeamSummary; away: ShotClockTeamSummary; latest: ShotClockGoal | null };
}

/** Socket event with the same payload as the GET, after a goal was added or removed */
export const SHOTCLOCK_GOALS_EVENT = 'shotclock_goals_update';

export async function fetchShotClockGoals(productionId: number): Promise<ShotClockGoalsPayload> {
  const res = await fetch(createUrl(`/api/production/${productionId}/shotclock-goals`).toString());
  if (!res.ok) throw new Error(await extractError(res));
  return res.json();
}

export async function deleteShotClockGoal(productionId: number, goalId: number): Promise<void> {
  const res = await fetch(createUrl(`/api/production/${productionId}/shotclock-goals/${goalId}`).toString(), {method: 'DELETE'});
  if (!res.ok) throw new Error(await extractError(res));
}

/** Seconds with a Dutch decimal comma and at most one decimal: "12,5 s"; "–" without a value */
export function formatShotClockSeconds(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '–';
  return `${value.toLocaleString('nl-NL', {maximumFractionDigits: 1})} s`;
}

/** The match clock as MM:SS; "–" without a value */
export function formatMatchClock(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '–';
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** The match part like the scoreboard labels it ("1st half"); "deel N" for any other part */
export function matchPartLabel(part: number | null | undefined): string {
  if (part == null) return '';
  return part === 1 ? labels.firstHalf : part === 2 ? labels.secondHalf : `deel ${part}`;
}
