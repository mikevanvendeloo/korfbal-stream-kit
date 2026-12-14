import {useEffect} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {getSharedSocket} from '../lib/socket';
import {
  deleteShotClockGoal,
  fetchShotClockGoals,
  SHOTCLOCK_GOALS_EVENT,
  type ShotClockGoalsPayload,
} from '../lib/shotClockGoals';

const key = (productionId: number) => ['production', productionId, 'shotclock-goals'] as const;

/**
 * The goals of a production with their shot clock seconds. The socket event replaces the data (only for this
 * production); a reconnect fetches again, as events may have been missed.
 */
export function useShotClockGoals(productionId: number | undefined) {
  const qc = useQueryClient();
  const query = useQuery<ShotClockGoalsPayload>({
    queryKey: key(productionId ?? 0),
    queryFn: () => fetchShotClockGoals(productionId as number),
    enabled: !!productionId,
  });

  useEffect(() => {
    if (!productionId) return;
    const socket = getSharedSocket();
    const onUpdate = (payload: ShotClockGoalsPayload | undefined) => {
      if (payload?.productionId === productionId) qc.setQueryData(key(productionId), payload);
    };
    const onConnect = () => void qc.invalidateQueries({queryKey: key(productionId)});
    socket.on(SHOTCLOCK_GOALS_EVENT, onUpdate);
    socket.on('connect', onConnect);
    return () => {
      socket.off(SHOTCLOCK_GOALS_EVENT, onUpdate);
      socket.off('connect', onConnect);
    };
  }, [qc, productionId]);

  return query;
}

/** Removes a wrongly detected goal; the API's socket event brings the new list, this refetch is the fallback. */
export function useDeleteShotClockGoal(productionId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (goalId: number) => deleteShotClockGoal(productionId, goalId),
    onSuccess: () => qc.invalidateQueries({queryKey: key(productionId)}),
  });
}
