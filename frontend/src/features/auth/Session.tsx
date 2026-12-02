import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Credentials } from '../../api/types';
import { api } from '../../api/client';
import { clearCalendar } from '../calendar/cache';
const storageKey = 't-subscriptions.demo-session.v1';
function restore(): { credentials: Credentials | null; expired: boolean } {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null') as Credentials | null;
    if (value?.access_token && value.user_id && Date.parse(value.expires_at) > Date.now()) return { credentials: value, expired: false };
    localStorage.removeItem(storageKey);
    clearCalendar();
    return { credentials: null, expired: !!value?.access_token };
  } catch { /* Storage is optional. */ }
  return { credentials: null, expired: false };
}
type Context = { session: Credentials | null; expired: boolean; signIn: (value: Credentials) => void; signOut: () => Promise<void> };
const SessionContext = createContext<Context | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [restored] = useState(restore);
  const [session, setSession] = useState(restored.credentials);
  const [expired, setExpired] = useState(restored.expired);
  const queryClient = useQueryClient();
  function clear() {
    queryClient.clear();
    clearCalendar();
    try { localStorage.removeItem(storageKey); } catch { /* optional */ }
    setSession(null);
  }
  useEffect(() => {
    const unauthorized = (event: Event) => {
      if ((event as CustomEvent<string>).detail === session?.access_token) { setExpired(true); clear(); }
    };
    window.addEventListener('demo-unauthorized', unauthorized);
    return () => window.removeEventListener('demo-unauthorized', unauthorized);
  }, [session, queryClient]);
  function signIn(value: Credentials) {
    setExpired(false);
    queryClient.clear();
    clearCalendar();
    try { localStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* optional */ }
    setSession(value);
  }
  async function signOut() {
    setExpired(false);
    clear();
    if (session) await api(session.access_token).logout();
  }
  return <SessionContext.Provider value={{ session, expired, signIn, signOut }}>{children}</SessionContext.Provider>;
}
export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider missing');
  return context;
}
export function useAccount() {
  const { session } = useSession();
  if (!session) throw new Error('Protected route requires a session');
  return { session, client: api(session.access_token), account: session.user_id };
}
