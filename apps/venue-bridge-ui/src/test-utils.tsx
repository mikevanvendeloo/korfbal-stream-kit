import type {ReactElement} from 'react';
import {vi} from 'vitest';
import {render, type RenderResult} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {StatsTeamProvider} from './stats/useStatsTeam';
import type {BridgeStatus} from './status';

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
}

export type ApiCall = {path: string};

/** Replaces fetch: `handler` gets the path with query and answers a JSON body (or a Response). */
export function mockApi(handler: (call: ApiCall) => unknown) {
  const calls: ApiCall[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url, 'http://localhost');
    const call = {path: url.pathname + url.search};
    calls.push(call);
    const result = handler(call);
    return result instanceof Response ? result : jsonResponse(result ?? {});
  }));
  return {calls};
}

/** The part of `/bridge/status` the statistics screens use: the team of the active production. */
export const statusWithTeam = (team: BridgeStatus['statsTeam']) => ({statsTeam: team});

export function renderPage(ui: ReactElement): RenderResult {
  const queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}});
  return render(<QueryClientProvider client={queryClient}><MemoryRouter><StatsTeamProvider>{ui}</StatsTeamProvider></MemoryRouter></QueryClientProvider>);
}
