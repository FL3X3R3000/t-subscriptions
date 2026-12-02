import { Alert, Badge, Button, Card, Group, Loader, Stack, Text, Title } from '@mantine/core';
import { useAppearance } from '../../theme/Appearance';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { EntryFailure } from '../auth/EntryFailure';
import { useAccount } from '../auth/Session';
import { commandKey, useEngine } from './useEngine';
import { ErrorNotice } from '../../shared/ui/ErrorNotice';
import type { Run } from '../../api/types';
import { AnalysisScene } from './AnalysisScene';
import { FirstResult } from './FirstResult';
import { ImportScene } from './ImportScene';
const labels = { queued: 'В очереди', running: 'Выполняется', succeeded: 'Завершено', failed: 'Ошибка', partial: 'Частично' };
function RunStatus({ title, run }: { title: string; run: Run | null }) {
  return <Card withBorder><Group justify="space-between"><Text fw={600}>{title}</Text><Badge color={run?.status === 'failed' ? 'red' : run?.status === 'partial' ? 'orange' : run?.status === 'succeeded' ? 'teal' : 'gray'}>{run ? labels[run.status] : 'Не начато'}</Badge></Group>
    {run?.error && <Text mt="xs" size="sm" c="dimmed">{run.error.message}</Text>}
  </Card>;
}
export function SyncPage() {
  const { client, account } = useAccount();
  const queryClient = useQueryClient();
  const engine = useEngine(true);
  const state = engine.data;
  const autoStarted = useRef(false);
  const retryingSync = useRef<string | null>(null);
  const { state: navigationState } = useLocation();
  const navigationType = useNavigationType();
  const [firstFlow, setFirstFlow] = useState(() => navigationType === 'REPLACE' && navigationState?.firstImport === true);
  const [presentImport, setPresentImport] = useState(firstFlow);
  const [importAnimationFinished, setImportAnimationFinished] = useState(false);
  const finishImportAnimation = useCallback(() => setImportAnimationFinished(true), []);
  const [analysisAnimationFinished, setAnalysisAnimationFinished] = useState(false);
  const finishAnalysisAnimation = useCallback(() => setAnalysisAnimationFinished(true), []);
  const { reducedMotion } = useAppearance();
  const mutation = useMutation({
    mutationFn: async (command: { kind: 'sync' | 'analysis' | 'retry'; runId?: string }) => {
      const receipt = commandKey(account, `${command.kind}:${command.runId || ''}`);
      const accepted = command.kind === 'retry' ? await client.retry(command.runId!, receipt.key) : command.kind === 'analysis' ? await client.analyze(receipt.key) : await client.sync(receipt.key);
      receipt.acknowledge();
      return accepted;
    },
    onSettled: async () => { await queryClient.invalidateQueries({ queryKey: [account] }); },
  });
  const { mutate } = mutation;
  useEffect(() => {
    if (!state || engine.isFetching || engine.isError || autoStarted.current) return;
    autoStarted.current = true;
    if (!state.last_published_at && !state.latest_sync && !state.latest_analysis && !state.active_runs.length) {
      setFirstFlow(true);
      setPresentImport(true);
      mutate({ kind: 'sync' });
    }
  }, [state, engine.isFetching, engine.isError, mutate]);

  const runId = state?.active_runs[0]?.id ?? mutation.data?.run_id;
  const run = useQuery({
    queryKey: [account, 'run', runId],
    queryFn: ({ signal }) => client.run(runId!, signal),
    enabled: !!runId,
    refetchInterval: query => {
      const status = query.state.data?.status;
      return !status || status === 'queued' || status === 'running' ? 1500 : false;
    },
  });
  const busy = mutation.isPending || !!state?.active_runs.length ||
    run.data?.status === 'queued' || run.data?.status === 'running';
  const failed = state?.latest_sync?.status === 'failed' ? state.latest_sync : state?.latest_analysis?.status === 'failed' ? state.latest_analysis : null;
  const published = !!state?.last_published_at && !state.has_unpublished_data;
  const partial = state?.latest_analysis?.status === 'partial';
  const findings = useQuery({
    queryKey: [account, 'findings'],
    queryFn: ({ signal }) => client.findings(signal),
    enabled: published && !busy,
  });
  const subscriptions = useQuery({
    queryKey: [account, 'subscriptions'],
    queryFn: ({ signal }) => client.subscriptions(signal),
    enabled: published && !busy,
  });
  const importFailed = state?.latest_sync?.status === 'failed' || (run.data?.kind === 'sync' && run.data.status === 'failed');
  const importSucceeded = state?.latest_sync?.status === 'succeeded' || (run.data?.kind === 'sync' && run.data.status === 'succeeded');
  const importError = importFailed || engine.isError || mutation.isError || run.isError;
  const showImport = presentImport && !importError && (!importSucceeded || !importAnimationFinished);

  useEffect(() => {
    if (importError || (importSucceeded && importAnimationFinished)) setPresentImport(false);
  }, [importAnimationFinished, importError, importSucceeded]);

  useEffect(() => {
    if (!retryingSync.current || !state?.latest_sync || state.latest_sync.id === retryingSync.current) return;
    retryingSync.current = null;
    if (state.latest_sync.status !== 'failed') {
      setImportAnimationFinished(false);
      setPresentImport(true);
    }
  }, [state?.latest_sync]);

  if (firstFlow && failed && !published) {
    return <EntryFailure kind={failed.kind} busy={mutation.isPending} retry={failed.retryable ? () => {
      if (failed.kind === 'sync') retryingSync.current = failed.id;
      setAnalysisAnimationFinished(false);
      mutate({ kind: 'retry', runId: failed.id });
    } : undefined} />;
  }

  if (showImport) {
    return <ImportScene reducedMotion={reducedMotion} onComplete={finishImportAnimation} />;
  }

  const analysisRun = state?.latest_analysis ?? (run.data?.kind === 'analysis' ? run.data : null);
  const linkedAnalysis = state?.latest_sync?.analysis_run_id;
  const firstAnalysis = firstFlow && importSucceeded && (analysisRun || linkedAnalysis);
  const fullResult = analysisRun?.status === 'succeeded' && published && !busy;
  const resultError = findings.isError || subscriptions.isError;
  const awaitingFirstResult = !fullResult || !analysisAnimationFinished || !findings.data || !subscriptions.data;
  if (firstAnalysis && !importError && !failed && !partial && !resultError) {
    if (awaitingFirstResult) {
      return <AnalysisScene reducedMotion={reducedMotion} onComplete={finishAnalysisAnimation} fromImport />;
    }
    return <FirstResult confirmed={subscriptions.data.length} findings={findings.data.length} reducedMotion={reducedMotion} />;
  }

  return <Stack gap="md" maw={680} mx="auto" p={16}>
    <Title order={1}>Синхронизация</Title><Text c="dimmed">Импортируем демо-операции, анализируем и публикуем найденные подписки.</Text>
    <ErrorNotice error={engine.error} retry={() => void engine.refetch()} />
    <ErrorNotice error={mutation.error} />
    <ErrorNotice error={run.error} retry={() => void run.refetch()} />
    {!state && engine.isPending && <Loader />}
    {state && <>
      <RunStatus title="Импорт операций" run={state.latest_sync} />
      <RunStatus title="Анализ и публикация" run={state.latest_analysis} />
      {busy && <Group><Loader size="sm" /><Text>Обработка данных…</Text></Group>}
      {state.has_unpublished_data && state.last_sync_at && <Alert color="yellow">Импорт сохранён. Новые результаты ещё не опубликованы.</Alert>}
      {failed && <Alert color="red">{failed.error?.message || 'Задача не выполнена.'}</Alert>}
      {partial && published && <Alert color="orange">Опубликована только часть результатов анализа.</Alert>}
      {published && !busy && <>
        <ErrorNotice error={findings.error} retry={() => void findings.refetch()} />
        <ErrorNotice error={subscriptions.error} retry={() => void subscriptions.refetch()} />
        {!partial && !failed && <Title order={2}>Всё готово!</Title>}
        {subscriptions.data && <Text>Подтверждённые подписки · {subscriptions.data.length}</Text>}
        {findings.data && <Text>Новые находки · {findings.data.length}</Text>}
        <Button component={Link} to="/">{partial || failed ? 'Открыть доступные результаты' : 'На главную'}</Button>
      </>}
      {failed?.retryable && <Button variant="light" disabled={busy || engine.isError} onClick={() => mutation.mutate({ kind: 'retry', runId: failed.id })}>Повторить {failed.kind === 'analysis' ? 'анализ' : 'импорт'}</Button>}
      {!busy && !failed && state.last_sync_at && !published && <Button disabled={engine.isError} onClick={() => mutation.mutate({ kind: 'analysis' })}>Запустить анализ</Button>}
      <Button variant={published ? 'light' : 'filled'} disabled={busy || engine.isError || !!failed?.retryable || (!!state.last_sync_at && !published && !failed)} onClick={() => mutation.mutate({ kind: 'sync' })}>{state.last_sync_at ? 'Новая синхронизация' : 'Загрузить демо-операции'}</Button>
      {state.last_published_at && (!published || busy) && <Button component={Link} to="/" variant="subtle">Открыть предыдущую публикацию</Button>}
    </>}
  </Stack>;
}
