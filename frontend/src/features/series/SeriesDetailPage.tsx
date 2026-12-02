import ring from '../../assets/product/payment-ring.svg';
import { Button, Loader, Modal, TextInput } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useState, type FormEvent } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import type { ActionInput } from '../../api/types';
import { FadeSwap } from '../../shared/ui/FadeSwap';
import { ErrorNotice } from '../../shared/ui/ErrorNotice';
import { ServiceIcon } from '../../shared/ui/ServiceIcon';
import { ScoreRing } from '../../shared/ui/ScoreRing';
import { ScreenTitle } from '../../shared/ui/ScreenTitle';
import { classificationNames, periodNames, rub } from '../../shared/lib/format';
import { useAppearance } from '../../theme/Appearance';
import { useAccount } from '../auth/Session';
import { useEngine } from '../sync/useEngine';
import { useSeriesAction } from './useSeriesAction';

type Action = ActionInput['action'];
const titles: Record<Action, string> = {
  confirm: 'Подтвердить', reject: 'Отклонить', clear_rejection: 'Вернуть к рассмотрению',
  hide: 'Скрыть подписку', unhide: 'Вернуть подписку', rename: 'Переименовать',
  set_forecast: 'Сумма прогноза', clear_forecast: 'Сбросить ручную сумму',
};
const sheetIcons: Record<Action,string> = { rename:'✎', hide:'⊘', unhide:'↶', confirm:'✓', reject:'×', clear_rejection:'↶', set_forecast:'₽', clear_forecast:'↶' };
const status = { active: 'Активна', inactive: 'Неактивна', hidden: 'Скрыта', rejected: 'Отклонена', pending: 'На проверке' };
const kinds = { charge: 'Списано', refund: 'Возврат', forecast: 'Ожидается' };
const reasonLabels: Record<string, string> = {
  matched_operations: 'Найдено связанных операций', date_alignment: 'Совпадение по расчётным периодам',
  recognized_subscription: 'Известная подписка', digital_subscription_description: 'Признак подписки в описании',
  digital_merchant: 'Цифровой сервис', renewal_signal: 'Признак продления', digital_mcc: 'Цифровая категория',
};
const validSource = /^\/(?:$|(?:subscriptions|findings|archive|calendar)(?:\?|$))/;
const shortMonths = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const shortDay = (iso: string) => `${Number(iso.slice(8,10))} ${shortMonths[Number(iso.slice(5,7)) - 1]}`;
const plural = new Intl.PluralRules('ru');
const chargeForms: Record<string, string> = { one: 'списание', few: 'списания', many: 'списаний' };
const formatDay = (date: string) => new Date(date + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function SeriesDetailPage() {
  const { seriesId = '' } = useParams();
  const location = useLocation();
  const { account, client } = useAccount();
  const { reducedMotion } = useAppearance();
  const engine = useEngine();
  const [history, setHistory] = useState<'operations' | 'prices'>('operations');
  const [measure, setMeasure] = useState(false);
  const [panel, setPanel] = useState<Action | 'menu' | null>(null);
  const [value, setValue] = useState('');
  const [validation, setValidation] = useState('');
  const query = useQuery({ queryKey: [account, 'series', seriesId], queryFn: ({ signal }) => client.series(seriesId, signal) });
  const action = useSeriesAction();
  const item = query.data;
  const source = location.state?.source;
  const localToday = new Date().toLocaleDateString('sv-SE', { timeZone: engine.data?.calendar_timezone ?? 'Asia/Omsk' });
  const expected = item?.next_charge?.expected_on;
  const daysUntil = expected ? Math.round((Date.parse(expected) - Date.parse(localToday)) / 86_400_000) : null;
  const timeLabel = daysUntil === null ? 'Без прогноза' : daysUntil < 0 ? 'Ожидается' : daysUntil === 0 ? 'Сегодня'
    : new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(daysUntil);
  const back = typeof source === 'string' && validSource.test(source) ? source : item?.status === 'pending' ? '/findings' : item?.status === 'hidden' || item?.status === 'rejected' ? `/archive?view=${item.status}` : '/subscriptions';

  const charges = item?.history.filter(x => x.kind === 'charge').sort((a,b) => a.date.localeCompare(b.date)) ?? [];
  const tariffs = [...(item?.price_history ?? [])].sort((a,b) => b.starts_on.localeCompare(a.starts_on));

  function open(next: Action | 'menu') {
    action.reset();
    setValidation('');
    setValue(next === 'rename' ? item?.name ?? '' : next === 'set_forecast' && item?.manual_forecast_minor != null ? `${BigInt(item.manual_forecast_minor) / 100n},${String(BigInt(item.manual_forecast_minor) % 100n).padStart(2,'0')}` : '');
    setPanel(next);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!item || !panel || panel === 'menu' || !item.allowed_actions.includes(panel)) return;
    const body: ActionInput = { action: panel, version: item.version };
    if (panel === 'rename') {
      body.name = value.trim();
      if (!body.name) return setValidation('Введите название');
    }
    if (panel === 'set_forecast') {
      const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());
      const amount = match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0')) : 0n;
      if (amount <= 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) return setValidation('Введите положительную сумму с точностью до копеек');
      body.forecast_amount_minor = Number(amount);
    }
    action.mutate({ id: item.id, body }, { onSuccess: () => setPanel(null) });
  }

  return <div className="feature-page series-detail-page">
    <ScreenTitle title={item?.status === 'pending' ? 'О находке' : 'О подписке'} back={back}
      action={item?.allowed_actions.length ? <button className="screen-icon" type="button" onClick={() => open('menu')} aria-label="Управление"><span className="menu-dots" aria-hidden="true"><i /><i /><i /></span></button> : undefined} />
    <ErrorNotice error={query.error} retry={() => void query.refetch()} />
    {query.isPending && <Loader aria-label="Загружаем данные подписки" />}
    {item && <>
      <section className={item.status === 'pending' ? "product-card detail-hero finding-detail" : "product-card detail-hero"}>
        <header><ServiceIcon service={item.service_key} /><div><h2>{item.name}</h2><small>{item.status === 'pending' ? periodNames[item.period] : `${status[item.status]} · ${periodNames[item.period].toLowerCase()}`}</small></div>
          {item.status === 'pending' && <strong>{rub(item.price_minor)}</strong>}</header>
        {item.status === 'pending' ? <>
          {item.classification && <p className="muted finding-detail-class">{classificationNames[item.classification]}</p>}
          <div className="detail-scores">
            {([['Регулярность списаний', item.regularity_score], ['Признаки подписки', item.subscription_score]] as const).map(([label, score]) =>
              <div key={label} className="detail-score"><ScoreRing value={score} />{label}</div>)}
          </div>
          <div className="detail-reasons"><strong>Основания оценки</strong><ul>{item.reasons.map((reason, i) => <li key={i}>{reasonLabels[reason.code] ?? 'Признак регулярного платежа'}{reason.count == null ? '' : ` · ${reason.count}`}</li>)}</ul></div>
        </> : <>
          <button type="button" className={item.next_charge || measure ? "detail-ring" : "detail-ring detail-ring-empty"} onClick={() => setMeasure(current => !current)} aria-label="Переключить метрику">
            <img src={ring} alt="" />
            <FadeSwap className="detail-ring-label" valueKey={measure ? 'price' : 'date'}><small>{measure ? 'Распознанная стоимость' : item.next_charge ? 'Ожидаемое списание' : 'Следующее списание'}</small>
            <strong>{measure ? rub(item.price_minor) : timeLabel}</strong>
            {!measure && item.next_charge && <b>{rub(item.next_charge.amount_minor)}</b>}
            <small>⇄ Переключить</small></FadeSwap>
          </button>
          <div className="detail-scores"><div className="detail-fact"><small>Последнее списание</small><b>{item.history.find(event => event.kind === 'charge')?.date ? formatDay(item.history.find(event => event.kind === 'charge')!.date) : '—'}</b></div>
            <div className="detail-fact"><small>Ожидаемая дата</small><b>{item.next_charge ? formatDay(item.next_charge.expected_on) : '—'}</b></div></div>
          {item.manual_forecast_minor !== null && <p className="muted">Указано вручную · {rub(item.manual_forecast_minor)}</p>}
          {item.possible_price_change && <p className="muted">Возможное изменение тарифа</p>}
        </>}
      </section>
      {item.status === 'pending' && <section className="product-card fingerprint">
        <header><h2>Платёжный отпечаток</h2><span>{charges.length} {chargeForms[plural.select(charges.length)] ?? chargeForms.many}</span></header>
        {charges.length ? <div className="payment-timeline" style={{ '--payment-count': charges.length } as React.CSSProperties}>
          {charges.map((event,i) => <Fragment key={event.id}>
            {i > 0 && <small className="payment-gap">{Math.round((Date.parse(event.date) - Date.parse(charges[i-1].date)) / 86_400_000)} дн.</small>}
            <div className="payment-node">
              <div className="payment-stamp" aria-hidden="true">{Array.from({ length: 5 }, (_, mark) => <i key={mark} />)}</div>
              <span className="payment-point" aria-hidden="true" />
              <time dateTime={event.date}>{shortDay(event.date)}</time>
            </div>
          </Fragment>)}
        </div> : <p className="muted">Списаний пока нет</p>}
      </section>}
      {item.status !== 'pending' && <div className="segments">
        <button type="button" aria-pressed={history === 'operations'} onClick={() => setHistory('operations')}>Операции</button>
        <button type="button" aria-pressed={history === 'prices'} onClick={() => setHistory('prices')}>История тарифов</button>
      </div>}
      <section className="product-card detail-history">
        {item.status === 'pending' && <h2>История операций</h2>}
        <FadeSwap valueKey={item.status === 'pending' ? 'operations' : history}>
        {(item.status === 'pending' || history === 'operations')
          ? item.history.length ? item.history.map(event => <details key={event.id}><summary><span>{formatDay(event.date)}<small>{kinds[event.kind]}</small></span><b>{rub(event.amount_minor)}</b></summary><p>{event.amount_source === 'manual' ? 'Указано вручную' : (event.description || event.name)}{event.expected_on && event.expected_on !== event.date ? ` · ожидалось ${formatDay(event.expected_on)}` : ''}</p></details>) : <p className="muted">Операций пока нет</p>
          : tariffs.length ? tariffs.map((price,index) => {
            const previous = tariffs[index+1];
            const delta = previous ? price.amount_minor - previous.amount_minor : null;
            return <div className="tariff-line" key={price.starts_on}>
              <small>{formatDay(price.starts_on)}</small>
              {previous && <div><small>Было</small><b>{rub(previous.amount_minor)}</b></div>}
              <div><small>{previous ? 'Стало' : 'Стоимость'}</small><strong>{rub(price.amount_minor)}</strong></div>
              {delta !== null && <span className="tariff-delta">{delta > 0 ? '+' : ''}{rub(delta)}</span>}
            </div>;
          }) : <p className="muted">История тарифов пока пуста</p>}
      </FadeSwap></section>
      {item.status === 'pending' && <footer className="detail-actions">{(['reject', 'confirm'] as const).filter(key => item.allowed_actions.includes(key)).map(key => <button key={key} type="button" className={key === 'confirm' ? 'product-primary' : 'product-soft'} onClick={() => open(key)}>{titles[key]}</button>)}
        <small>До подтверждения не учитывается в расходах</small></footer>}
    </>}
    <Modal opened={panel !== null && !!item} onClose={() => { if (!action.isPending) setPanel(null); }} title={panel === 'menu' || !panel ? 'Управление' : titles[panel]}
      portalProps={{ target: ".phone-screen" }} lockScroll={false} overlayProps={{ backgroundOpacity: 0.38 }} closeButtonProps={{ "aria-label": "Закрыть" }} closeOnClickOutside={!action.isPending} closeOnEscape={!action.isPending} withCloseButton={!action.isPending}
      classNames={{ inner: 'phone-sheet-inner', overlay: 'phone-sheet-overlay', content: 'phone-sheet' }}
      transitionProps={{ duration: reducedMotion ? 0 : 450, transition: 'slide-up' }}>
      {item && panel === 'menu' ? <div className="sheet-actions"><p className="muted">{item.name}</p>{(['rename','hide','unhide','reject','confirm','clear_rejection','set_forecast','clear_forecast'] as const).filter(key => item.allowed_actions.includes(key)).map(key => <button type="button" key={key} onClick={() => open(key)}><span className="sheet-action-icon" aria-hidden="true">{sheetIcons[key]}</span>{titles[key]} <span aria-hidden="true">›</span></button>)}</div>
        : <form onSubmit={submit} className="sheet-actions">
            <p className="muted">{item?.name}</p>
            {(panel === 'rename' || panel === 'set_forecast') && <TextInput autoFocus label={panel === 'rename' ? 'Название' : 'Сумма в рублях'} maxLength={panel === 'rename' ? 80 : 20} inputMode={panel === 'rename' ? 'text' : 'decimal'} value={value} error={validation} onChange={event => setValue(event.currentTarget.value)} />}
            <ErrorNotice error={action.error} />
            <Button className="product-primary" loading={action.isPending} type="submit">{panel === 'rename' || panel === 'set_forecast' ? 'Сохранить' : panel && panel !== 'menu' ? titles[panel] : 'Подтвердить'}</Button>
          </form>}
    </Modal>
  </div>;
}
