import type {VenueReading} from '@korfbal-stream-kit/venue-protocol';
import {logger} from '../utils/logger';
import {prisma} from './prisma';
import {runWithOrganization} from './organizationContext';
import {getActiveProductionId, hasLiveState, liveStateSnapshot} from './productionState';
import {emitToOrganizationId} from './socket';
import {matchPartState} from './matchParts';
import {type DetectedGoal, goalJson, type GoalSummary, type GoalJson, ShotClockGoalTracker, summarizeGoals, type Team} from './shotClockGoalLogic';

export const SHOTCLOCK_GOALS_EVENT = 'shotclock_goals_update';

export type ShotClockGoalsPayload = {productionId: number; items: GoalJson[]; summary: GoalSummary};

type Meta = {productionId: number; matchClockSeconds: number | null};
type OrganizationTracker = {tracker: ShotClockGoalTracker<Meta>; productionId: number | null; queue: Promise<void>};

const trackers = new Map<number, OrganizationTracker>();

function trackerOf(organizationId: number): OrganizationTracker {
  let entry = trackers.get(organizationId);
  if (!entry) {
    const tracker = new ShotClockGoalTracker<Meta>({
      onGoal: (goal) => enqueue(organizationId, () => saveGoal(organizationId, goal)),
      onRemove: (team, count) => enqueue(organizationId, () => removeGoals(organizationId, team, count)),
    });
    entry = {tracker, productionId: null, queue: Promise.resolve()};
    trackers.set(organizationId, entry);
  }
  return entry;
}

/** Database work per organization in order, so a correction never overtakes the goal it removes. */
function enqueue(organizationId: number, task: () => Promise<void>): void {
  const entry = trackerOf(organizationId);
  entry.queue = entry.queue.then(task).catch((err) => {
    logger.warn('Shot clock goal update failed', {error: (err as Error)?.message});
  });
}

/** The production's goals with the summary, as in the route and the socket event. */
export async function shotClockGoalsPayload(productionId: number): Promise<ShotClockGoalsPayload> {
  const rows = await prisma.shotClockGoal.findMany({where: {productionId}, orderBy: [{scoredAt: 'asc'}, {id: 'asc'}]});
  return {productionId, items: rows.map(goalJson), summary: summarizeGoals(rows)};
}

/** Tells the organization's clients the production's goals (also after a delete in the route). */
export async function emitShotClockGoals(organizationId: number, productionId: number): Promise<void> {
  emitToOrganizationId(organizationId, SHOTCLOCK_GOALS_EVENT, await shotClockGoalsPayload(productionId));
}

async function saveGoal(organizationId: number, goal: DetectedGoal<Meta>): Promise<void> {
  await runWithOrganization(organizationId, async () => {
    const {productionId, matchClockSeconds} = goal.meta;
    // The production stopped (or another one started) in the meantime: the goal is not stored
    if (!hasLiveState(organizationId) || getActiveProductionId() !== productionId) return;
    const events = await prisma.productionEvent.findMany({where: {productionId}, select: {status: true, isMatchPart: true}});
    await prisma.shotClockGoal.create({
      data: {
        productionId, team: goal.team, homeScore: goal.homeScore, awayScore: goal.awayScore, matchClockSeconds,
        matchPart: matchPartState(events).matchPart, shotClockSeconds: goal.shotClockSeconds, scoredAt: new Date(goal.scoredAt),
      },
    });
    await emitShotClockGoals(organizationId, productionId);
  });
}

async function removeGoals(organizationId: number, team: Team, count: number): Promise<void> {
  await runWithOrganization(organizationId, async () => {
    const productionId = getActiveProductionId();
    if (!productionId) return;
    const latest = await prisma.shotClockGoal.findMany({where: {productionId, team}, orderBy: [{scoredAt: 'desc'}, {id: 'desc'}], take: count, select: {id: true}});
    if (latest.length === 0) return;
    await prisma.shotClockGoal.deleteMany({where: {id: {in: latest.map((g) => g.id)}}});
    await emitShotClockGoals(organizationId, productionId);
  });
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1000;

/** Feeds an ok `score` or `shotclock` reading to the tracker; other devices are ignored. Never throws. */
export function trackShotClockGoals(organizationId: number, reading: VenueReading): void {
  if (!reading.ok || (reading.device !== 'score' && reading.device !== 'shotclock')) return;
  try {
    const entry = trackerOf(organizationId);
    const productionId = hasLiveState(organizationId) ? runWithOrganization(organizationId, () => getActiveProductionId()) : null;
    // Only while a production runs; a start or another production begins with a new baseline
    if (productionId !== entry.productionId) {
      entry.tracker.reset();
      entry.productionId = productionId;
    }
    if (!productionId) return;

    const first = Array.isArray(reading.data) ? (reading.data[0] as Record<string, unknown> | undefined) : undefined;
    if (!first || typeof first !== 'object') return;
    if (reading.device === 'shotclock') {
      if (typeof first.time === 'number' && Number.isFinite(first.time)) entry.tracker.shotClock(first.time);
    } else if (isCount(first.home) && isCount(first.away)) {
      const matchClockSeconds = runWithOrganization(organizationId, () => liveStateSnapshot().clocks.scoreboardTime);
      entry.tracker.score(first.home, first.away, {productionId, matchClockSeconds});
    }
  } catch (err) {
    logger.debug('Shot clock goal tracking failed', {error: (err as Error)?.message});
  }
}

/** Forgets the organization's baseline, history and pending goals (bridge connect/disconnect). */
export function resetShotClockGoals(organizationId: number): void {
  const entry = trackers.get(organizationId);
  if (!entry) return;
  entry.tracker.reset();
  entry.productionId = null;
}

/** Forgets everything (tests). */
export function clearShotClockGoals(): void {
  for (const entry of trackers.values()) entry.tracker.reset();
  trackers.clear();
}

/** Resolves when the database work queued so far is done (tests). */
export async function settleShotClockGoals(organizationId: number): Promise<void> {
  const entry = trackers.get(organizationId);
  if (entry) await entry.queue;
}
