import { Badge, Button, Card, Group, Stack, Text } from '@mantine/core';
import type { Series } from '../../api/types';
import { classificationNames, periodNames, rub } from '../../shared/lib/format';
const reasons: Record<string, string> = {
  matched_operations: 'Совпавшие операции', date_alignment: 'Совпадение по датам',
  recognized_subscription: 'Известная подписка', digital_subscription_description: 'Признак подписки в описании',
  digital_merchant: 'Цифровой сервис', renewal_signal: 'Признак продления', digital_mcc: 'Цифровая категория MCC',
};
export function SeriesCard({ item, onConfirm, busy }: { item: Series; onConfirm?: () => void; busy?: boolean }) {
  return <Card withBorder radius="lg" padding="lg"><Stack gap="sm">
    <Group justify="space-between" align="start"><Text fw={700} size="lg">{item.name}</Text><Text fw={700}>{rub(item.price_minor)}</Text></Group>
    <Text size="sm" c="dimmed">{periodNames[item.period]}</Text>
    {item.status === 'pending' && item.classification && <Badge variant="light">{classificationNames[item.classification]}</Badge>}
    {item.status === 'inactive' && <Badge color="gray">Неактивна</Badge>}
    {item.status === 'active' && <Badge color="teal">Активна</Badge>}
    {item.status === 'pending' && <>
      <Text size="sm">Регулярность: {item.regularity_score == null ? 'Недостаточно данных' : `${item.regularity_score}/100`}</Text>
      <Text size="sm">Признаки цифровой подписки: {item.subscription_score}/100</Text>
      {item.reasons.map((reason, i) => <Text key={i} size="xs" c="dimmed">{reasons[reason.code] || reason.code}{reason.count != null ? `: ${reason.count}` : ''}{reason.points != null ? ` (+${reason.points})` : ''}</Text>)}
    </>}
    {item.status === 'active' && item.next_charge && <Text size="sm">Прогноз: {item.next_charge.expected_on} · {rub(item.next_charge.amount_minor)}</Text>}
    {onConfirm && item.allowed_actions.includes('confirm') && <Button onClick={onConfirm} disabled={busy}>Подтвердить</Button>}
  </Stack></Card>;
}
