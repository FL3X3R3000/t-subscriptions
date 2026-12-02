import { Loader } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { ErrorNotice } from '../../shared/ui/ErrorNotice';
import { ScreenTitle } from '../../shared/ui/ScreenTitle';
import { classificationNames, periodNames, rub } from '../../shared/lib/format';
import { useAccount } from '../auth/Session';
import { useEngine } from '../sync/useEngine';
import { useSeriesAction } from '../series/useSeriesAction';
import { ServiceIcon } from '../../shared/ui/ServiceIcon';

const formatMonth = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' });

export function SeriesListPage({ view }: { view: 'findings' | 'subscriptions' | 'archive' }) {
  const { client, account } = useAccount();
  const location = useLocation();
  const engine = useEngine();
  const [params, setParams] = useSearchParams();
  const mutation = useSeriesAction();
  const isFindings = view === 'findings';
  const isArchive = view === 'archive';
  const inactive = params.get('tab') === 'inactive';
  const archived = params.get('view') === 'rejected' ? 'rejected' : 'hidden';
  const sort = params.get('sort') === 'price' ? 'price' : 'date';
  const kind = isArchive ? archived : 'main';
  const source = location.pathname + location.search;
  const query = useQuery({
    queryKey: isFindings ? [account, 'findings'] : kind === 'main' ? [account, 'subscriptions'] : [account, 'subscriptions', kind],
    queryFn: ({ signal }) => isFindings ? client.findings(signal) : client.subscriptions(signal, kind),
    enabled: !!engine.data?.last_published_at,
  });
  const timeline = view === 'subscriptions' && !inactive && sort === 'date';
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: engine.data?.calendar_timezone ?? 'Asia/Omsk' });
  const calendar = useQuery({ queryKey: [account,'home-calendar',today.slice(0,7)], queryFn: ({signal}) => client.calendar(today.slice(0,7),signal), enabled: !!engine.data?.last_published_at && timeline });
  const todayEvents = calendar.data?.events.filter(event => event.date === today);
  const items = query.data ?? [];
  const visible = isArchive || isFindings ? items : items.filter(item => item.status === (inactive ? 'inactive' : 'active'));
  const groups = new Map<string, typeof visible>();
  if (timeline) {
    for (const item of [...visible].sort((a,b) => (a.next_charge?.expected_on ?? '9999').localeCompare(b.next_charge?.expected_on ?? '9999'))) {
      const month = item.next_charge?.expected_on.slice(0,7) ?? '';
      const group = groups.get(month) ?? [];
      group.push(item);
      groups.set(month, group);
    }
  } else {
    groups.set('', sort === 'price' && view === 'subscriptions' ? [...visible].sort((a,b) => (b.price_minor ?? -1) - (a.price_minor ?? -1)) : visible);
  }
  function change(key: string, value: string) {
    setParams(previous => { const next = new URLSearchParams(previous); next.set(key,value); return next; }, { replace: true });
  }
  if (engine.data && !engine.data.last_published_at) return <Navigate to="/sync" replace />;

  return <div className="feature-page">
    <ScreenTitle title={isFindings ? 'Находки' : isArchive ? 'Архив' : 'Подписки'}
      subtitle={isFindings ? 'Возможные подписки' : isArchive ? undefined : 'Ваши регулярные платежи'}
      back={isArchive ? '/subscriptions' : undefined}
      action={isFindings && query.data ? <strong className="screen-count">{String(items.length).padStart(2,'0')}</strong>
        : view === 'subscriptions' ? <Link className="product-soft" to="/archive">Архив　›</Link> : undefined} />
    {!isFindings && <div className="segments">
      <button type="button" aria-pressed={isArchive ? archived === 'hidden' : !inactive} onClick={() => change(isArchive ? 'view' : 'tab',isArchive ? 'hidden' : 'active')}>{isArchive ? 'Скрытые' : `Активные ${String(items.filter(x=>x.status==='active').length).padStart(2,'0')}`}</button>
      <button type="button" aria-pressed={isArchive ? archived === 'rejected' : inactive} onClick={() => change(isArchive ? 'view' : 'tab',isArchive ? 'rejected' : 'inactive')}>{isArchive ? 'Отклонённые' : `Неактивные ${String(items.filter(x=>x.status==='inactive').length).padStart(2,'0')}`}</button>
    </div>}
    {isArchive && <p className="muted">{archived === 'hidden' ? 'Будущие списания скрыты, прошлые операции остаются в календаре.' : 'Отклонённые подписки исключены из календаря и расходов.'}</p>}
    {view === 'subscriptions' && !inactive && <label className="list-order">Порядок подписок<select aria-label="Порядок подписок" value={sort} onChange={event => change('sort',event.currentTarget.value)}><option value="date">По дате</option><option value="price">По стоимости</option></select></label>}
    <ErrorNotice error={engine.error} retry={() => void engine.refetch()} />
    <ErrorNotice error={query.error} retry={() => void query.refetch()} />
    <ErrorNotice error={mutation.error} />
    {timeline && todayEvents && <div className="dated-card"><span className="list-date accent-date"><b>{Number(today.slice(-2))}</b><small>{new Date(today+'T12:00Z').toLocaleDateString('ru-RU',{month:'short',timeZone:'UTC'}).replace('.','')}</small></span>
      <section className="product-card series-list-card"><b>Сегодня</b>{todayEvents.length ? todayEvents.map(event => <Link key={event.id} className="today-event" to={`/series/${event.subscription_id}`} state={{source}}>
        <span>{event.name} · {event.kind === 'forecast' ? 'Ожидается' : event.kind === 'refund' ? 'Возврат' : 'Списано'}</span><b>{rub(event.amount_minor)}</b>
      </Link>) : <small>На сегодня событий нет</small>}</section></div>}
    {query.isPending && !query.isError && <Loader aria-label="Загружаем данные" />}
    {query.data && !visible.length && <section className="product-card muted">{isFindings ? 'Новых находок пока нет' : isArchive ? 'В этом разделе пока пусто' : inactive ? 'Нет неактивных подписок' : 'Нет подтверждённых подписок'}</section>}
    {[...groups].filter(([, rows]) => rows.length).map(([month, rows]) => {
      const cards = rows.map(item => {
        const date = item.next_charge?.expected_on;
        return <div key={item.id} className={timeline && date ? 'dated-card' : undefined}>
        {timeline && date && <span className="list-date"><b>{Number(date.slice(-2))}</b><small>{new Date(date+'T12:00Z').toLocaleDateString('ru-RU',{month:'short',timeZone:'UTC'}).replace('.','')}</small></span>}
        <article className={isFindings ? 'product-card finding-card' : 'product-card series-list-card'} key={item.id}>
        <Link className="series-row" to={`/series/${item.id}`} state={{ source }}>
          <ServiceIcon service={item.service_key} />
          <span><b>{item.name}</b><small>{periodNames[item.period]}</small></span><strong>{rub(item.next_charge ? item.next_charge.amount_minor : item.price_minor)}</strong><span>›</span>
        </Link>
        {isFindings && <>
          <small>{item.classification ? classificationNames[item.classification] : 'Возможная подписка'}</small>
          <div className="finding-scores">{[['Регулярность списаний', item.regularity_score], ['Признаки подписки', item.subscription_score]].map(([label, score]) =>
            <div key={label}><small>{label}</small><strong>{score ?? '—'}</strong> <small>/ 100</small><meter min={0} max={100} value={Number(score ?? 0)} /></div>)}</div>
          <div className="finding-actions">{(['reject','confirm'] as const).filter(action => item.allowed_actions.includes(action)).map(action =>
            <button type="button" disabled={mutation.isPending} key={action} onClick={() => mutation.mutate({ id: item.id, body: { action, version: item.version } })}>{action === 'confirm' ? '✓ Подтвердить' : '× Отклонить'}</button>)}</div>
        </>}
        {!isFindings && <small>{item.next_charge ? new Date(item.next_charge.expected_on+'T12:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}) : isArchive ? archived === 'hidden' ? 'Скрытая' : 'Отклонённая' : 'Без прогноза'}</small>}
      </article></div>;
      });
      return view === 'subscriptions' && !inactive && sort === 'date'
        ? <details className="series-group" key={month} open><summary>{month ? formatMonth.format(new Date(month + '-01T12:00Z')) : 'Без прогноза'} <small>{rows.length}　⌄</small></summary>{cards}</details>
        : <div className="feature-page" key={month}>{cards}</div>;
    })}
    {mutation.data?.status === 'active' && isFindings && <Link className="product-soft" to={`/calendar${mutation.data.history[0] ? '?month=' + mutation.data.history[0].date.slice(0,7) : ''}`}>Открыть календарь списаний</Link>}
  </div>;
}
