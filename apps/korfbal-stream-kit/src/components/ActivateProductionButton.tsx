import {useState} from 'react';
import {MdPlayCircle} from 'react-icons/md';
import {useActivateProduction, useActiveProduction} from '../hooks/useProductions';
import {confirmDialog} from '../lib/dialogs';

/**
 * Makes this production the active one (the one LIVE shows). When another production is active, asks first:
 * activating stops that one's clock. Shows nothing for the production that is already active.
 */
export default function ActivateProductionButton({productionId, label, className = ''}: {productionId: number; label: string; className?: string}) {
  const {data: active} = useActiveProduction();
  const activate = useActivateProduction();
  const [error, setError] = useState<string | null>(null);
  if (active?.id === productionId) return null;

  async function onActivate() {
    setError(null);
    if (active && !(await confirmDialog(
      `Productie #${active.id} is nu actief. Als je deze productie activeert, stopt de klok van die productie en toont LIVE deze productie.`,
      {confirmLabel: 'Activeren'},
    ))) return;
    try {
      await activate.mutateAsync(productionId);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Activeren mislukt');
    }
  }

  return (
    <span className={`inline-flex flex-col items-start gap-0.5 ${className}`}>
      <button type="button" onClick={onActivate} disabled={activate.isPending} aria-label={`Activeer ${label}`}
              className="px-3 py-1 border rounded inline-flex items-center gap-2 border-green-600 text-green-700 hover:bg-green-50 dark:text-green-300 dark:border-green-700 dark:hover:bg-green-900/20 disabled:opacity-50">
        <MdPlayCircle className="w-5 h-5" aria-hidden/>
        <span>{activate.isPending ? 'Activeren…' : 'Activeren'}</span>
      </button>
      {error && <span role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </span>
  );
}
