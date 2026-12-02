import { Loader } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import calendarIcon from '../../assets/home/calendar-link.svg';
import chevron from '../../assets/home/chevron.svg';
import nextIcon from '../../assets/home/next.svg';
import scan from '../../assets/home/scan.svg';
import { FadeSwap } from '../../shared/ui/FadeSwap';
import { ErrorNotice } from '../../shared/ui/ErrorNotice';
import { rub } from '../../shared/lib/format';
import { useAccount } from '../auth/Session';
import { useEngine } from '../sync/useEngine';
import './home.css';

const dateLabel = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' });
const calendarDate = (key: string) => new Date(key + 'T00:00:00Z');
const labels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function HomePage() {
  const { client, account } = useAccount();
  const engine = useEngine();
  const published = !!engine.data?.last_published_at;
  const zone = engine.data?.calendar_timezone ?? 'Asia/Omsk';
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: zone });
  const month = today.slice(0, 7);
  const [selectedDay, selectDay] = useState<string>();
  const [focus, setFocus] = useState<'all' | 'actual' | 'forecast'>('all');
  const findings = useQuery({ queryKey: [account, 'findings'], queryFn: ({ signal }) => client.findings(signal), enabled: published });
  const subscriptions = useQuery({ queryKey: [account, 'subscriptions'], queryFn: ({ signal }) => client.subscriptions(signal), enabled: published });
  const calendar = useQuery({ queryKey: [account, 'home-calendar', month], queryFn: ({ signal }) => client.calendar(month, signal), enabled: published });
  const yesterday = calendarDate(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const previousDay = yesterday.toISOString().slice(0, 10);
  const day = selectedDay ?? (month === previousDay.slice(0, 7) &&
    yesterday.getUTCDay() !== 0 &&
    !calendar.data?.events.some(event => event.date === today) &&
    calendar.data?.events.some(event => event.date === previousDay && event.kind === 'charge')
    ? previousDay : today);
  const selectedMonth = day.slice(0, 7);
  const adjacent = useQuery({ queryKey: [account, 'home-calendar', selectedMonth], queryFn: ({ signal }) => client.calendar(selectedMonth, signal), enabled: published && selectedMonth !== month });

  if (engine.data && !published) return <Navigate to="/sync" replace />;
  const totals = calendar.data?.totals;
  const forecast = subscriptions.data?.flatMap(item => item.next_charge
    ? [{ ...item.next_charge, id: item.id, name: item.name, date: item.next_charge.is_waiting ? today : item.next_charge.expected_on }]
    : []).sort((a,b) => a.date.localeCompare(b.date))[0];
  const known = totals ? totals.actual_minor + totals.forecast_known_minor : null;
  const selectedCalendar = selectedMonth === month ? calendar : adjacent;
  const dayEvents = selectedCalendar.data?.events.filter(event => event.date === day);
  const weekStart = calendarDate(today);
  weekStart.setUTCDate(weekStart.getUTCDate() - (weekStart.getUTCDay() + 6) % 7);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setUTCDate(date.getUTCDate() + index);
    return date;
  });
  const calendarLink = `/calendar?month=${selectedMonth}&day=${day}`;
  function toggle(value: 'actual' | 'forecast') { setFocus(current => current === value ? 'all' : value); }

  return <div className="home-overview">
    <ErrorNotice error={engine.error} retry={() => void engine.refetch()} />
    {engine.isPending && <Loader />}
    {published && <>
      <section className="overview-card overview-finance">
        <header><h1>Расходы на подписки</h1><small>{monthLabel.format(calendarDate(today))}</small></header>
        <ErrorNotice error={calendar.error} retry={() => void calendar.refetch()} />
        {totals && <>
          <FadeSwap valueKey={focus}><strong className="overview-total">{focus === 'actual' ? rub(totals.actual_minor) : focus === 'forecast' ? rub(totals.forecast_known_minor) : rub(known)}</strong>
          <p className="overview-total-caption">{focus === 'actual' ? 'Уже списано' : focus === 'forecast' ? 'Ожидается' : 'Прогноз на месяц'}</p></FadeSwap>
          <div className="overview-bar" aria-hidden="true">{totals.actual_minor > 0 && known !== null && known > 0 &&
            <span style={{ width: `${Math.min(100, 100 * totals.actual_minor / known)}%` }} />}</div>
          <div className="overview-split">
            <button type="button" aria-pressed={focus === 'actual'} onClick={() => toggle('actual')}>Уже списано <strong>{rub(totals.actual_minor)}</strong></button>
            <button type="button" aria-pressed={focus === 'forecast'} onClick={() => toggle('forecast')}>Ожидается <strong>{rub(totals.forecast_known_minor)}</strong></button>
          </div>
          {totals.forecast_unknown_count > 0 && <small>Без суммы · {totals.forecast_unknown_count}</small>}
          <Link className="overview-row overview-next" to={forecast ? `/series/${forecast.id}` : calendarLink} state={{ source: "/" }}>
            <small>Следующее списание</small><span><img src={nextIcon} alt="" />{forecast ? `${forecast.name} · ${rub(forecast.amount_minor)}` : 'Нет ожидаемых списаний'}</span>
          </Link>
        </>}
        <ErrorNotice error={subscriptions.error} retry={() => void subscriptions.refetch()} />
        <Link className="overview-row overview-link" to="/subscriptions">
          <span>Мои подписки<small>{subscriptions.data?.length === 0 ? 'Нет подтверждённых подписок' : ''}</small></span>
          {subscriptions.data && <strong>{String(subscriptions.data.length).padStart(2, '0')}</strong>}<img src={chevron} alt="" />
        </Link>
      </section>
      <section className="overview-card overview-calendar">
        <header><h2>Календарь списаний</h2><Link to={calendarLink} aria-label="Открыть календарь"><img src={calendarIcon} alt="" /></Link></header>
        <small>{dateLabel.formatRange(week[0], week[6])}</small>
        <div className="overview-week">
          {week.map((date, index) => {
            const key = date.toISOString().slice(0, 10);
            const hasCharge = calendar.data?.events.some(event => event.date === key && event.kind === 'charge');
            const hasForecast = calendar.data?.events.some(event => event.date === key && event.kind === 'forecast');
            return <button key={key} type="button" aria-pressed={key === day} onClick={() => selectDay(key)}>
              <small>{labels[index]}</small><strong>{date.getUTCDate()}</strong>
              {hasCharge && <span className="overview-charge-dot" role="img" aria-label="Есть списания" />}
              {hasForecast && <span className="overview-forecast-dot" role="img" aria-label="Есть ожидаемые списания" />}
            </button>;
          })}
        </div>
        <small>{dateLabel.format(calendarDate(day))}</small>
        <ErrorNotice error={selectedCalendar.error} retry={() => void selectedCalendar.refetch()} />
        {dayEvents && <FadeSwap valueKey={day}><Link className="overview-day" to={calendarLink}>{dayEvents.length ? dayEvents.map(event => `${event.name} · ${rub(event.amount_minor)}`).join(', ') : 'Нет событий на этот день'}</Link></FadeSwap>}
      </section>
      <ErrorNotice error={findings.error} retry={() => void findings.refetch()} />
      <Link className="overview-card overview-link overview-findings" to="/findings">
        <img src={scan} alt="" /><span>Находки на проверку<small>Возможные подписки</small></span>
        {findings.data && <strong>{String(findings.data.length).padStart(2, '0')}</strong>}<img src={chevron} alt="" />
      </Link>
    </>}
  </div>;
}
