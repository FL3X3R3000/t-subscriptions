import homeWave from '../../assets/entry/result/home-wave.svg';
import { useQuery } from '@tanstack/react-query';
import { monthNow } from '../../shared/lib/format';
import { useAccount } from '../auth/Session';
import { useEngine } from './useEngine';
import { Button } from '@mantine/core';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import shield from '../../assets/entry/result/shield.svg';
import badge from '../../assets/entry/result/badge.svg';
import confirmedIcon from '../../assets/entry/result/confirmed.svg';
import findingIcon from '../../assets/entry/result/finding.svg';
import { ResultCascade, cascadeMotion } from './ResultCascade';
import { outgoingTracks, resultTracks } from './publicationMotion';
import { sceneMotion, useScenePlayback } from './sceneMotion';

const plural = new Intl.PluralRules('ru');

type ResultCounts = { confirmed: number; findings: number };

export function FirstResult({ confirmed, findings, reducedMotion }: ResultCounts & { reducedMotion: boolean }) {
  const cascading = useScenePlayback(reducedMotion, 2497);
  const [requested, setRequested] = useState(false);
  const navigate = useNavigate();
  const { account, client } = useAccount();
  const { data: engine } = useEngine();
  const month = monthNow(engine?.calendar_timezone);
  const calendar = useQuery({
    queryKey: [account, 'home-calendar', month],
    queryFn: ({ signal }) => client.calendar(month, signal),
    staleTime: 30_000,
  });
  const ready = !!calendar.data || calendar.isError;

  useEffect(() => {
    if (!requested || !ready) return;
    navigate('/', { replace: true, state: {
      fromFirstResult: true,
      resultBridge: reducedMotion || document.hidden ? undefined : { confirmed, findings },
    } });
  }, [requested, ready, reducedMotion, confirmed, findings, navigate]);

  return <ResultScene confirmed={confirmed} findings={findings} cascading={cascading} waiting={requested} onOpen={() => setRequested(true)} />;
}

export function FirstResultBridge({ counts }: { counts: ResultCounts }) {
  return <div className="first-result-bridge" aria-hidden="true" inert>
    <ResultScene {...counts} leaving />
  </div>;
}

function ResultScene({ confirmed, findings, cascading = false, leaving = false, waiting = false, onOpen }: ResultCounts & {
  cascading?: boolean;
  leaving?: boolean;
  waiting?: boolean;
  onOpen?: () => void;
}) {
  const transition = (part: Exclude<keyof typeof outgoingTracks, 'shield'>) => {
    if (cascading) return cascadeMotion(resultTracks[part]);
    if (leaving) return sceneMotion(outgoingTracks[part], 1.8);
    return { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } };
  };

  const findingLabel = { one: 'новая находка', few: 'новые находки', many: 'новых находок' };
  const counted = plural.select(findings);
  const findingSummary = findings === 0
    ? 'Новых находок пока нет'
    : `${findings} ${findingLabel[counted === 'one' || counted === 'few' ? counted : 'many']}`;
  const confirmedCategory = plural.select(confirmed);
  const confirmedLabel = confirmedCategory === 'one' ? 'подписка' : confirmedCategory === 'few' ? 'подписки' : 'подписок';
  const canLeave = !cascading && !leaving && !waiting;

  return (
    <section className={leaving ? 'entry-screen result-leaving' : 'entry-screen'} data-entry-phase={leaving ? undefined : cascading ? 'publication' : 'first-result'}>
      {leaving && <><div className="result-bridge-background" /><img src={homeWave} alt="" className="result-bridge-wave" /></>}
      <div className="result-layout">
        {cascading && <ResultCascade />}
        <motion.img
          className={cascading ? 'result-shield result-shield-cascade' : 'result-shield'}
          src={shield}
          alt=""
          {...(cascading ? cascadeMotion(resultTracks.shield)
            : leaving ? sceneMotion(outgoingTracks.shield, 1.8)
              : { initial: false as const, animate: { x: 0, y: 0, scale: 1 }, transition: { duration: 0 } })}
        />
        {cascading && (
          <motion.p className="session-status result-stage-status" role="status" {...cascadeMotion(resultTracks.status)}>
            Анализ завершён
          </motion.p>
        )}
        <motion.p className="result-welcome" {...transition('welcome')}>Добро пожаловать!</motion.p>
        <motion.div className="result-badge" aria-hidden="true" {...transition('badge')}><img src={badge} alt="" /></motion.div>
        <div className="result-copy">
          <motion.h1 {...transition('title')}>Всё готово!</motion.h1>
          <motion.p {...transition('subtitle')}>Операции проанализированы</motion.p>
        </div>
        <motion.div className="result-confirmed" {...transition('confirmed')}>
          <strong>{confirmed}</strong>
          <span>{confirmedLabel}<br />{confirmedCategory === 'one' ? 'подтверждена' : 'подтверждено'}</span>
          <img src={confirmedIcon} alt="" />
        </motion.div>
        <motion.div className="result-findings" {...transition('findings')}>
          <img src={findingIcon} alt="" />
          <div>
            <strong>{findingSummary}</strong>
            <p>{findings > 0 ? 'Регулярные платежи, которые ещё предстоит подтвердить.' : 'Список пока пуст.'}</p>
          </div>
        </motion.div>
        <div className="result-actions">
          <motion.div {...transition('button')}>
            <Button
              className="entry-cta"
              component={Link}
              to="/"
              aria-disabled={!canLeave}
              tabIndex={canLeave ? undefined : -1}
              onClick={event => {
                event.preventDefault();
                if (canLeave) onOpen?.();
              }}
            >
              {waiting ? 'Открываем главную…' : 'На главную'}
            </Button>
          </motion.div>
          <motion.p {...transition('footnote')}>Демонстрационные данные</motion.p>
        </div>
      </div>
    </section>
  );
}
