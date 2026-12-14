import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {type DetectedGoal, shotClockAtGoal, ShotClockGoalTracker, summarizeGoals, shotClockGoalsVmixRow} from './shotClockGoalLogic';

describe('shotClockAtGoal', () => {
  const r = (at: number, time: number) => ({at, time});

  it('takes the latest reading at or before the goal when there is no reset', () => {
    expect(shotClockAtGoal([r(0, 20), r(1000, 19), r(2000, 18), r(3500, 17)], 3000)).toBe(18);
  });

  it('takes the reading right before a reset after the goal', () => {
    expect(shotClockAtGoal([r(0, 24), r(1000, 23), r(2000, 22), r(3000, 25)], 2200)).toBe(22);
  });

  it('passes over a rebound reset before the goal in favour of the reset after the goal (rebound at T-2 s, reset at T+1 s)', () => {
    const history = [r(0, 5), r(1000, 25), r(2000, 24), r(3000, 23), r(4000, 25)];
    expect(shotClockAtGoal(history, 3000)).toBe(23);
  });

  it('uses the reset before the goal when it is the only one in the window', () => {
    expect(shotClockAtGoal([r(0, 5), r(1000, 25), r(2000, 24), r(3000, 23)], 3000)).toBe(5);
  });

  it('ignores a reset outside the window', () => {
    expect(shotClockAtGoal([r(0, 3), r(500, 25), r(9000, 20), r(10000, 19)], 10000)).toBe(19);
    expect(shotClockAtGoal([r(0, 20), r(10000, 19), r(14000, 25)], 10000)).toBe(19);
  });

  it('is null without readings, and without a reading at or before the goal', () => {
    expect(shotClockAtGoal([], 1000)).toBeNull();
    expect(shotClockAtGoal([r(2000, 10)], 1000)).toBeNull();
  });
});

describe('ShotClockGoalTracker', () => {
  let goals: DetectedGoal<string>[];
  let removed: Array<[string, number]>;
  let tracker: ShotClockGoalTracker<string>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T14:00:00Z'));
    goals = [];
    removed = [];
    tracker = new ShotClockGoalTracker<string>({onGoal: (g) => goals.push(g), onRemove: (team, count) => removed.push([team, count])});
  });
  afterEach(() => {
    tracker.reset();
    vi.useRealTimers();
  });

  const tick = (ms: number) => vi.advanceTimersByTime(ms);

  it('treats the first score as a baseline only', () => {
    tracker.score(3, 2, 'm');
    tick(5000);
    expect(goals).toEqual([]);
  });

  it('finds a goal 3 s after the score changed, with the shot clock before a reset just after the goal', () => {
    tracker.score(0, 0, 'm');
    tracker.shotClock(5);
    tick(1000);
    tracker.shotClock(25); // rebound reset at T-2 s
    tick(1000);
    tracker.shotClock(24);
    tick(1000);
    tracker.shotClock(23);
    tracker.score(1, 0, 'm1'); // T
    tick(1000);
    tracker.shotClock(25); // reset after the goal
    tick(1999);
    expect(goals).toEqual([]);
    tick(1);
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({team: 'home', homeScore: 1, awayScore: 0, shotClockSeconds: 23, meta: 'm1'});
  });

  it('takes the latest reading at the goal when the shot clock is not reset', () => {
    tracker.score(0, 0, 'm');
    tracker.shotClock(20);
    tick(1000);
    tracker.shotClock(19);
    tracker.score(0, 1, 'm');
    tick(1000);
    tracker.shotClock(18);
    tick(2000);
    expect(goals).toMatchObject([{team: 'away', homeScore: 0, awayScore: 1, shotClockSeconds: 19}]);
  });

  it('gives null without shot clock readings', () => {
    tracker.score(0, 0, 'm');
    tracker.score(1, 0, 'm');
    tick(3000);
    expect(goals).toMatchObject([{shotClockSeconds: null}]);
  });

  it('gives one goal per point for a jump of two, without a shot clock value', () => {
    tracker.score(1, 1, 'm');
    tracker.shotClock(10);
    tracker.score(3, 1, 'm');
    tick(3000);
    expect(goals.map((g) => [g.team, g.homeScore, g.awayScore, g.shotClockSeconds])).toEqual([['home', 2, 1, null], ['home', 3, 1, null]]);
  });

  it('removes stored goals of the team when the score goes down, one per point', () => {
    tracker.score(2, 1, 'm');
    tracker.score(1, 1, 'm');
    tracker.score(1, 0, 'm');
    tracker.score(0, 0, 'm');
    expect(removed).toEqual([['home', 1], ['away', 1]]);
    expect(goals).toEqual([]);
  });

  it('drops a goal that is not stored yet instead of removing a stored one', () => {
    tracker.score(0, 0, 'm');
    tracker.score(1, 0, 'm');
    tracker.score(0, 0, 'm');
    tick(5000);
    expect(removed).toEqual([]);
    expect(goals).toEqual([]);
  });

  it('takes 0-0 after a score as a new baseline, without removals', () => {
    tracker.score(4, 3, 'm');
    tracker.score(0, 0, 'm');
    expect(removed).toEqual([]);
    tracker.score(1, 0, 'm');
    tick(3000);
    expect(goals).toMatchObject([{team: 'home', homeScore: 1}]);
  });

  it('starts with a new baseline after a reset and forgets pending goals', () => {
    tracker.score(0, 0, 'm');
    tracker.score(1, 0, 'm');
    tracker.reset();
    tick(5000);
    expect(goals).toEqual([]);
    tracker.score(5, 5, 'm');
    tick(5000);
    expect(goals).toEqual([]);
  });

  it('keeps only about 10 s of shot clock history', () => {
    tracker.score(0, 0, 'm');
    tracker.shotClock(20);
    tick(1000);
    tracker.shotClock(10);
    tick(11000);
    tracker.shotClock(9);
    tracker.shotClock(25); // reset right at the goal: the reading before it is 9
    tracker.score(1, 0, 'm');
    tick(3000);
    expect(goals[0].shotClockSeconds).toBe(9);
  });
});

describe('summarizeGoals', () => {
  const goal = (id: number, team: string, h: number, a: number, shot: number | null, minute: number) =>
    ({id, team, homeScore: h, awayScore: a, matchClockSeconds: null, matchPart: 1, shotClockSeconds: shot, scoredAt: new Date(Date.UTC(2026, 10, 1, 14, minute))});

  it('counts per team, averages the known shot clock values and finds the latest goal', () => {
    const summary = summarizeGoals([goal(3, 'home', 2, 1, 12, 30), goal(1, 'home', 1, 0, 20, 10), goal(2, 'away', 1, 1, null, 20), goal(4, 'home', 3, 1, null, 40)]);
    expect(summary.home).toEqual({count: 3, averageShotClockSeconds: 16});
    expect(summary.away).toEqual({count: 1, averageShotClockSeconds: null});
    expect(summary.latest).toMatchObject({id: 4, team: 'home', scoredAt: '2026-11-01T14:40:00.000Z'});
  });

  it('is empty without goals, and gives an empty vMix row', () => {
    const summary = summarizeGoals([]);
    expect(summary).toEqual({home: {count: 0, averageShotClockSeconds: null}, away: {count: 0, averageShotClockSeconds: null}, latest: null});
    expect(shotClockGoalsVmixRow(summary)).toMatchObject({latestTeam: '', latestScore: '', latestShotClockSeconds: '', homeCount: 0, awayCount: 0, homeAverageShotClockSeconds: ''});
  });
});
