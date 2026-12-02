import homeIcon from '../../assets/home/home.svg';
import subscriptionsIcon from '../../assets/home/subscriptions.svg';
import calendarIcon from '../../assets/home/calendar.svg';
import findingsIcon from '../../assets/home/findings.svg';
import productShield from '../../assets/entry/result/shield.svg';
import settingsIcon from '../../assets/product/settings.svg';
import schedule from '../../assets/product/schedule.svg';
import { Button, Loader, Modal, Switch } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ScanMode } from '../../api/types';
import { ErrorNotice } from '../../shared/ui/ErrorNotice';
import { ScreenTitle } from '../../shared/ui/ScreenTitle';
import { FadeSwap } from '../../shared/ui/FadeSwap';
import { useAppearance } from '../../theme/Appearance';
import { useAccount, useSession } from '../auth/Session';
import { readSavedCalendar } from '../calendar/cache';
import { commandKey, useEngine } from '../sync/useEngine';

const modes: Record<ScanMode, string> = { daily: 'Каждый день', weekly: 'Раз в неделю', monthly: 'Раз в месяц', on_open: 'При открытии', manual: 'Вручную' };

export function SettingsPage() {
  const { client, account } = useAccount();
  const { signOut } = useSession();
  const { preferences, scheme, reducedMotion } = useAppearance();
  const engine = useEngine();
  const zone = engine.data?.calendar_timezone ?? 'Asia/Omsk';
  const [logout, showLogout] = useState(false);
  const cache = useQueryClient();
  const key = [account, 'scan-settings'];
  const settings = useQuery({ queryKey: key, queryFn: ({ signal }) => client.scanSettings(signal) });
  const update = useMutation({ mutationFn: client.updateScanSettings, onSuccess: data => { cache.setQueryData(key,data); } });
  const analyze = useMutation({
    mutationFn: async () => {
      const command = commandKey(account,'manual-analysis');
      const run = await client.analyze(command.key);
      command.acknowledge();
      return run;
    },
  });
  const retry = useMutation({
    mutationFn: async (id: string) => {
      const command = commandKey(account,`settings-retry:${id}`);
      const accepted = await client.retry(id,command.key);
      command.acknowledge();
      return accepted;
    },
  });
  const activeRunId = retry.data?.run_id ?? analyze.data?.run_id;
  const run = useQuery({ queryKey: [account,'settings-run',activeRunId], queryFn: ({ signal }) => client.run(activeRunId!,signal), enabled: !!activeRunId,
    refetchInterval: query => ['queued','running'].includes(query.state.data?.status ?? '') ? 800 : false });
  const analysisId = run.data?.analysis_run_id;
  const linked = useQuery({ queryKey: [account,'settings-run',analysisId], queryFn: ({ signal }) => client.run(analysisId!,signal), enabled: !!analysisId,
    refetchInterval: query => ['queued','running'].includes(query.state.data?.status ?? '') ? 800 : false });
  const current = linked.data ?? run.data;
  const waiting = analyze.isPending || retry.isPending || !!activeRunId && (!current || !!analysisId && !linked.data || ['queued','running'].includes(current.status)) && !run.isError && !linked.isError;
  const snapshot = readSavedCalendar(account);
  const logoutMutation = useMutation({ mutationFn: signOut });
  async function check() { await analyze.mutateAsync().catch(() => undefined); await cache.invalidateQueries({queryKey:[account,'engine']}); }
  const shownRun = current;

  return <div className="feature-page">
    <ScreenTitle title="Настройки" back="/" />
    <section className="product-card feature-page">
      <h2>Проверка подписок</h2>
      <ErrorNotice error={settings.error} retry={() => void settings.refetch()} />
      {settings.isPending && <Loader />}
      {settings.data && <>
        <div className="settings-next settings-next-date"><img src={schedule} alt="" /><small>Следующая проверка</small><strong>{settings.data.next_run_at ? new Date(settings.data.next_run_at).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:zone}) : modes[settings.data.mode]}</strong><small>{settings.data.paused ? 'Расписание приостановлено из-за неактивности' : 'Автоматическая проверка по расписанию'}</small></div>
        <label className="settings-next"><small>Периодичность</small><select value={settings.data.mode} disabled={update.isPending} onChange={event => update.mutate(event.currentTarget.value as ScanMode)}>{Object.entries(modes).map(([mode,label]) => <option value={mode} key={mode}>{label}</option>)}</select></label>
        <ErrorNotice error={update.error} retry={() => update.variables && update.mutate(update.variables)} />
      </>}
      <Button className="product-soft" loading={waiting || retry.isPending} onClick={() => { retry.reset(); void check(); }}>Проверить подписки</Button>
      <ErrorNotice error={analyze.error ?? run.error ?? linked.error ?? retry.error} />
      {waiting && <p className="muted" role="status">{current?.kind === 'analysis' || analysisId ? 'Анализируем операции' : 'Загружаем операции'}</p>}
      {shownRun?.status === 'failed' && <><p className="muted">{shownRun.error?.message ?? 'Не удалось завершить проверку'}</p>{shownRun.retryable && <Button onClick={() => retry.mutate(shownRun.id)}>Повторить {shownRun.kind === 'sync' ? 'загрузку' : 'анализ'}</Button>}</>}
      {!waiting && (shownRun?.status === 'partial' || shownRun?.status === 'succeeded' && shownRun.kind === 'analysis') && <p role="status">{shownRun.status === 'partial' ? 'Показана часть результатов проверки' : 'Проверка завершена'}</p>}
    </section>
    <Link className="product-card settings-row" to="/settings/appearance"><span><b>Оформление</b><small>{preferences.brand === 'firm' ? 'Фирменная' : 'Классическая'} · {scheme === 'dark' ? 'тёмная' : 'светлая'}</small></span>›</Link>
    <section className="product-card feature-page"><h2>Офлайн-календарь</h2><p className="muted">{snapshot ? 'Доступен без интернета' : 'Сохранённого календаря пока нет'}</p>
      {snapshot && <Link to={`/calendar?month=${snapshot.month}`}>Сохранённый месяц · {snapshot.month}</Link>}</section>
    <button className="product-card settings-row" type="button" onClick={() => showLogout(true)}>Выйти из демо <span>›</span></button>
    <Modal title="Выйти из демо?" opened={logout} onClose={() => showLogout(false)} portalProps={{ target: ".phone-screen" }} lockScroll={false} overlayProps={{ backgroundOpacity: 0.38 }} closeButtonProps={{ "aria-label": "Закрыть" }}
      classNames={{ inner:'phone-sheet-inner',overlay:'phone-sheet-overlay',content:'phone-sheet' }} transitionProps={{ duration: reducedMotion ? 0 : 450, transition: 'slide-up' }}>
      <Button color="red" loading={logoutMutation.isPending} onClick={() => logoutMutation.mutate()}>Выйти</Button>
    </Modal>
  </div>;
}

