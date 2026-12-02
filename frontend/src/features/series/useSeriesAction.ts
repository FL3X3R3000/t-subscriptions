import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import type { ActionInput } from '../../api/types';
import { useAccount } from '../auth/Session';
import { commandKey } from '../sync/useEngine';

export function useSeriesAction() {
  const { client, account } = useAccount();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: ActionInput }) => {
      const command = commandKey(account, `series:${id}:${JSON.stringify(body)}`);
      const result = await client.action(id, body, command.key);
      command.acknowledge();
      return result;
    },
    onSuccess: async data => {
      cache.setQueryData([account, 'series', data.id], data);
      await cache.invalidateQueries({ queryKey: [account] });
    },
    onError: async error => {
      if (error instanceof ApiError && error.status === 409) await cache.invalidateQueries({ queryKey: [account] });
    },
  });
}
