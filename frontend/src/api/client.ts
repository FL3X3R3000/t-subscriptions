import type { ActionInput, CalendarMonth, Credentials, EngineState, ErrorResponse, Run, RunAccepted, Series, SeriesDetail, ScanMode, ScanSettings } from './types';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const base = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');
async function request<T>(path: string, options: { token?: string; method?: string; body?: unknown; key?: string; signal?: AbortSignal } = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.key) headers.set('Idempotency-Key', options.key);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(base + path, {
    method: options.method || 'GET', headers, signal: options.signal,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as ErrorResponse | null;
    if (response.status === 401 && options.token) window.dispatchEvent(new CustomEvent('demo-unauthorized', { detail: options.token }));
    throw new ApiError(response.status, data?.error?.code || 'HTTP_ERROR', data?.error?.message || `Ошибка HTTP ${response.status}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
export const login = (signal?: AbortSignal) => request<Credentials>('/demo-sessions', { method: 'POST', signal });
export function api(token: string) {
  return {
    logout: () => request<void>('/demo-sessions/current', { token, method: 'DELETE' }),
    sync: (key: string) => request<RunAccepted>('/sync-runs', { token, method: 'POST', key }),
    analyze: (key: string) => request<RunAccepted>('/analysis-runs', { token, method: 'POST', key }),
    run: (id: string, signal?: AbortSignal) => request<Run>(`/runs/${id}`, { token, signal }),
    retry: (id: string, key: string) => request<RunAccepted>(`/runs/${id}/retry`, { token, method: 'POST', key }),
    engine: (signal?: AbortSignal) => request<EngineState>('/engine-state', { token, signal }),
    findings: (signal?: AbortSignal) => request<Series[]>('/findings', { token, signal }),
    subscriptions: (signal?: AbortSignal, view: 'main' | 'hidden' | 'rejected' = 'main') =>
      request<Series[]>(`/subscriptions?view=${view}`, { token, signal }),
    series: (id: string, signal?: AbortSignal) => request<SeriesDetail>(`/subscriptions/${encodeURIComponent(id)}`, { token, signal }),
    scanSettings: (signal?: AbortSignal) => request<ScanSettings>('/scan-settings', { token, signal }),
    updateScanSettings: (mode: ScanMode) => request<ScanSettings>('/scan-settings', { token, method: 'PATCH', body: { mode } }),
    action: (id: string, body: ActionInput, key: string) => request<SeriesDetail>(`/subscriptions/${id}/actions`, { token, method: 'POST', body, key }),
    calendar: (month: string, signal?: AbortSignal) => request<CalendarMonth>(`/calendar?month=${encodeURIComponent(month)}`, { token, signal }),
  };
}
