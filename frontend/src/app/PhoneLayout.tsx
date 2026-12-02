import { useEffect, useState } from 'react';
import { FirstResultBridge } from '../features/sync/FirstResult';
import { Button, Group, Text } from '@mantine/core';
import homeIcon from '../assets/home/home.svg';
import subscriptionsIcon from '../assets/home/subscriptions.svg';
import calendarIcon from '../assets/home/calendar.svg';
import findingsIcon from '../assets/home/findings.svg';
import shield from '../assets/home/shield.svg';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { useSession } from '../features/auth/Session';
import settingsIcon from '../assets/product/settings.svg';
import { useWarmRefresh } from '../features/sync/useWarmRefresh';
import { readSavedCalendar } from '../features/calendar/cache';
import { useOnline } from '../features/calendar/useOnline';
import { useHomePalette } from '../theme/useHomePalette';
import './product.css';

const tabs = [
  { path: '/', label: 'Главная', icon: homeIcon, asset: 'home' },
  { path: '/subscriptions', label: 'Подписки', icon: subscriptionsIcon, asset: 'subscriptions' },
  { path: '/calendar', label: 'Календарь', icon: calendarIcon, asset: 'calendar' },
  { path: '/findings', label: 'Находки', icon: findingsIcon, asset: 'findings' },
];

export function PhoneLayout({ fullscreen = false }: { fullscreen?: boolean }) {
  const { session } = useSession();
  const location = useLocation();
  const navigationType = useNavigationType();
  const online = useOnline();
  const themed = useHomePalette();
  const revealHome = navigationType === 'REPLACE' && location.pathname === '/' && location.state?.fromFirstResult === true;
  const counts = revealHome ? location.state?.resultBridge : undefined;
  const [finishedBridge, setFinishedBridge] = useState<string>();
  const playingBridge = !!counts && finishedBridge !== location.key;
  useEffect(() => {
    if (!playingBridge) return;
    const timeout = window.setTimeout(() => setFinishedBridge(location.key), 800);
    return () => window.clearTimeout(timeout);
  }, [playingBridge, location.key]);
  if (!session) return <Navigate to="/login" replace />;
  const isHome = location.pathname === '/';
  if (!online && location.pathname !== '/calendar') {
    const saved = readSavedCalendar(session.user_id);
    return <Navigate to={saved ? `/calendar?month=${saved.month}` : '/calendar'} replace />;
  }

  return <><div className={counts ? 'phone-layout phone-layout-from-result' : 'phone-layout'} inert={playingBridge}>
    {!fullscreen && isHome && <HomeHeader firstResult={revealHome} />}
    <main className={location.pathname === "/sync" ? 'phone-content phone-content-fullscreen' : 'phone-content'} key={location.pathname}>
      <Outlet />
    </main>
    {!fullscreen && online && <nav className="phone-nav" aria-label="Основная навигация">
      <div className="phone-tabs">
        {tabs.map(({ path, label, icon, asset }) => (
          <Button
            key={path}
            component={NavLink}
            unstyled
            to={path}
            end
            className="phone-tab"
          >
            <img src={themed(asset,icon)} alt="" />{label}
          </Button>
        ))}
      </div>
    </nav>}
  </div>
    {playingBridge && <FirstResultBridge counts={counts} />}
  </>;
}

function HomeHeader({ firstResult }: { firstResult: boolean }) {
  const { state: data, mutation } = useWarmRefresh(firstResult);
  const themed = useHomePalette();
  const stamp = data?.last_published_at;
  const active = data?.active_runs[0];
  const failed = [data?.latest_analysis, data?.latest_sync].filter(run => run?.status === 'failed').sort((a,b) => (b?.finished_at ?? '').localeCompare(a?.finished_at ?? ''))[0];
  const hasFailure = !!failed?.finished_at && !!stamp && Date.parse(failed.finished_at) > Date.parse(stamp);
  return <header className="phone-header">
    <Group justify="space-between" wrap="nowrap">
      <Group gap={12} wrap="nowrap"><img src={themed('shield',shield)} alt="" /><div><Text fw={700} size="xl">Т-Подписки</Text>
        {stamp && <small className="muted">Данные на {new Date(stamp).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: data.calendar_timezone })}</small>}</div></Group>
      <Link to="/settings" className="screen-icon" aria-label="Настройки"><img src={themed('settings',settingsIcon)} alt="" /></Link>
    </Group>
    <div className="home-status-slot">
      {(active || mutation.isPending) && <small className="muted" role="status">{active?.kind === 'analysis' ? 'Анализируем операции' : 'Обновляем операции'}</small>}
      {!active && !mutation.isPending && (hasFailure || mutation.isError) && <div className="warm-warning">
        <small>Показываем прежние данные</small>
        {(failed?.retryable || mutation.isError) && <button className="product-soft" onClick={() => mutation.mutate(failed?.retryable ? failed.id : undefined)}>Повторить</button>}
      </div>}
    </div>
  </header>;
}
