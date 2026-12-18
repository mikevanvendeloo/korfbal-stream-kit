import SeasonStats from '../components/SeasonStats';

/** LIVE → Overig → Seizoen: the own team's season from the matches the API keeps (also without the venue-bridge). */
export default function SeasonPage() {
  return (
    <div className="container py-4 min-w-0">
      <h1 className="text-xl font-semibold mb-3">Seizoen</h1>
      <SeasonStats/>
    </div>
  );
}
