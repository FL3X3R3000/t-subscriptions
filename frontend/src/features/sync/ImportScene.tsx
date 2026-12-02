import { motion } from 'motion/react';
import analysisRim from '../../assets/entry/analysis/rim.svg';
import check from '../../assets/entry/import/check.svg';
import coreIncoming from '../../assets/entry/import/core-incoming.svg';
import coreInward from '../../assets/entry/import/core-inward.svg';
import indicator from '../../assets/entry/import/indicator.svg';
import shield from '../../assets/entry/import/shield.svg';
import tailIncoming from '../../assets/entry/import/tail-incoming.svg';
import tailInward from '../../assets/entry/import/tail-inward.svg';
import portBackplate from '../../assets/entry/media-backplate.svg';
import outline from '../../assets/entry/session/port-outline.svg';
import routes from '../../assets/entry/session/routes.svg';
import shieldMask from '../../assets/entry/session/shield-mask.svg';
import shieldReduced from '../../assets/entry/session/shield-reduced.svg';
import { EntryBackdrop, entryPorts } from '../auth/EntryArtwork';
import { importMotion, importPorts, importShield, importShieldMask, packetCores, packetTails } from './importMotion';
import { useScenePlayback } from './sceneMotion';

const importActiveMs = 6072;
const ringPath = 'M35.8 1.3C54.8538 1.3 70.3 16.7462 70.3 35.8C70.3 54.8538 54.8538 70.3 35.8 70.3C16.7462 70.3 1.3 54.8538 1.3 35.8C1.3 16.7462 16.35 1.304 35.2 1.305';
const arcPath = 'M34.5 0C53.5538 0 69 15.4462 69 34.5C69 53.5538 53.5538 69 34.5 69C15.4462 69 0 53.5538 0 34.5C0 15.4462 15.05 0.004 33.9 0.005';

function normalizePath(node: SVGPathElement | null) {
  node?.setAttribute('pathLength', '1');
}

export function ImportScene({
  reducedMotion,
  onComplete,
}: {
  reducedMotion: boolean;
  onComplete?: () => void;
}) {
  const animate = useScenePlayback(reducedMotion, importActiveMs, onComplete);

  return (
    <section className="entry-screen" data-entry-phase="import">
      <div className="entry-layout">
        <div className="entry-artwork" aria-hidden="true">
          <EntryBackdrop routes={routes} />
          {animate && packetTails.map(({ id, xy: [left, top], inward, track, stretch }) => (
            <motion.div key={id} style={{ position: 'absolute', left, top, width: 32, height: 32 }} {...importMotion(track)}>
              <motion.img src={inward ? tailInward : tailIncoming} alt="" {...importMotion(stretch)} />
            </motion.div>
          ))}
          {animate && packetCores.map(({ id, xy: [left, top], inward, track }) => (
            <motion.img
              key={id}
              src={inward ? coreInward : coreIncoming}
              alt=""
              style={{ left, top }}
              {...importMotion(track)}
            />
          ))}
          {entryPorts.map(({ name, icon, x, y, offsetX, offsetY }, index) => {
            const tracks = importPorts[index];
            return (
              <div className="entry-port" key={name} style={{ left: x, top: y }}>
                <img src={portBackplate} alt="" style={{ left: 1.5, top: 1.5 }} />
                <img src={outline} alt="" style={{ left: 1, top: 1 }} />
                {animate && (
                  <motion.svg width="71.6" height="71.6" viewBox="0 0 71.6 71.6"
                    style={{ position: 'absolute', left: 0.2, top: 0.2 }} {...importMotion(tracks.ringOpacity)}>
                    <motion.path ref={normalizePath} d={ringPath} fill="none" stroke="#51e6c8" strokeWidth="2.6"
                      strokeLinecap="round" {...importMotion(tracks.ring)} />
                  </motion.svg>
                )}
                <motion.img
                  src={icon}
                  alt=""
                  style={{ left: offsetX, top: offsetY, opacity: 0.24 }}
                  {...(animate ? importMotion(tracks.icon) : { animate: { opacity: reducedMotion ? 0.24 : 0.82 }, transition: { duration: 0 } })}
                />
                {!animate && !reducedMotion && <img src={analysisRim} alt="" style={{ opacity: 0.38 }} />}
                {animate && (
                  <motion.img src={check} alt="" style={{ left: 18, top: 22 }} {...importMotion(tracks.check)} />
                )}
                {animate && (
                  <motion.svg width="69" height="69" viewBox="0 0 69 69" overflow="visible"
                    style={{ position: 'absolute', left: 1.5, top: 1.5 }} {...importMotion(tracks.arcOpacity)}>
                    <motion.path ref={normalizePath} d={arcPath} fill="none" stroke="#51e6c8" strokeWidth="2.6"
                      strokeLinecap="round" {...importMotion(tracks.arc)} />
                  </motion.svg>
                )}
              </div>
            );
          })}
          <motion.img src={shieldMask} alt="" style={{ left: 168, top: 260 }}
            {...(animate ? importMotion(importShieldMask) : { animate: { scale: 1 } })} />
          {animate ? (
            <motion.img src={shield} className="session-shield" alt="" {...importMotion(importShield)} />
          ) : (
            <img src={reducedMotion ? shieldReduced : shield} className="session-shield" alt="" style={{ opacity: reducedMotion ? 0.48 : 0.9 }} />
          )}
          {!reducedMotion && <img src={indicator} alt="" style={{ left: 159, top: 441 }} />}
        </div>
        <p className="session-status" role="status">Получаем операции</p>
      </div>
    </section>
  );
}
