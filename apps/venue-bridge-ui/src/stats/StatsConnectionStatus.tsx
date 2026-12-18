import {useQuery} from '@tanstack/react-query';
import {fetchStatsConnection, type StatsCheck} from './statsApi';
import {useStatsTeam} from './useStatsTeam';

const REFRESH_MS = 15_000;

function Dot({ok}: {ok: boolean}) {
  return <span aria-hidden className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${ok ? 'bg-green-500' : 'bg-red-500'}`}/>;
}

function Line({label, check}: {label: string; check: StatsCheck | undefined}) {
  if (!check) return null;
  return (
    <li className="flex items-center gap-2 min-w-0">
      <Dot ok={check.ok}/>
      <span className="truncate">{label}: {check.ok ? `bereikbaar${check.ms != null ? ` (${check.ms} ms)` : ''}` : 'niet bereikbaar'}</span>
    </li>
  );
}

/** The statistics PC on the network, the database and the page, as the bridge itself tests them. */
export default function StatsConnectionStatus() {
  const {override} = useStatsTeam();
  const {data, error, isFetching, refetch} = useQuery({queryKey: ['stats', 'connection', override], queryFn: () => fetchStatsConnection(override), refetchInterval: REFRESH_MS});
  return (
    <div className="text-sm" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3 mb-1">
        <span className="font-medium">Verbinding met de statistiek-pc</span>
        <button type="button" onClick={() => refetch()} disabled={isFetching}
          className="px-3 py-1 rounded-md border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50">
          {isFetching ? 'Testen…' : 'Verbinding testen'}
        </button>
      </div>
      {error && <p className="text-red-600">{(error as Error).message}</p>}
      {data && (
        <ul className="space-y-1">
          {!data.network && data.database !== 'disabled' && <li className="text-gray-500">Geen adres van de statistiek-pc ingesteld op de bridge.</li>}
          {<Line label={`Netwerk (${data.host ?? '?'})`} check={data.network}/>}
          {data.database === 'disabled' && <li className="text-gray-500">Database: uitgeschakeld op de bridge (alleen de statistiekenpagina)</li>}
          {data.database !== 'disabled' && <Line label="Database op de share" check={data.database}/>}
          {<Line label="Statistiekenpagina" check={data.page}/>}
        </ul>
      )}
    </div>
  );
}
