import { Alert, Button, Stack } from '@mantine/core';
export function ErrorNotice({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return <Alert color="red" title="Не удалось выполнить запрос"><Stack gap="xs">
    {error instanceof Error ? error.message : String(error)}
    {retry && <Button variant="light" color="red" onClick={retry}>Повторить запрос</Button>}
  </Stack></Alert>;
}
