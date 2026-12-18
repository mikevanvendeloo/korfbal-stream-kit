import {NavLink, Route, Routes} from 'react-router-dom';
import StatusPage from './StatusPage';
import StatisticsPage from './stats/StatisticsPage';
import AnalysisPage from './stats/AnalysisPage';
import {StatsTeamProvider} from './stats/useStatsTeam';

const NAV = [
  {to: '/', label: 'Status', end: true},
  {to: '/statistieken', label: 'Statistieken', end: false},
  {to: '/analyse', label: 'Analyse', end: false},
];

const linkClass = ({isActive}: {isActive: boolean}) =>
  `whitespace-nowrap py-1 border-b-2 ${isActive ? 'border-red-600 font-semibold text-gray-900 dark:text-white' : 'border-transparent text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'}`;

/** The bridge's own screens: the status and, from the statistics database only the bridge can read, Statistieken and Analyse. */
export default function App() {
  return (
    <StatsTeamProvider>
      <nav aria-label="Venue-bridge" className="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
        <div className="mx-auto flex max-w-6xl gap-5 overflow-x-auto px-4 pt-3">
          {NAV.map(({to, label, end}) => <NavLink key={to} to={to} end={end} className={linkClass}>{label}</NavLink>)}
        </div>
      </nav>
      <Routes>
        <Route index element={<StatusPage/>}/>
        <Route path="statistieken" element={<main className="mx-auto max-w-6xl p-4"><StatisticsPage/></main>}/>
        <Route path="analyse" element={<main className="mx-auto max-w-6xl p-4"><AnalysisPage/></main>}/>
        <Route path="*" element={<main className="mx-auto max-w-3xl p-4"><p>Pagina niet gevonden.</p></main>}/>
      </Routes>
    </StatsTeamProvider>
  );
}
