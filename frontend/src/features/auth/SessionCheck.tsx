import { motion, type Transition } from 'motion/react';
import { useEffect, useState } from 'react';
import mediaBackplate from '../../assets/entry/media-backplate.svg';
import halo from '../../assets/entry/session/halo.svg';
import indicator from '../../assets/entry/session/indicator.svg';
import outline from '../../assets/entry/session/port-outline.svg';
import highlight from '../../assets/entry/session/port-highlight.svg';
import routes from '../../assets/entry/session/routes.svg';
import shield from '../../assets/entry/session/shield.svg';
import shieldLetter from '../../assets/entry/session/shield-letter.svg';
import shieldMask from '../../assets/entry/session/shield-mask.svg';
import shieldReduced from '../../assets/entry/session/shield-reduced.svg';
import signal from '../../assets/entry/session/signal.svg';
import { EntryBackdrop, entryPorts } from './EntryArtwork';

// Figma 595:3226. Only the pending tracks play while the request is unresolved.
const duration = 4.13;
const curve: [number, number, number, number] = [0.333, 0, 0.667, 1];
const tracks = {
  ai: {
    pulse: [0, 0.0678, 0.1211, 0.138, 0.2397, 1],
    fade: [0, 0.0194, 0.0557, 0.1743, 0.2155, 1],
    travel: [0, 0.0194, 0.1065, 0.1283, 0.2155, 1],
    x: 189, y: 259, dx: 0, dy: -91,
  },
  music: {
    pulse: [0, 0.092, 0.1453, 0.1622, 0.2639, 1],
    fade: [0, 0.0436, 0.0799, 0.1985, 0.2397, 1],
    travel: [0, 0.0436, 0.1308, 0.1525, 0.2397, 1],
    x: 210.69, y: 271.56, dx: 84.762, dy: -48.623,
  },
  games: {
    pulse: [0, 0.1162, 0.1695, 0.1864, 0.2881, 1],
    fade: [0, 0.0678, 0.1041, 0.2228, 0.2639, 1],
    travel: [0, 0.0678, 0.155, 0.1768, 0.2639, 1],
    x: 212.16, y: 293.41, dx: 75.754, dy: 30.794,
  },
  cloud: {
    pulse: [0, 0.1404, 0.1937, 0.2107, 0.3123, 1],
    fade: [0, 0.092, 0.1283, 0.247, 0.2881, 1],
    travel: [0, 0.092, 0.1792, 0.201, 0.2881, 1],
    x: 165.84, y: 293.41, dx: -75.754, dy: 30.794,
  },
  cinema: {
    pulse: [0, 0.1646, 0.2179, 0.2349, 0.3366, 1],
    fade: [0, 0.1162, 0.1525, 0.2712, 0.3123, 1],
    travel: [0, 0.1162, 0.2034, 0.2252, 0.3123, 1],
    x: 167.31, y: 271.56, dx: -84.762, dy: -48.623,
  },
};

function pulseTransition(times: number[]): Transition {
  return { duration, times, ease: ['linear', curve, 'linear', curve, 'linear'] };
}

const pulse = (rest: number, peak: number) => [rest, rest, peak, peak, rest, rest];
const travel = (delta: number) => [0, 0, delta, delta, 0, 0];
const shieldTransition: Transition = {
  duration,
  times: [0, 0.109, 0.247, 0.3462, 1],
  ease: [curve, curve, curve, 'linear'],
};

export function SessionCheck({
  reducedMotion,
  onComplete,
  fromEntry = false,
}: {
  reducedMotion: boolean;
  onComplete?: () => void;
  fromEntry?: boolean;
}) {
  const [interrupted, setInterrupted] = useState(() => document.hidden || reducedMotion);
  const animate = !reducedMotion && !interrupted;

  useEffect(() => {
    if (!onComplete) return;
    if (!animate) {
      onComplete();
      return;
    }
    // The following portion of the Figma timeline is the separate success phase.
    const timer = window.setTimeout(onComplete, 1430);
    return () => window.clearTimeout(timer);
  }, [animate, onComplete]);

  useEffect(() => {
    if (reducedMotion) {
      setInterrupted(true);
      return;
    }
    if (!animate) return;
    const onVisibilityChange = () => {
      if (document.hidden) setInterrupted(true);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [animate, reducedMotion]);

  return (
    <main className="entry-screen" data-entry-phase="session-check">
      <div className="entry-layout">
        <div className="entry-artwork" aria-hidden="true">
          <EntryBackdrop routes={routes} />
          {animate && entryPorts.map(({ name, x, y }) => (
            <motion.img
              key={name}
              src={halo}
              alt=""
              style={{ left: x - 12, top: y - 12 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: pulse(0, 0.46) }}
              transition={pulseTransition(tracks[name].pulse)}
            />
          ))}
          {animate && Object.entries(tracks).map(([name, track]) => {
            const movement = pulseTransition(track.travel);
            return (
              <motion.img
                key={name}
                src={signal}
                alt=""
                style={{ left: track.x, top: track.y }}
                initial={{ opacity: 0 }}
                animate={{ opacity: pulse(0, 1), x: travel(track.dx), y: travel(track.dy) }}
                transition={{ opacity: pulseTransition(track.fade), x: movement, y: movement }}
              />
            );
          })}
          {entryPorts.map(({ name, icon, x, y, offsetX, offsetY }) => (
            <div className="entry-port" key={name} style={{ left: x, top: y }}>
              <img src={mediaBackplate} alt="" style={{ left: 1.5, top: 1.5 }} />
              <img src={outline} alt="" style={{ left: 1, top: 1 }} />
              {animate && (
                <motion.img
                  src={highlight}
                  alt=""
                  initial={{ opacity: 0 }}
                  animate={{ opacity: pulse(0, 0.74) }}
                  transition={pulseTransition(tracks[name].pulse)}
                />
              )}
              <motion.img
                src={icon}
                alt=""
                style={{ left: offsetX, top: offsetY }}
                initial={{ opacity: 0.24 }}
                animate={{ opacity: animate ? pulse(0.24, 0.87) : 0.24 }}
                transition={animate ? pulseTransition(tracks[name].pulse) : { duration: 0 }}
              />
            </div>
          ))}
          <motion.div
            className="session-shield"
            initial={fromEntry && animate ? { scale: 92 / 72 } : false}
            animate={{ scale: 1 }}
            transition={{ duration: animate ? 0.42 : 0, ease: 'easeInOut' }}
          >
            <img src={shieldMask} alt="" style={{ left: 9, top: 6 }} />
            {animate ? (
              <motion.div
                initial={{ opacity: fromEntry ? 1 : 0.48 }}
                animate={{ opacity: [fromEntry ? 1 : 0.48, 0.64, 0.68, 0.48, 0.48] }}
                transition={shieldTransition}
              >
                <img src={shield} alt="" />
                <img src={shieldLetter} alt="" style={{ left: 22, top: 21 }} />
              </motion.div>
            ) : (
              <img src={shieldReduced} alt="" style={{ opacity: 0.48 }} />
            )}
          </motion.div>
          {animate && <img src={indicator} alt="" style={{ left: 159, top: 441 }} />}
        </div>
        <p className="session-status" role="status">
          {reducedMotion ? 'Проверяем сессию…' : 'Создаём демо-сессию…'}
        </p>
      </div>
    </main>
  );
}
