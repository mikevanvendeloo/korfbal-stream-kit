import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import ShotClockGoalsPanel from './ShotClockGoalsPanel';
import type {ShotClockGoal, ShotClockGoalsPayload} from '../lib/shotClockGoals';

type Handler = (payload?: unknown) => void;
const handlers = new Map<string, Handler>();
const emit = (event: string, payload: unknown) => handlers.get(event)?.(payload);
vi.mock('../lib/socket', () => ({
  getSharedSocket: () => ({
    on: (e: string, h: Handler) => handlers.set(e, h),
    off: (e: string) => handlers.delete(e),
  }),
}));

const goal = (id: number, team: 'home' | 'away', h: number, a: number, shot: number | null, extra: Partial<ShotClockGoal> = {}): ShotClockGoal => ({
  id, team, homeScore: h, awayScore: a, matchClockSeconds: 425, matchPart: 1, shotClockSeconds: shot,
  scoredAt: `2026-10-31T14:0${id}:00.000Z`, ...extra,
});

function payload(items: ShotClockGoal[]): ShotClockGoalsPayload {
  return {
    productionId: 7,
    items,
    summary: {
      home: {count: items.filter((g) => g.team === 'home').length, averageShotClockSeconds: items.length ? 12.5 : null},
      away: {count: items.filter((g) => g.team === 'away').length, averageShotClockSeconds: null},
      latest: items[items.length - 1] ?? null,
    },
  };
}

let calls: {url: string; method: string}[] = [];
function mockFetch(initial: ShotClockGoalsPayload) {
  calls = [];
  global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({url: String(input), method: init?.method ?? 'GET'});
    if (init?.method === 'DELETE') return {ok: true, status: 204} as Response;
    return {ok: true, json: async () => initial} as Response;
  }) as typeof fetch;
}

function renderPanel() {
  const qc = new QueryClient({defaultOptions: {queries: {retry: false}}});
  return render(
    <QueryClientProvider client={qc}>
      <ShotClockGoalsPanel productionId={7} homeName="Fortuna" awayName="PKC"/>
    </QueryClientProvider>
  );
}

describe('ShotClockGoalsPanel', () => {
  beforeEach(() => handlers.clear());

  it('shows the summary and the goals newest first, null shot clock as a dash', async () => {
    mockFetch(payload([goal(1, 'home', 1, 0, 7), goal(2, 'away', 1, 1, null, {matchPart: 2, matchClockSeconds: 61})]));
    renderPanel();
    const list = await screen.findByRole('list', {name: 'Doelpuntenlijst'});
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('1–1');
    expect(rows[0].textContent).toContain('PKC');
    expect(rows[0].textContent).toContain('01:01');
    expect(rows[0].textContent).toContain('–');
    expect(rows[1].textContent).toContain('1–0');
    expect(rows[1].textContent).toContain('07:05');
    expect(rows[1].textContent).toContain('7 s');
    expect(within(rows[1]).getByText('7 s')).toHaveClass('text-red-500');
    expect(screen.getByTestId('summary-home').textContent).toContain('gem. 12,5 s');
    expect(screen.getByTestId('summary-away').textContent).toContain('gem. –');
    expect(calls[0].url).toContain('/api/production/7/shotclock-goals');
  });

  it('shows the empty state', async () => {
    mockFetch(payload([]));
    renderPanel();
    expect(await screen.findByText('Nog geen doelpunten')).toBeInTheDocument();
  });

  it('removes a goal after an inline confirm', async () => {
    mockFetch(payload([goal(1, 'home', 1, 0, 7)]));
    renderPanel();
    fireEvent.click(await screen.findByLabelText('Verwijder doelpunt 1–0'));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', {name: 'Verwijderen'}));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/api/production/7/shotclock-goals/1'))).toBe(true));
  });

  it('cancelling the confirm does not delete', async () => {
    mockFetch(payload([goal(1, 'home', 1, 0, 7)]));
    renderPanel();
    fireEvent.click(await screen.findByLabelText('Verwijder doelpunt 1–0'));
    fireEvent.click(screen.getByRole('button', {name: 'Annuleren'}));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(screen.getByLabelText('Verwijder doelpunt 1–0')).toBeInTheDocument();
  });

  it('replaces the data on a socket update for this production only', async () => {
    mockFetch(payload([goal(1, 'home', 1, 0, 7)]));
    renderPanel();
    await screen.findByRole('list', {name: 'Doelpuntenlijst'});
    act(() => emit('shotclock_goals_update', {...payload([goal(5, 'away', 0, 1, 14)]), productionId: 99}));
    expect(screen.queryByLabelText('Verwijder doelpunt 0–1')).toBeNull();
    act(() => emit('shotclock_goals_update', payload([goal(5, 'away', 0, 1, 14)])));
    expect(await screen.findByLabelText('Verwijder doelpunt 0–1')).toBeInTheDocument();
    expect(screen.queryByLabelText('Verwijder doelpunt 1–0')).toBeNull();
  });
});
