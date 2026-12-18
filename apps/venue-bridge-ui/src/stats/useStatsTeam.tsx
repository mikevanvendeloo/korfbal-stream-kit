import {createContext, useContext, useState, type ReactNode} from 'react';
import {useQuery} from '@tanstack/react-query';
import {fetchBridgeStatus, REFRESH_MS} from '../status';
import type {TeamChoice} from './statsApi';

type StatsTeamState = {
  /** The team asked for on this page; null = the active production's */
  override: TeamChoice;
  setOverride: (team: TeamChoice) => void;
};

const StatsTeamContext = createContext<StatsTeamState>({override: null, setOverride: () => undefined});

/** The team the statistics screens look at: the active production's unless someone picks another one for a while. */
export function StatsTeamProvider({children}: {children: ReactNode}) {
  const [override, setOverride] = useState<TeamChoice>(null);
  return <StatsTeamContext.Provider value={{override, setOverride}}>{children}</StatsTeamContext.Provider>;
}

export const useStatsTeam = () => useContext(StatsTeamContext);

/** The team the API sent for the active production (else 1, "standaard"), from the bridge's status. */
export function useActiveTeam() {
  const {data} = useQuery({queryKey: ['bridge-status'], queryFn: fetchBridgeStatus, refetchInterval: REFRESH_MS});
  return data?.statsTeam ?? {value: '1', from: 'default' as const};
}

/** "Team 2 (actieve productie)", "Team 1 (standaard)" */
export const teamLabel = (team: {value: string; from: 'production' | 'default'}) =>
  `Team ${team.value} (${team.from === 'production' ? 'actieve productie' : 'standaard'})`;

/** The label of a team that was read: with "(actieve productie)" or "(standaard)" when it is the one the page starts with */
export const teamText = (value: string, active: {value: string; from: 'production' | 'default'}) =>
  value === active.value ? teamLabel(active) : `Team ${value}`;
