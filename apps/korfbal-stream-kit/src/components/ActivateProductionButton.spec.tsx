import {afterEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import ActivateProductionButton from './ActivateProductionButton';
import * as dialogs from '../lib/dialogs';

/** The activate call; the active production is put in the cache up front, so no test waits for it. */
function mockApi() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) =>
    String(input).includes('/activate') && init?.method === 'POST'
      ? new Response(JSON.stringify({id: 7, isActive: true}))
      : new Response(JSON.stringify({item: null})));
}

function renderButton(productionId: number, activeId: number | null) {
  const client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: Infinity}}});
  client.setQueryData(['productions', 'active'], activeId === null ? null : {id: activeId, isActive: true});
  return render(
    <QueryClientProvider client={client}>
      <ActivateProductionButton productionId={productionId} label="Fortuna 1 – Opp"/>
    </QueryClientProvider>,
  );
}

const activateCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url, init]) => String(url).includes('/api/production/7/activate') && init?.method === 'POST');

describe('ActivateProductionButton', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows nothing for the production that is already active', () => {
    mockApi();
    renderButton(7, 7);
    expect(screen.queryByRole('button', {name: /Activeer/})).not.toBeInTheDocument();
  });

  it('activates at once when no production is active', async () => {
    const fetchMock = mockApi();
    const confirm = vi.spyOn(dialogs, 'confirmDialog');
    renderButton(7, null);
    fireEvent.click(screen.getByRole('button', {name: 'Activeer Fortuna 1 – Opp'}));
    await waitFor(() => expect(activateCalls(fetchMock)).toHaveLength(1));
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks first when another production is active, and does nothing when cancelled', async () => {
    const fetchMock = mockApi();
    const confirm = vi.spyOn(dialogs, 'confirmDialog').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderButton(7, 3);
    const button = screen.getByRole('button', {name: 'Activeer Fortuna 1 – Opp'});

    fireEvent.click(button);
    await waitFor(() => expect(confirm).toHaveBeenCalledWith(expect.stringContaining('#3'), expect.anything()));
    expect(activateCalls(fetchMock)).toHaveLength(0);

    fireEvent.click(button);
    await waitFor(() => expect(activateCalls(fetchMock)).toHaveLength(1));
  });
});
