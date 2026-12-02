import { useQuery } from '@tanstack/react-query';
import { useAccount } from '../auth/Session';
export function useEngine(poll = false) {
  const { client, account } = useAccount();
  return useQuery({ queryKey: [account, 'engine'], queryFn: ({ signal }) => client.engine(signal), refetchInterval: poll ? 1000 : false });
}
// Retain the same key if a POST's response is lost. Acknowledged commands get new keys.
export function commandKey(account: string, command: string) {
  const slot = `t-subscriptions.command.${account}.${command}`;
  let key = sessionStorage.getItem(slot);
  if (!key) { key = crypto.randomUUID(); sessionStorage.setItem(slot, key); }
  return { key, acknowledge: () => sessionStorage.removeItem(slot) };
}
