import { useEffect, useState } from 'react';
import type { TargetAndTransition, Transition } from 'motion/react';

export type SceneTrack = {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  tracks: Record<string, Transition>;
};

export function sceneMotion(track: SceneTrack, duration: number) {
  const transition: Transition = Object.fromEntries(
    Object.entries(track.tracks).map(([property, options]) => [property, { ...options, duration }]),
  );
  return { initial: track.initial, animate: track.animate, transition };
}

export function useScenePlayback(reducedMotion: boolean, durationMs: number, onComplete?: () => void) {
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (finished) return;
    const finish = () => {
      setFinished(true);
      onComplete?.();
    };
    if (reducedMotion || document.hidden) {
      finish();
      return;
    }
    const onVisibilityChange = () => {
      if (document.hidden) finish();
    };
    const timer = window.setTimeout(finish, durationMs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [durationMs, finished, onComplete, reducedMotion]);

  return !finished && !reducedMotion;
}
