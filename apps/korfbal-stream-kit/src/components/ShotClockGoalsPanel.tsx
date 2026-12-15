import {useState} from 'react';
import {colorForShotclock} from '@korfbal-stream-kit/venue-protocol';
import {useDeleteShotClockGoal, useShotClockGoals} from '../hooks/useShotClockGoals';
import {
  formatMatchClock,
  formatShotClockSeconds,
  matchPartLabel,
  type ShotClockGoal,
  type ShotClockGoalsPayload,
} from '../lib/shotClockGoals';

type Tone = 'dark' | 'light';

const COLORS: Record<Tone, Record<'green' | 'orange' | 'red', string>> = {
  dark: {green: 'text-green-400', orange: 'text-orange-400', red: 'text-red-500'},
  light: {green: 'text-green-700 dark:text-green-400', orange: 'text-orange-600 dark:text-orange-400', red: 'text-red-600 dark:text-red-500'},
};

function secondsClass(tone: Tone, seconds: number | null): string {
  return seconds == null ? 'text-gray-400' : COLORS[tone][colorForShotclock(seconds)];
}

export function teamLabel(team: 'home' | 'away', homeName?: string, awayName?: string): string {
  return team === 'home' ? homeName || 'Thuis' : awayName || 'Uit';
}

/** Count and average shot clock seconds per team */
export function ShotClockGoalsSummary({summary, homeName, awayName, tone}: {
  summary: ShotClockGoalsPayload['summary']; homeName?: string; awayName?: string; tone: Tone;
}) {
  const muted = tone === 'dark' ? 'text-gray-400' : 'text-gray-500 dark:text-gray-400';
  return (
    <div className="grid grid-cols-2 gap-3" aria-label="Doelpunten per team">
      {(['home', 'away'] as const).map((team) => (
        <div key={team} className="min-w-0" data-testid={`summary-${team}`}>
          <div className={`text-xs truncate ${muted}`}>{teamLabel(team, homeName, awayName)}</div>
          <div className="text-lg font-semibold tabular-nums">
            {summary[team].count} <span className="text-sm font-normal">{summary[team].count === 1 ? 'doelpunt' : 'doelpunten'}</span>
          </div>
          <div className={`text-sm tabular-nums ${muted}`}>
            {summary[team].averageShotClockSeconds == null ? 'gem. –' : `gem. ${formatShotClockSeconds(summary[team].averageShotClockSeconds)}`}
          </div>
        </div>
      ))}
    </div>
  );
}

/** "Doelpunten" panel for LIVE: summary and the goals newest first, each removable with an inline confirm. */
export default function ShotClockGoalsPanel({productionId, homeName, awayName}: { productionId: number; homeName?: string; awayName?: string }) {
  const {data, isLoading, error} = useShotClockGoals(productionId);
  const remove = useDeleteShotClockGoal(productionId);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const goals: ShotClockGoal[] = data ? [...data.items].sort((a, b) => b.scoredAt.localeCompare(a.scoredAt) || b.id - a.id) : [];

  return (
    <section aria-label="Doelpunten" className="w-full rounded-lg border border-gray-700 bg-gray-900 text-white p-3 sm:p-4">
      <h2 className="text-base font-semibold mb-2">Doelpunten</h2>
      {isLoading && <div className="text-sm text-gray-400">Laden…</div>}
      {error && <div className="text-sm text-red-400">{(error as Error).message}</div>}
      {data && (
        <>
          <ShotClockGoalsSummary summary={data.summary} homeName={homeName} awayName={awayName} tone="dark"/>
          {goals.length === 0 ? (
            <p className="mt-3 text-sm text-gray-400 italic">Nog geen doelpunten</p>
          ) : (
            <ul className="mt-3 divide-y divide-gray-700" aria-label="Doelpuntenlijst">
              {goals.map((g) => (
                <li key={g.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-mono tabular-nums font-semibold w-12">{g.homeScore}–{g.awayScore}</span>
                  <span className="min-w-0 flex-1 truncate">{teamLabel(g.team, homeName, awayName)}</span>
                  <span className="text-gray-300 tabular-nums">
                    {formatMatchClock(g.matchClockSeconds)}{g.matchPart != null ? ` · ${matchPartLabel(g.matchPart)}` : ''}
                  </span>
                  <span className={`font-mono tabular-nums font-semibold w-14 text-right ${secondsClass('dark', g.shotClockSeconds)}`}>
                    {formatShotClockSeconds(g.shotClockSeconds)}
                  </span>
                  {confirmId === g.id ? (
                    <span className="flex items-center gap-1">
                      <button type="button" className="px-2 py-1 rounded bg-red-700 text-white text-xs"
                              disabled={remove.isPending}
                              onClick={() => remove.mutate(g.id, {onSettled: () => setConfirmId(null)})}>
                        Verwijderen
                      </button>
                      <button type="button" className="px-2 py-1 rounded bg-gray-700 text-white text-xs" onClick={() => setConfirmId(null)}>
                        Annuleren
                      </button>
                    </span>
                  ) : (
                    <button type="button" aria-label={`Verwijder doelpunt ${g.homeScore}–${g.awayScore}`}
                            className="px-2 py-1 rounded border border-gray-600 text-gray-300 text-xs"
                            onClick={() => setConfirmId(g.id)}>
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {remove.isError && <div className="mt-2 text-sm text-red-400">{(remove.error as Error).message}</div>}
        </>
      )}
    </section>
  );
}

/** Read-only summary and full table for the Schotklok report (Rapport → Schotklok) */
export function ShotClockGoalsReportSection({productionId, homeName, awayName}: { productionId: number; homeName?: string; awayName?: string }) {
  const {data} = useShotClockGoals(productionId);
  if (!data) return null;
  const goals = [...data.items].sort((a, b) => a.scoredAt.localeCompare(b.scoredAt) || a.id - b.id);
  return (
    <div className="border rounded p-4 dark:border-gray-700 bg-gray-50 dark:bg-gray-900" data-testid="shotclock-goals-report">
      <h2 className="text-lg font-semibold mb-2">Schotklok bij doelpunt</h2>
      <ShotClockGoalsSummary summary={data.summary} homeName={homeName} awayName={awayName} tone="light"/>
      {goals.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500 italic">Geen doelpunten vastgelegd</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 dark:text-gray-400">
                <th className="py-1 pr-3 font-medium">Stand</th>
                <th className="py-1 pr-3 font-medium">Team</th>
                <th className="py-1 pr-3 font-medium">Wedstrijdtijd</th>
                <th className="py-1 font-medium text-right">Schotklok</th>
              </tr>
            </thead>
            <tbody>
              {goals.map((g) => (
                <tr key={g.id} className="border-t dark:border-gray-700">
                  <td className="py-1 pr-3 tabular-nums">{g.homeScore}–{g.awayScore}</td>
                  <td className="py-1 pr-3">{teamLabel(g.team, homeName, awayName)}</td>
                  <td className="py-1 pr-3 tabular-nums">
                    {formatMatchClock(g.matchClockSeconds)}{g.matchPart != null ? ` · ${matchPartLabel(g.matchPart)}` : ''}
                  </td>
                  <td className={`py-1 text-right font-semibold tabular-nums ${secondsClass('light', g.shotClockSeconds)}`}>
                    {formatShotClockSeconds(g.shotClockSeconds)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
