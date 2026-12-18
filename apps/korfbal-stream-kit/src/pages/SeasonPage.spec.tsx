import {describe, expect, it} from 'vitest';
import {fireEvent, screen, within} from '@testing-library/react';
import SeasonPage from './SeasonPage';
import {mockApi, renderPage} from '../test/organizations';

const totals = (attacks: number) => ({
  matches: 2, goals: 40, attempts: 230, goalPct: 17, attacks, withGoal: 40, attackGoalPct: 31, withoutAttempt: 17,
  attemptsPerAttack: 1.81, byAttempts: [17, 48, 32, 16, 7, 7], turnovers: {steal: 6, balOver: 10, schotklok: 1, onnodigeFout: 4, total: 21},
});

const SEASON = {
  season: {id: 3, name: '2026-2027', from: '2026-07-01'}, team: 1, teams: [1, 2], database: 'offline', lastSyncAt: '2026-11-19T19:00:00.000Z',
  matches: [
    {table: 'Fortuna KZ_31_10_2026', date: '2026-10-31', ownTeam: 'Fortuna/Ruitenheer', opponent: 'KZ/Keukensale.com', score: {own: 17, opponent: 12}, attacks: 54, withoutAttempt: 7,
      attemptsPerAttack: 1.76, attackGoalPct: 31, turnovers: 12, syncedAt: '2026-11-19T19:00:00.000Z',
      vakken: [{vak: 1, attacks: 32, withGoal: 8, withoutAttempt: 5, turnovers: 24}, {vak: 2, attacks: 22, withGoal: 9, withoutAttempt: 2, turnovers: 13}]},
    {table: 'Fortuna DOS46_24_10_2026', date: '2026-10-24', ownTeam: 'Fortuna/Ruitenheer', opponent: 'DOS 46/VDK Groep', score: {own: 23, opponent: 15}, attacks: 73, withoutAttempt: 10,
      attemptsPerAttack: 1.85, attackGoalPct: 32, turnovers: 12, vakken: [], syncedAt: '2026-11-19T19:00:00.000Z'},
  ],
  topScorers: [{rank: 1, name: 'Nik van der Steen', goals: 8, attempts: 57, goalPct: 14, matches: 2, strafworpGoals: 1}],
  totals: {own: totals(127), opponent: totals(126)},
};

describe('SeasonPage', () => {
  it('shows the season from the kept matches, also with the bridge offline', async () => {
    mockApi((call) => (call.path === '/api/stats/season' ? SEASON : {}));
    renderPage(<SeasonPage/>);
    expect(await screen.findByRole('heading', {name: 'Seizoen'})).toBeTruthy();
    expect(await screen.findByText('Gebaseerd op 2 wedstrijden')).toBeTruthy();
    expect(screen.getByText('Wedstrijden worden niet bijgewerkt: de venue-bridge is offline.')).toBeTruthy();
    const scorers = screen.getByRole('region', {name: 'Topscorers seizoen'});
    expect(within(scorers).getByText('Nik van der Steen')).toBeTruthy();
    expect(within(scorers).getByText('8/57 (14%) · 2 wedstr.')).toBeTruthy();
    const matches = within(screen.getByRole('table', {name: 'Wedstrijden seizoen'})).getAllByRole('row');
    expect(matches[1].textContent).toContain('31-10-2026');
    expect(matches[1].textContent).toContain('17–12');
    expect(matches[1].textContent).toContain('32 / 24 / 5');
    const totalsTable = screen.getByRole('table', {name: 'Teamcijfers seizoen'});
    expect(within(totalsTable).getAllByText('0: 17 · 1: 48 · 2: 32 · 3: 16 · 4: 7 · 5+: 7')).toHaveLength(2);
  });

  it('"Nu bijwerken" syncs all teams or one team and reports per team', async () => {
    const {calls} = mockApi((call) => {
      if (call.path.startsWith('/api/stats/season/sync')) {
        return {results: call.path.endsWith('team=2')
          ? [{team: 2, database: 'unavailable', at: '', stored: 0}]
          : [{team: 1, database: 'ok', at: '', stored: 1}, {team: 2, database: 'ok', at: '', stored: 0}]};
      }
      return call.path === '/api/stats/season' ? SEASON : {};
    });
    renderPage(<SeasonPage/>);
    fireEvent.click(await screen.findByRole('button', {name: 'Nu bijwerken'}));
    expect((await screen.findByTestId('toast-success')).textContent).toContain('Team 1: 1 wedstrijd bijgewerkt');
    expect(screen.getByTestId('toast-success').textContent).toContain('Team 2: geen wijzigingen');
    expect(calls.find((c) => c.method === 'POST')?.path).toBe('/api/stats/season/sync');

    fireEvent.change(screen.getByLabelText('Team bijwerken'), {target: {value: '2'}});
    fireEvent.click(screen.getByRole('button', {name: 'Nu bijwerken'}));
    expect((await screen.findByTestId('toast-error')).textContent).toContain('Team 2: statistiekenbestand niet bereikbaar');
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual(['/api/stats/season/sync', '/api/stats/season/sync?team=2']);
  });

  it('says when the season has no matches yet', async () => {
    mockApi((call) => (call.path === '/api/stats/season' ? {...SEASON, database: 'ok', matches: [], topScorers: []} : {}));
    renderPage(<SeasonPage/>);
    expect(await screen.findByText('Nog geen wedstrijden van dit seizoen bewaard.')).toBeTruthy();
    expect(screen.queryByText(/niet bijgewerkt/)).toBeNull();
  });
});
