import { Button } from '@mantine/core';
import { EntryArtwork } from './EntryArtwork';

const copy = {
  session: { title: 'Не удалось войти', body: 'Попробуйте войти в демо ещё раз.', action: 'Повторить вход' },
  expired: { title: 'Сессия истекла', body: 'Войдите в демо, чтобы продолжить.', action: 'Войти в демо' },
  sync: { title: 'Не удалось получить операции', body: 'Попробуйте загрузить операции ещё раз.', action: 'Повторить получение' },
  analysis: { title: 'Не удалось завершить анализ', body: 'Операции получены. Повторите только анализ.', action: 'Повторить анализ' },
};

export function EntryFailure({ kind, retry, busy }: { kind: keyof typeof copy; retry?: () => void; busy?: boolean }) {
  const state = copy[kind];
  return <section className="entry-screen" data-entry-phase={`error-${kind}`}>
    <div className="entry-layout">
      <EntryArtwork intro={false} />
      <p className="entry-brand">Т-Подписки</p>
      <div className="entry-copy entry-failure" role="alert"><h1>{state.title}</h1><p>{state.body}</p></div>
      <div className="entry-actions">
        {retry && <Button className="entry-cta" onClick={retry} loading={busy}>{state.action}</Button>}
        <p>Демо-режим · без ввода банковских данных</p>
      </div>
    </div>
  </section>;
}
