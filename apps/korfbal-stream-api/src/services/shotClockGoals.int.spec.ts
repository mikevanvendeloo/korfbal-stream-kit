import request from 'supertest';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import app from '../main';
import {createProductionScenario, type ProductionScenario} from '../../test-scenarios';
import {inTestOrganization, testDb as prisma, testOrganizationId} from '../../test-helpers';
import {runWithOrganization} from './organizationContext';
import * as liveState from './productionState';
import {bridgeConnected, clearVenueData, recordReading} from './venueData';
import {SHOTCLOCK_GOALS_EVENT, settleShotClockGoals} from './shotClockGoals';

vi.mock('./socket', async (importOriginal) => ({...(await importOriginal<typeof import('./socket')>()), emitToOrganizationId: vi.fn()}));
import {emitToOrganizationId} from './socket';

const runDb = process.env.REQUIRE_DB === 'true';

const reading = (device: 'score' | 'shotclock' | 'clock', data: unknown[]) => ({device, ok: true as const, data, readAt: new Date().toISOString()});
const score = (home: number, away: number) => reading('score', [{home, away}]);
const shot = (time: number) => reading('shotclock', [{status: 'running', time}]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.runIf(runDb)('shot clock at goals (integration)', () => {
  let orgId: number;
  let show: ProductionScenario | null = null;

  const pid = () => (show as ProductionScenario).productionId;
  const feed = (r: ReturnType<typeof reading>) => recordReading(orgId, r as never);
  const goals = () => inTestOrganization(() => prisma.shotClockGoal.findMany({where: {productionId: pid()}, orderBy: {id: 'asc'}}));
  /** Waits until the goals (3 s after the score changed) are stored */
  const waitForGoals = async (count: number) => {
    await vi.waitFor(async () => expect(await goals()).toHaveLength(count), {timeout: 8000, interval: 100});
    await settleShotClockGoals(orgId);
  };

  beforeEach(async () => {
    orgId = await testOrganizationId();
    vi.mocked(emitToOrganizationId).mockClear();
    show = await createProductionScenario(prisma, {
      active: true,
      items: [{title: 'Schotklok voor'}, {title: 'Schotklok eerste helft', isMatchPart: true, status: 'ACTIVE'}, {title: 'Schotklok tweede helft', isMatchPart: true}],
    });
    await runWithOrganization(orgId, liveState.restoreLiveState);
    bridgeConnected(orgId);
  });

  afterEach(async () => {
    clearVenueData();
    liveState.discardLiveState(orgId);
    await show?.cleanup();
    show = null;
  });

  it('stores a goal with the shot clock before a reset right after it, the match part and the venue clock', async () => {
    feed(reading('clock', ['15', '34']));
    feed(score(0, 0));
    feed(shot(24));
    await sleep(50);
    feed(shot(23));
    feed(score(1, 0));
    await sleep(300);
    feed(shot(25)); // reset after the score update
    await waitForGoals(1);

    const [goal] = await goals();
    expect(goal).toMatchObject({team: 'home', homeScore: 1, awayScore: 0, shotClockSeconds: 23, matchPart: 1, matchClockSeconds: 934});
    const update = vi.mocked(emitToOrganizationId).mock.calls.filter((c) => c[1] === SHOTCLOCK_GOALS_EVENT).at(-1);
    expect(update?.[0]).toBe(orgId);
    expect(update?.[2]).toMatchObject({productionId: pid(), items: [{id: goal.id, team: 'home', shotClockSeconds: 23}], summary: {home: {count: 1, averageShotClockSeconds: 23}, away: {count: 0}}});
  });

  it('stores nothing for the first score, and nothing without a running production', async () => {
    feed(score(4, 3));
    await sleep(3300);
    expect(await goals()).toHaveLength(0);

    liveState.discardLiveState(orgId);
    feed(score(5, 3));
    feed(score(6, 3));
    await sleep(3300);
    expect(await goals()).toHaveLength(0);
  });

  it('gives a jump of two two goals without a shot clock value, and a correction down removes the latest goal of the team', async () => {
    feed(score(0, 0));
    feed(shot(10));
    feed(score(0, 2));
    await waitForGoals(2);
    expect((await goals()).map((g) => [g.team, g.awayScore, g.shotClockSeconds])).toEqual([['away', 1, null], ['away', 2, null]]);

    feed(score(0, 1));
    await vi.waitFor(async () => expect(await goals()).toHaveLength(1));
    expect((await goals())[0]).toMatchObject({team: 'away', awayScore: 1});
    expect(vi.mocked(emitToOrganizationId).mock.calls.filter((c) => c[1] === SHOTCLOCK_GOALS_EVENT).at(-1)?.[2]).toMatchObject({items: [{awayScore: 1}]});
  });

  it('serves the goals and the summary, and removes a wrongly detected goal', async () => {
    const base = {productionId: pid(), matchPart: 1, matchClockSeconds: null};
    await inTestOrganization(async () => {
      await prisma.shotClockGoal.create({data: {...base, team: 'home', homeScore: 1, awayScore: 0, shotClockSeconds: 10, scoredAt: new Date('2026-11-01T14:10:00Z')}});
      await prisma.shotClockGoal.create({data: {...base, team: 'away', homeScore: 1, awayScore: 1, shotClockSeconds: null, scoredAt: new Date('2026-11-01T14:20:00Z')}});
      await prisma.shotClockGoal.create({data: {...base, team: 'home', homeScore: 2, awayScore: 1, shotClockSeconds: 15, scoredAt: new Date('2026-11-01T14:30:00Z')}});
    });
    const res = await request(app).get(`/api/production/${pid()}/shotclock-goals`);
    expect(res.status).toBe(200);
    expect(res.body.productionId).toBe(pid());
    expect(res.body.items.map((g: {team: string}) => g.team)).toEqual(['home', 'away', 'home']);
    expect(res.body.items[0]).toEqual({id: expect.any(Number), team: 'home', homeScore: 1, awayScore: 0, matchClockSeconds: null, matchPart: 1, shotClockSeconds: 10, scoredAt: '2026-11-01T14:10:00.000Z'});
    expect(res.body.summary).toMatchObject({home: {count: 2, averageShotClockSeconds: 12.5}, away: {count: 1, averageShotClockSeconds: null}, latest: {team: 'home', homeScore: 2, shotClockSeconds: 15}});

    const vmix = await request(app).get('/api/vmix/active-production/shotclock-goals');
    expect(vmix.status).toBe(200);
    expect(vmix.body).toEqual([{
      latestTeam: 'home', latestHomeScore: '2', latestAwayScore: '1', latestScore: '2 - 1', latestShotClockSeconds: '15', latestMatchPart: '1',
      homeCount: 2, awayCount: 1, homeAverageShotClockSeconds: '12.5', awayAverageShotClockSeconds: '',
    }]);

    const middle = res.body.items[1].id;
    expect((await request(app).delete(`/api/production/${pid()}/shotclock-goals/${middle}`)).status).toBe(204);
    expect((await request(app).delete(`/api/production/${pid()}/shotclock-goals/${middle}`)).status).toBe(404);
    expect(vi.mocked(emitToOrganizationId).mock.calls.filter((c) => c[1] === SHOTCLOCK_GOALS_EVENT).at(-1)?.[2]).toMatchObject({summary: {away: {count: 0}}});
    expect((await request(app).get(`/api/production/${pid()}/shotclock-goals`)).body.items).toHaveLength(2);
  });

  it('answers 404 for an unknown production and 400 for a bad id; an empty production gives an empty vMix row', async () => {
    expect((await request(app).get('/api/production/999999999/shotclock-goals')).status).toBe(404);
    expect((await request(app).get('/api/production/abc/shotclock-goals')).status).toBe(400);
    expect((await request(app).delete(`/api/production/${pid()}/shotclock-goals/abc`)).status).toBe(400);
    expect((await request(app).get(`/api/production/${pid()}/shotclock-goals`)).body)
      .toEqual({productionId: pid(), items: [], summary: {home: {count: 0, averageShotClockSeconds: null}, away: {count: 0, averageShotClockSeconds: null}, latest: null}});
    const vmix = await request(app).get('/api/vmix/active-production/shotclock-goals');
    expect(vmix.body[0]).toMatchObject({latestTeam: '', latestScore: '', latestShotClockSeconds: '', homeCount: 0, awayCount: 0});
  });
});