export function AppearancePage() {
  const { preferences, setPreferences } = useAppearance();
  const [metric, setMetric] = useState<'all' | 'actual' | 'forecast'>('all');
  return <div className="feature-page">
    <ScreenTitle title="Оформление" back="/settings" />
    <section className="product-card feature-page">
      <div className="settings-row"><b>Предпросмотр</b><small>{preferences.lite ? 'Облегчённый режим' : 'Обычный режим'}</small></div>
      <div className="appearance-preview">
        <header><img src={productShield} alt="" /><b>Т-Подписки</b><img src={settingsIcon} alt="" /></header>
        <div className="product-card">
          <div className="settings-row"><b>Расходы на подписки</b><small>Декабрь</small></div>
          <FadeSwap valueKey={metric}><strong className="overview-total">{metric === 'actual' ? '1 792 ₽' : metric === 'forecast' ? '≈ 698 ₽' : '≈ 2 490 ₽'}</strong></FadeSwap>
          <p className="overview-total-caption">{metric === 'all' ? 'Прогноз на месяц' : metric === 'actual' ? 'Уже списано' : 'Ожидается'}</p>
          <div className="overview-bar"><span style={{width:'72%'}} /></div>
          <div className="overview-split">
            <button type="button" aria-pressed={metric==='actual'} onClick={() => setMetric(metric === 'actual' ? 'all' : 'actual')}>Уже списано<strong>1 792 ₽</strong></button>
            <button type="button" aria-pressed={metric==='forecast'} onClick={() => setMetric(metric === 'forecast' ? 'all' : 'forecast')}>Ожидается<strong>≈ 698 ₽</strong></button>
          </div>
          <div className="appearance-preview-row"><span><small>Следующее списание</small>VK Музыка</span><strong>229 ₽</strong></div>
          <div className="appearance-preview-row"><span>Мои подписки</span><strong>06</strong></div>
        </div>
        <div className="appearance-preview-nav" aria-hidden="true">{[['Главная',homeIcon],['Подписки',subscriptionsIcon],['Календарь',calendarIcon],['Находки',findingsIcon]].map(([label, icon]) => <span key={label}><img src={icon} alt="" />{label}</span>)}</div>
      </div>
      <small className="muted">Нажми «Списано» или «Ожидается»</small>
    </section>
    <section className="product-card feature-page"><b>Стиль приложения</b><div className="segments">{(['firm','classic'] as const).map(brand => <button key={brand} type="button" aria-pressed={preferences.brand===brand} onClick={()=>setPreferences({...preferences,brand})}>{brand==='firm'?'Фирменный':'Классический'}</button>)}</div>
      <b>Цветовая тема</b><div className="segments">{(['light','dark','system'] as const).map(tone => <button key={tone} type="button" aria-pressed={preferences.tone===tone} onClick={()=>setPreferences({...preferences,tone})}>{tone==='light'?'Светлая':tone==='dark'?'Тёмная':'Системная'}</button>)}</div></section>
    <section className="product-card"><Switch label="Облегчённый режим" description="Те же функции, без анимаций" checked={preferences.lite} onChange={event => setPreferences({...preferences,lite:event.currentTarget.checked})} /></section>
  </div>;
}
