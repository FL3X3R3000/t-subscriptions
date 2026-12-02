import '@fontsource/inter/cyrillic-400.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/cyrillic-600.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/onest/cyrillic-800.css';
import '@fontsource/onest/latin-800.css';
import { Button } from '@mantine/core';
import { useAppearance } from '../../theme/Appearance';
import { useMutation } from '@tanstack/react-query';
import { motion, type TargetAndTransition } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from '../../api/client';
import { AnalysisScene } from '../sync/AnalysisScene';
import { ImportScene } from '../sync/ImportScene';
import { EntryArtwork, entryDuration } from './EntryArtwork';
import { EntryFailure } from './EntryFailure';
import { SessionCheck } from './SessionCheck';
import { useSession } from './Session';
import './login.css';

const actionTime = 1560;
let hasEntered = false;

function reveal(intro: boolean, start: number, end: number, rise = false): TargetAndTransition {
  if (!intro) return { opacity: 1, y: 0, transition: { duration: 0 } };

  return {
    opacity: [0, 0, 1, 1],
    ...(rise && { y: [5, 5, 0, 0] }),
    transition: { duration: entryDuration, times: [0, start, end, 1], ease: ['linear', 'easeOut', 'linear'] },
  };
}

export function LoginPage() {
  const [params] = useSearchParams();
  const { reducedMotion } = useAppearance();

  if (import.meta.env.DEV && params.get('preview') === 'session-check') {
    return <SessionCheck reducedMotion={reducedMotion} />;
  }
  if (import.meta.env.DEV && params.get('preview') === 'import') {
    return <ImportScene reducedMotion={reducedMotion} />;
  }
  if (import.meta.env.DEV && params.get('preview') === 'analysis') {
    return <AnalysisScene reducedMotion={reducedMotion} />;
  }

  return <DemoLogin reducedMotion={reducedMotion} />;
}

function DemoLogin({ reducedMotion }: { reducedMotion: boolean }) {
  const { session, expired, signIn } = useSession();
  const navigate = useNavigate();
  const [playIntro, setPlayIntro] = useState(() => !hasEntered && !document.hidden);
  const [actionReady, setActionReady] = useState(false);
  const intro = playIntro && !reducedMotion;
  const request = useRef<AbortController>(null);
  const mutation = useMutation({ mutationFn: (signal: AbortSignal) => login(signal) });
  const [checkFinished, setCheckFinished] = useState(false);
  const finishCheck = useCallback(() => setCheckFinished(true), []);

  useEffect(() => () => request.current?.abort(), []);

  const credentials = mutation.data;
  useEffect(() => {
    if (!checkFinished || !credentials || !request.current || session) return;
    request.current = null;
    signIn(credentials);
    navigate('/sync', { replace: true, state: { firstImport: true } });
  }, [checkFinished, credentials, navigate, session, signIn]);

  function startLogin() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPlayIntro(false);
    setCheckFinished(false);
    mutation.mutate(controller.signal, {
      onError: () => { request.current = null; },
    });
  }

  useEffect(() => {
    if (session) return;
    hasEntered = true;

    if (reducedMotion) {
      setPlayIntro(false);
      return;
    }
    if (!intro) return;
    const finish = () => setPlayIntro(false);
    const onVisibilityChange = () => {
      if (document.hidden) finish();
    };
    const actionTimer = window.setTimeout(() => setActionReady(true), actionTime);
    const finishTimer = window.setTimeout(finish, entryDuration * 1000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(actionTimer);
      window.clearTimeout(finishTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [intro, reducedMotion, session]);

  // Keep the sign-in scene mounted until the router has committed /sync.
  if (mutation.isPending || mutation.isSuccess) {
    return <SessionCheck reducedMotion={reducedMotion} onComplete={finishCheck} fromEntry />;
  }
  if (session) return <Navigate to="/" replace />;
  if (mutation.isError) return <EntryFailure kind="session" retry={startLogin} />;
  if (expired) return <EntryFailure kind="expired" retry={startLogin} />;

  return (
    <main className="entry-screen">
      <div className="entry-layout">
        <EntryArtwork intro={intro} />
        <motion.p className="entry-brand" initial={intro ? { opacity: 0 } : false} animate={reveal(intro, 0.3299, 0.4236)}>
          Т-Подписки
        </motion.p>
        <div className="entry-copy">
          <motion.h1 initial={intro ? { opacity: 0, y: 5 } : false} animate={reveal(intro, 0.3993, 0.5417, true)}>
            Все подписки<br />под контролем
          </motion.h1>
          <motion.p initial={intro ? { opacity: 0, y: 5 } : false} animate={reveal(intro, 0.4479, 0.5417, true)}>
            Войдите в демо, чтобы<br />начать работу с подписками.
          </motion.p>
        </div>
        <div className="entry-actions">
          <motion.div initial={intro ? { opacity: 0 } : false} animate={reveal(intro, 0.4653, 0.5417)}>
            <Button
              className="entry-cta"
              disabled={intro && !actionReady}
              onClick={startLogin}
            >
              Войти в демо
            </Button>
          </motion.div>
          <motion.p initial={intro ? { opacity: 0 } : false} animate={reveal(intro, 0.4479, 0.5417)}>
            Демо-режим · без ввода банковских данных
          </motion.p>
        </div>
      </div>
    </main>
  );
}
