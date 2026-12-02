export function rub(value: number | null | undefined) {
  if (value == null) return 'Сумма неизвестна';
  const minor = BigInt(value);
  const absolute = minor < 0n ? -minor : minor;
  const whole = new Intl.NumberFormat('ru-RU').format(absolute / 100n);
  const decimals = absolute % 100n;
  return `${minor < 0n ? '−' : ''}${whole}${decimals ? ',' + String(decimals).padStart(2, '0') : ''} ₽`;
}
export function monthNow(timeZone = 'Asia/Omsk') {
  const parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone }).formatToParts(new Date());
  return `${parts.find(p => p.type === 'year')!.value}-${parts.find(p => p.type === 'month')!.value}`;
}
export const periodNames = { weekly: 'Еженедельно', biweekly: 'Раз в две недели', monthly: 'Ежемесячно' };
export const classificationNames = { early: 'Ранняя находка', likely: 'Вероятная подписка', ambiguous: 'Неоднозначная находка' };
