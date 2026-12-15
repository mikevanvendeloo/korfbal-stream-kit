import {useParams} from 'react-router-dom';
import {useProduction} from '../hooks/useProductions';
import {ShotClockGoalsReportSection} from '../components/ShotClockGoalsPanel';

/** Rapport → Schotklok: the goals of one production with the shot clock seconds (openspec shotclock-goals). */
export default function ShotClockReportPage() {
  const params = useParams<{ id: string }>();
  const productionId = Number(params.id);
  const production = useProduction(productionId);

  if (!productionId) return <div className="container py-6">Ongeldig productie ID</div>;
  if (production.isLoading) return <div className="container py-6 text-gray-800 dark:text-gray-100">Laden…</div>;

  const homeName = production.data?.matchSchedule?.homeTeamName;
  const awayName = production.data?.matchSchedule?.awayTeamName;

  return (
    <div className="container py-6 text-gray-800 dark:text-gray-100">
      <h1 className="text-xl font-semibold mb-4">
        Schotklok bij doelpunt{homeName && awayName ? `: ${homeName} - ${awayName}` : ''}
      </h1>
      <ShotClockGoalsReportSection productionId={productionId} homeName={homeName} awayName={awayName}/>
    </div>
  );
}
