import { Box, SimpleGrid, Text, UnstyledButton } from '@mantine/core';
import type { CalendarEvent } from '../../api/types';
export function MonthGrid({ month, grouped, selected, onSelect }: { month: string; grouped: Record<string, CalendarEvent[]>; selected: string | null; onSelect: (date: string | null) => void }) {
  const [year, m] = month.split('-').map(Number);
  const offset = (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return <SimpleGrid cols={7} spacing={4} verticalSpacing={4}>
    {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => <Text key={day} size="xs" ta="center" c="dimmed">{day}</Text>)}
    {Array.from({ length: offset }, (_, i) => <Box key={`empty-${i}`} />)}
    {Array.from({ length: days }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, '0')}`;
      const events = grouped[date] || [];
      return <UnstyledButton key={date} p={6} mih={54} bd="1px solid var(--mantine-color-default-border)" bdrs="sm" bg={selected === date ? 'var(--mantine-color-yellow-light)' : undefined} aria-label={`${date}, событий: ${events.length}`} aria-pressed={selected === date} onClick={() => onSelect(selected === date ? null : date)}>
        <Text fw={600} ta="center" size="sm">{i + 1}</Text>
        {events.length > 0 && <Text ta="center" size="xs" c="dimmed">{events.length} соб.</Text>}
      </UnstyledButton>;
    })}
  </SimpleGrid>;
}
