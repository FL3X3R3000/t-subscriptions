import { Loader } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAccount } from '../auth/Session';
import { useEngine } from '../sync/useEngine';
import { ApiError } from '../../api/client';
import { useOnline } from './useOnline';
import { cacheCalendar, readSavedCalendar } from './cache';
import { monthNow, rub } from '../../shared/lib/format';
import { ErrorNotice } from '../../shared/ui/ErrorNotice';
import { ScreenTitle } from '../../shared/ui/ScreenTitle';
import type { CalendarEvent } from '../../api/types';

const validMonth = /^(19[0-9]{2}|20[0-9]{2}|2100)-(0[1-9]|1[0-2])$/;
const kinds = { charge: 'Списано', refund: 'Возврат', forecast: 'Ожидается' };
const weekdays = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const dateAt = (value: string) => new Date(value + 'T12:00:00Z');
const monthLabel = new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
const dayLabel = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
function moveMonth(month: string, delta: number) {
  const date = dateAt(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0,7);
}

export function CalendarPage() {
  const { client, account } = useAccount();
  const engine = useEngine();
  const location = useLocation();
  const online = useOnline();
  const [params, setParams] = useSearchParams();
  const requested = params.get('month') ?? '';
  const zone = engine.data?.calendar_timezone ?? 'Asia/Omsk';
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:zone});
  const month = validMonth.test(requested) ? requested : monthNow(zone);
  const [year,index] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year,index,0)).getUTCDate();
  const day = params.get('day');
  const validDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) && day.startsWith(month + '-') && Number(day.slice(-2)) >= 1 && Number(day.slice(-2)) <= days;
  const selected = validDay ? day : today.startsWith(month) ? today : month + '-01';
  const chosen = params.get('focus');
  const focus = chosen === 'actual' || chosen === 'forecast' ? chosen : 'all';
  const offset = (dateAt(month + '-01').getUTCDay()+6)%7;
  const calendar = useQuery({ queryKey: [account,'calendar',month], queryFn: async ({signal}) => {
    const data = await client.calendar(month,signal);
    if (!signal.aborted) cacheCalendar(account,data);
    return data;
  }});
  const offline = !online || calendar.isError && (!(calendar.error instanceof ApiError) || calendar.error.status === 503);
  const saved = offline ? readSavedCalendar(account) : null;
  const data = offline ? saved?.month === month ? saved : undefined : calendar.data;
  const filtered = data?.events.filter(event => focus === 'all' || (focus === 'forecast' ? event.kind === 'forecast' : event.kind !== 'forecast')) ?? [];
  const selectedEvents = filtered.filter(event => event.date === selected);
  const amountKnown = selectedEvents.every(event => event.amount_minor !== null);
  const total = amountKnown ? selectedEvents.reduce((sum,event) => sum + (event.kind === 'refund' ? -1 : 1) * (event.amount_minor ?? 0),0) : null;
  function setView(nextMonth: string, nextDay?: string, nextFocus = focus) {
    if (!validMonth.test(nextMonth)) return;
    setParams({ month: nextMonth, ...(nextDay && {day:nextDay}), ...(nextFocus !== 'all' && {focus:nextFocus}) });
  }
  function toggle(value: 'actual'|'forecast') { setView(month,selected,focus === value ? 'all' : value); }
  function eventRow(event: CalendarEvent) {
    const content = <><span className="service-icon">{event.kind === 'refund' ? '↶' : event.kind === 'forecast' ? '◷' : '↗'}</span><span><b>{event.name}</b><small>{kinds[event.kind]}{event.amount_source === 'manual' ? ' · Указано вручную' : ''}</small></span><strong>{event.kind === 'refund' ? '+' : ''}{rub(event.amount_minor)}</strong></>;
    return offline ? <div className="series-row" key={event.id}>{content}</div>
      : <Link className="series-row" key={event.id} to={`/series/${event.subscription_id}`} state={{source:location.pathname+location.search}}>{content}<span>›</span></Link>;
  }

  return <div className={offline ? 'feature-page calendar-offline' : 'feature-page'}>
    <ScreenTitle title="Календарь" subtitle={offline ? 'Офлайн-календарь' : 'Списания и ожидаемые платежи'} />
    {calendar.isPending && <Loader />}
    {!offline && <ErrorNotice error={calendar.error} retry={() => void calendar.refetch()} />}
    {offline && <section className="product-card feature-page">
      <b>{data ? 'Офлайн · изменения доступны после подключения' : saved ? 'Этот месяц не сохранён' : 'Сохранённого календаря пока нет'}</b>
      {data && <small className="muted">Сохранено {new Date(data.offline_snapshot.saved_at).toLocaleString('ru-RU',{timeZone:zone})}</small>}
      {!data && saved && <button className="product-soft" type="button" onClick={()=>setView(saved.month)}>Открыть сохранённый месяц</button>}
      <button className="product-soft" type="button" onClick={()=>void calendar.refetch()}>Проверить подключение</button>
    </section>}
    {data && <>
      {data.stale && !offline && <p className="muted" role="status">Календарь может быть неактуален</p>}
      <section className="product-card calendar-month">
        <header className="settings-row"><button type="button" className="screen-icon" aria-label="Предыдущий месяц" onClick={()=>setView(moveMonth(month,-1))}>‹</button><h2>{monthLabel.format(dateAt(month+'-01')).replace(/ г\.$/,'')}</h2><button type="button" className="screen-icon" aria-label="Следующий месяц" onClick={()=>setView(moveMonth(month,1))}>›</button></header>
        <div className="calendar-totals">
          <button type="button" aria-pressed={focus==='actual'} onClick={()=>toggle('actual')}><small>Фактические расходы</small><strong>{rub(data.totals.actual_minor)}</strong></button>
          <button type="button" aria-pressed={focus==='forecast'} onClick={()=>toggle('forecast')}><small>Ожидаемые расходы</small><strong>{data.totals.forecast_known_minor ? '≈ ' : ''}{rub(data.totals.forecast_known_minor)}</strong></button>
        </div>
        {data.totals.forecast_unknown_count>0 && <small className="muted">Без суммы · {data.totals.forecast_unknown_count}</small>}
        {data.totals.forecast_manual_count > 0 && <small className="muted">Прогноз включает ручную сумму</small>}
        <div className="calendar-grid">
          {weekdays.map(label=><small className="muted" key={label}>{label}</small>)}
          {Array.from({length:offset},(_,i)=><span key={`blank-${i}`} />)}
          {Array.from({length:days},(_,i)=>{
            const key=month+'-'+String(i+1).padStart(2,'0');
            const events=new Set(filtered.filter(x=>x.date===key).map(x=>x.kind));
            return <button type="button" key={key} aria-label={dayLabel.format(dateAt(key))} aria-pressed={key===selected} onClick={()=>setView(month,key)}>{i+1}<small className="calendar-markers">{[...events].map(kind=><i key={kind} data-kind={kind} />)}</small></button>;
          })}
        </div>
        <div className="calendar-legend"><span>● Списано</span><span>◦ Ожидается</span><span>↶ Возврат</span></div>
      </section>
      <section className="product-card calendar-day">
        <header><span className="calendar-date"><strong>{Number(selected.slice(-2))}</strong><small>{dayLabel.format(dateAt(selected)).replace(/^\d+\s/,'')}</small></span><div><small>{selected === today ? 'Сегодня' : dayLabel.format(dateAt(selected))}</small><b>{rub(total)}</b></div></header>
        {selectedEvents.length ? selectedEvents.map(eventRow) : <p className="muted">Нет событий на этот день</p>}
      </section>
    </>}
  </div>;
}
