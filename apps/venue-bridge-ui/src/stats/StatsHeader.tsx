import StatsConnectionStatus from './StatsConnectionStatus';
import {teamLabel, useActiveTeam, useStatsTeam} from './useStatsTeam';

/** Team 1 to 10: the folders F1, F2, ... of the statistics file; the active production's team is the starting point. */
const TEAM_CHOICES = Array.from({length: 10}, (_, i) => String(i + 1));

/** Which team's statistics to look at: the active production's (as the API sent it) or another one for a while. */
export function TeamPicker() {
  const active = useActiveTeam();
  const {override, setOverride} = useStatsTeam();
  const choices = TEAM_CHOICES.includes(active.value) ? TEAM_CHOICES : [...TEAM_CHOICES, active.value];
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor="stats-team" className="font-medium">Team</label>
      <select id="stats-team" value={override ?? ''} onChange={(e) => setOverride(e.target.value || null)}
              className="px-3 py-1.5 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900">
        <option value="">{teamLabel(active)}</option>
        {choices.map((team) => <option key={team} value={team}>Team {team}</option>)}
      </select>
      {override && <span className="text-orange-700 dark:text-orange-300">Tijdelijk een ander team dan de actieve productie</span>}
    </div>
  );
}

/** Title, team choice and connection status of a statistics screen. */
export default function StatsHeader({title}: {title: string}) {
  return (
    <>
      <h1 className="text-xl font-semibold mb-3">{title}</h1>
      <div className="mb-3"><TeamPicker/></div>
      <div className="mb-4"><StatsConnectionStatus/></div>
    </>
  );
}
