import {ShotClockGoalsReportSection} from '../components/ShotClockGoalsPanel';
import {useEffect, useState} from 'react';
import {useParams} from 'react-router-dom';
import {
  getProductionReportMarkdownUrl,
  getProductionReportPdfUrl,
  getProductionReportWhatsappUrl,
  useProductionReport,
  useSaveProductionReport,
} from '../hooks/useProductionReport';
import {MdAssignment, MdPictureAsPdf} from 'react-icons/md';
import {FaCheck, FaMarkdown, FaWhatsapp} from 'react-icons/fa';
import PlayerCard from '../components/PlayerCard';
import {Club, useClubs} from '../hooks/useClubs';
import ClubLogo from '../components/ClubLogo';
import {useProductionTiming} from '../hooks/useProductions';
import {PositionCategory} from "../hooks/usePositions";
import SponsorField from '../components/SponsorField';
// A plain link can't send X-Organization (401): downloads go through fetch
import {downloadExport} from '../lib/download';
import {formatDateTime, formatTime} from '../lib/time';
import {toast} from '../lib/toast';

const categoryLabels: Record<PositionCategory, string> = {
  [PositionCategory.ENTERTAINMENT]: 'Entertainment',
  [PositionCategory.GENERAL]: 'Algemeen',
  [PositionCategory.TECHNICAL]: 'Techniek',
};

function normalizeTeamForLookup(name?: string): string | undefined {
  if (!name) return undefined;
  const trimmed = String(name).trim();
  const noNumber = trimmed.replace(/\s+\d+$/g, '');
  const base = noNumber.split('/')[0]?.trim() || noNumber;
  return base.toLowerCase();
}

function matchClub(teamName?: string, list?: Club[]): Club | undefined {
  if (!teamName || !list?.length) return undefined;
  const key = normalizeTeamForLookup(teamName);
  if (!key) return undefined;
  const exactShort = list.find((c) => c.shortName?.toLowerCase() === key);
  if (exactShort) return exactShort;
  const exactName = list.find((c) => c.name?.toLowerCase() === key);
  if (exactName) return exactName;
  const starts = list.find((c) => key && (c.shortName?.toLowerCase().startsWith(key) || c.name?.toLowerCase().startsWith(key)));
  if (starts) return starts;
  return list.find((c) => key && (c.shortName?.toLowerCase().includes(key) || c.name?.toLowerCase().includes(key)));
}

// Amsterdam time, whatever the device's zone
const timeLocal = (iso?: string | null) => formatTime(iso, {fallback: '--:--'});

