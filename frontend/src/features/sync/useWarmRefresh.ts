import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useAccount } from '../auth/Session';
import { commandKey, useEngine } from './useEngine';

const opened = new Set<string>();

export function useWarmRefresh(firstResult: boolean) {
  const { account, client } = useAccount();
  const cache = useQueryClient();
  const engine = useEngine(true);
  const state = engine.data;
  const stamp = state?.last_published_at;
  const previous = useRef(stamp);
  const mutation = useMutation({
    mutationFn: async (runId?: string) => {
      const command = commandKey(account, runId ? `warm-retry:${runId}` : 'warm-sync');
      const result = runId ? await client.retry(runId, command.key) : await client.sync(command.key);
      command.acknowledge();
      return result;
    },
    onSettled: async () => { await cache.invalidateQueries({ queryKey: [account, 'engine'] }); },
  });
  const { mutate } = mutation;

  useEffect(() => {
    if (!stamp || opened.has(account) || !navigator.onLine) return;
    opened.add(account);
    if (!firstResult && !state?.active_runs.length) mutate(undefined);
  }, [account, firstResult, mutate, stamp, state?.active_runs.length]);

  useEffect(() => {
    if (previous.current && stamp && previous.current !== stamp) void cache.invalidateQueries({
      predicate: query => query.queryKey[0] === account && query.queryKey[1] !== 'engine',
    });
    previous.current = stamp;
  }, [account, cache, stamp]);

  return { state, mutation };
}
