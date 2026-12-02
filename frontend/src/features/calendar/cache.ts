import type { CalendarMonth } from '../../api/types';
const key = 't-subscriptions.calendar.v2';
export function clearCalendar() {
  try {
    localStorage.removeItem(key);
    for (const oldKey of Object.keys(localStorage)) {
      if (oldKey.startsWith('t-subscriptions.calendar.v1.')) localStorage.removeItem(oldKey);
    }
  } catch { /* optional cache */ }
}
export function cacheCalendar(account: string, data: CalendarMonth) {
  if (!data.last_published_at || data.offline_snapshot.account_id !== account || data.offline_snapshot.month !== data.month || data.offline_snapshot.schema_version !== 1) return;
  try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* optional cache */ }
}
export function readCalendar(account: string, month: string): CalendarMonth | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null') as CalendarMonth | null;
    return data?.offline_snapshot.account_id === account && data.offline_snapshot.month === month && data.offline_snapshot.schema_version === 1 && data.month === month ? data : null;
  } catch { return null; }
}

export function readSavedCalendar(account: string): CalendarMonth | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null') as CalendarMonth | null;
    return data ? readCalendar(account, data.month) : null;
  } catch { return null; }
}