export default function ProductionReportPage() {
  const params = useParams<{ id: string }>();
  const productionId = Number(params.id);
  const {data, isLoading, error} = useProductionReport(productionId);
  const saveMutation = useSaveProductionReport(productionId);
  const {data: clubs} = useClubs();
  const timing = useProductionTiming(productionId);
  // The end of the livestream: the latest end of a hoofdstuk (none without timed items)
  const liveEnd = (timing.data ?? []).reduce<string | null>((latest, c) => (c.end && (!latest || c.end > latest) ? c.end : latest), null);

  const [matchSponsor, setMatchSponsor] = useState('');
  const [ballSponsor, setBallSponsor] = useState('');
  const [interviewRationale, setInterviewRationale] = useState('');
  const [remarks, setRemarks] = useState('');
  const [whatsappCopied, setWhatsappCopied] = useState(false);

  useEffect(() => {
    if (data?.report) {
      setMatchSponsor(data.report.matchSponsor || '');
      setBallSponsor(data.report.ballSponsor || '');
      setInterviewRationale(data.report.interviewRationale || '');
      setRemarks(data.report.remarks || '');
    }
  }, [data]);

  if (!productionId) return <div className="container py-6">Invalid production id</div>;
  if (isLoading) return <div className="container py-6">Laden…</div>;
  if (error) return <div className="container py-6 text-red-700">{String((error as any)?.message || error)}</div>;
  if (!data) return <div className="container py-6">Geen data</div>;

  const handleSave = async () => {
    try {
      await saveMutation.mutateAsync({
        matchSponsor: matchSponsor || null,
        ballSponsor: ballSponsor || null,
        interviewRationale: interviewRationale || null,
        remarks: remarks || null,
      });
      toast.success('Positie overzicht opgeslagen!');
    } catch (err: any) {
      toast.error('Fout bij opslaan: ' + (err?.message || String(err)));
    }
  };

  const handleCopyWhatsApp = async () => {
    try {
      const response = await fetch(getProductionReportWhatsappUrl(productionId));
      if (!response.ok) throw new Error('Fout bij ophalen WhatsApp tekst');
      const text = await response.text();
      await navigator.clipboard.writeText(text);
      setWhatsappCopied(true);
      setTimeout(() => setWhatsappCopied(false), 2000);
    } catch (err: any) {
      toast.error('Fout bij kopiëren: ' + (err?.message || String(err)));
    }
  };

  const matchTitle = `${data.production.homeTeam} - ${data.production.awayTeam}`;
  const matchDate = new Date(data.production.date);

  const homeClub = matchClub(data.production.homeTeam, clubs);
  const awayClub = matchClub(data.production.awayTeam, clubs);

  const entertainmentRoles = data.enriched?.crewByCategory[PositionCategory.ENTERTAINMENT] || [];
  const technicalRoles = data?.enriched?.crewByCategory[PositionCategory.TECHNICAL] || [];
  const generalRoles = data?.enriched?.crewByCategory[PositionCategory.GENERAL] || [];

  return (
    <div className="container py-6 text-gray-800 dark:text-gray-100 print:text-black print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-xl font-semibold flex items-center gap-2">
          <MdAssignment className="text-blue-500" />
          <span>Productie rapport</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => downloadExport(getProductionReportPdfUrl(productionId).toString(), 'productie-rapport.pdf')}
            className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 flex items-center gap-2 transition-colors text-sm"
          >
            <MdPictureAsPdf />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => downloadExport(getProductionReportMarkdownUrl(productionId).toString(), 'productie-rapport.md')}
            className="px-3 py-1 bg-gray-700 text-white rounded hover:bg-gray-800 flex items-center gap-2 transition-colors text-sm"
          >
            <FaMarkdown />
            <span>Markdown</span>
          </button>
          <button
            onClick={handleCopyWhatsApp}
            className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 flex items-center gap-2 transition-colors text-sm"
          >
            {whatsappCopied ? (
              <>
                <FaCheck />
                <span>Gekopieerd!</span>
              </>
            ) : (
              <>
                <FaWhatsapp />
                <span>WhatsApp</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mb-4 p-3 border rounded border-gray-200 dark:border-gray-800">
        <div className="flex items-center justify-center gap-4 mb-2">
          <ClubLogo
            logoUrl={homeClub?.logoUrl}
            alt={homeClub?.shortName || homeClub?.name || data.production.homeTeam}
            size="medium"
          />
          <div className="font-medium">{matchTitle}</div>
          <ClubLogo
            logoUrl={awayClub?.logoUrl}
            alt={awayClub?.shortName || awayClub?.name || data.production.awayTeam}
            size="medium"
          />
        </div>
        <div className="text-sm text-gray-500 text-center">{formatDateTime(matchDate)}</div>
      </div>

      <div className="space-y-6">
        <div className="border rounded p-4 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <h2 className="text-lg font-semibold mb-2">Aanwezig</h2>
          <div className="text-sm">
            {data.enriched.attendees.length > 0 ? (
              data.enriched.attendees.map((person, index) => (
                <span key={person.name} className={person.isAssigned ? '' : 'italic'}>
                  {person.name}
                  {index < data.enriched.attendees.length - 1 ? ', ' : ''}
                </span>
              ))
            ) : (
              'Geen aanwezigen'
            )}
          </div>
        </div>

        <div className="border rounded p-4 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <h2 className="text-lg font-semibold mb-2">Tijdschema</h2>
          {timing.isLoading && <div className="text-sm text-gray-500">Laden…</div>}
          {timing.data && timing.data.length > 0 ? (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b dark:border-gray-600">
                  <th className="text-left py-2 pr-4 font-medium">Hoofdstuk</th>
                  <th className="text-left py-2 pr-4 font-medium">Start</th>
                  <th className="text-left py-2 pr-4 font-medium">Einde</th>
                  <th className="text-left py-2 font-medium">Duur</th>
                </tr>
              </thead>
              <tbody>
                {data.production.liveTime && (
                  <tr className="border-b dark:border-gray-700 bg-green-50 dark:bg-green-900/20">
                    <td className="py-2 pr-4 font-medium">LIVESTREAM START</td>
                    <td className="py-2 pr-4 font-mono">{timeLocal(data.production.liveTime)}</td>
                    <td className="py-2 pr-4 font-mono">-</td>
                    <td className="py-2 text-gray-400">-</td>
                  </tr>
                )}
                {timing.data.map((chapter) => (
                  <tr key={chapter.id} className="border-b dark:border-gray-700">
                    <td className="py-2 pr-4">{chapter.name}</td>
                    <td className="py-2 pr-4 font-mono">{timeLocal(chapter.start)}</td>
                    <td className="py-2 pr-4 font-mono">{timeLocal(chapter.end)}</td>
                    <td className="py-2">{chapter.durationMinutes} min</td>
                  </tr>
                ))}
                {liveEnd && (
                  <tr className="border-t-2 border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20">
                    <td className="py-2 pr-4 font-medium uppercase text-green-700 dark:text-green-400">Livestream Einde</td>
                    <td className="py-2 pr-4 font-mono text-gray-400">-</td>
                    <td className="py-2 pr-4 font-mono font-bold text-green-700 dark:text-green-400">
                      {timeLocal(liveEnd)}
                    </td>
                    <td className="py-2 font-medium text-green-700 dark:text-green-400">
                      {timing.data.reduce((acc, c) => acc + c.durationMinutes, 0)} min
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <div className="text-sm text-gray-500">Geen tijdschema beschikbaar</div>
          )}
        </div>

        <div className="border rounded p-4 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <h2 className="text-lg font-semibold mb-2">Positie bezetting</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
            <div>
              <h3 className="font-medium text-md mb-2">{categoryLabels.ENTERTAINMENT}</h3>
              {entertainmentRoles.length > 0 ? (
                <ul className="space-y-1 text-sm">
                  {entertainmentRoles.map(role => (
                    <li key={role.positionName} className="flex justify-between">
                      <span>{role.positionName}</span>
                      <span className="font-semibold">{role.personNames.join(', ')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500 italic">Geen posities</p>
              )}
            </div>
            <div className="space-y-4">
              <div>
                <h3 className="font-medium text-md mb-2">{categoryLabels.TECHNICAL}</h3>
                {technicalRoles.length > 0 ? (
                  <ul className="space-y-1 text-sm">
                    {technicalRoles.map(role => (
                      <li key={role.positionName} className="flex justify-between">
                        <span>{role.positionName}</span>
                        <span className="font-semibold">{role.personNames.join(', ')}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500 italic">Geen posities</p>
                )}
              </div>
              <div>
                <h3 className="font-medium text-md mb-2">{categoryLabels.GENERAL}</h3>
                {generalRoles.length > 0 ? (
                  <ul className="space-y-1 text-sm">
                    {generalRoles.map(role => (
                      <li key={role.positionName} className="flex justify-between">
                        <span>{role.positionName}</span>
                        <span className="font-semibold">{role.personNames.join(', ')}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500 italic">Geen posities</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {(data.enriched.interviewMoments?.length ?? 0) > 0 && (
          <div className="border rounded p-4 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
            <h2 className="text-lg font-semibold mb-2">Volgorde van de interviews</h2>
            <ol aria-label="Volgorde van de interviews" className="space-y-1 text-sm">
              {data.enriched.interviewMoments?.map((m) => (
                <li key={m.itemId} className="flex gap-2 min-w-0">
                  <span className="font-bold tabular-nums w-5 shrink-0 text-right">{m.position}.</span>
                  <span className="min-w-0">
                    <span className="text-gray-500 dark:text-gray-400">{[m.chapter, m.plannedStartTime ? formatTime(m.plannedStartTime) : null].filter(Boolean).join(' · ')}{(m.chapter || m.plannedStartTime) ? ' — ' : ''}</span>
                    {m.title}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <ShotClockGoalsReportSection productionId={productionId} homeName={data.production.homeTeam} awayName={data.production.awayTeam}/>

        <div className="border rounded p-4 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <h2 className="text-lg font-semibold mb-2">Spelers voor interviews</h2>
          {(data.enriched.interviews.away.players.length > 0 || data.enriched.interviews.away.coaches.length > 0) && (
            <div className="mb-4">
              <h3 className="font-medium text-md mb-3">{data.production.awayTeam}:</h3>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  {data.enriched.interviews.away.coaches.map((player) => (
                    <PlayerCard
                      key={player.id}
                      name={player.name}
                      photoUrl={player.photoUrl}
                      function={player.function}
                    />
                  ))}
                </div>
                <div className="space-y-4">
                  {data.enriched.interviews.away.players.map((player) => (
                    <PlayerCard
                      key={player.id}
                      name={player.name}
                      photoUrl={player.photoUrl}
                      shirtNo={player.shirtNo}
                      function={player.function}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
          {(data.enriched.interviews.home.players.length > 0 || data.enriched.interviews.home.coaches.length > 0) && (
            <div className="mb-6">
              <h3 className="font-medium text-md mb-3">{data.production.homeTeam}:</h3>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  {data.enriched.interviews.home.coaches.map((player) => (
                    <PlayerCard
                      key={player.id}
                      name={player.name}
                      photoUrl={player.photoUrl}
                      function={player.function}
                    />
                  ))}
                </div>
                <div className="space-y-4">
                  {data.enriched.interviews.home.players.map((player) => (
                    <PlayerCard
                      key={player.id}
                      name={player.name}
                      photoUrl={player.photoUrl}
                      shirtNo={player.shirtNo}
                      function={player.function}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-2 gap-4">
          <SponsorField id="match-sponsor" label="Wedstrijdsponsor" value={matchSponsor} onChange={setMatchSponsor} sponsors={data.sponsors}/>
          <SponsorField id="ball-sponsor" label="Balsponsor" value={ballSponsor} onChange={setBallSponsor} sponsors={data.sponsors}/>
        </div>

        <div className="border rounded p-4 dark:border-gray-700">
          <label className="block text-sm font-medium mb-2">Argumentatie voor spelerkeuze:</label>
          <textarea
            value={interviewRationale}
            onChange={(e) => setInterviewRationale(e.target.value)}
            rows={5}
            className="w-full px-3 py-2 border rounded dark:bg-gray-900 dark:border-gray-700"
            placeholder="Bijv:&#10;• Laura van der Linden&#10;• Nikkie Boerhout, nieuw talent bij Oranje, ontwikkelt zich sterk. (vriendin Tim van Oosten, speler van de maand November)"
          />
        </div>

        <div className="border rounded p-4 dark:border-gray-700">
          <label className="block text-sm font-medium mb-2">Opmerkingen:</label>
          <textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={5}
            className="w-full px-3 py-2 border rounded dark:bg-gray-900 dark:border-gray-700"
            placeholder="Algemene opmerkingen voor de productie..."
          />
        </div>

        <div className="flex justify-end gap-2 print:hidden">
          <button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {saveMutation.isPending ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>

        {saveMutation.isError && (
          <div className="mt-2 text-red-600 text-sm">
            Fout: {(saveMutation.error as any)?.message || String(saveMutation.error)}
          </div>
        )}
      </div>
    </div>
  );
}
