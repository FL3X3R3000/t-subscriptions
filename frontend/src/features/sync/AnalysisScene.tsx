import { motion } from 'motion/react';
import importIndicator from '../../assets/entry/import/indicator.svg';
import arcs from '../../assets/entry/analysis/arcs.svg';
import dot from '../../assets/entry/analysis/dot.svg';
import halo from '../../assets/entry/analysis/halo.svg';
import rim from '../../assets/entry/analysis/rim.svg';
import scanMask from '../../assets/entry/analysis/scan-mask.svg';
import shield from '../../assets/entry/analysis/shield.svg';
import signal from '../../assets/entry/analysis/signal.svg';
import backplate from '../../assets/entry/media-backplate.svg';
import outline from '../../assets/entry/session/port-outline.svg';
import routes from '../../assets/entry/session/routes.svg';
import shieldMask from '../../assets/entry/session/shield-mask.svg';
import { EntryBackdrop, entryPorts } from '../auth/EntryArtwork';
import { analysisDots, analysisHalos, analysisIcons, analysisRims, analysisSignals, analysisTracks } from './publicationMotion';
import { sceneMotion, useScenePlayback } from './sceneMotion';

function track(value: Parameters<typeof sceneMotion>[0]) {
  return sceneMotion(value, 3.3);
}

export function AnalysisScene({ reducedMotion, onComplete, fromImport = false }: {
  reducedMotion: boolean;
  onComplete?: () => void;
  fromImport?: boolean;
}) {
  const playing = useScenePlayback(reducedMotion, 2300, onComplete);
  const blend = fromImport && playing;
  return (
    <section className="entry-screen" data-entry-phase="analysis">
      <div className="entry-layout">
        <div className="entry-artwork" aria-hidden="true">
          <EntryBackdrop routes={routes} />
          {playing && analysisHalos.map(({ id, xy: [left, top], track: value }) => (
            <motion.img key={id} src={halo} alt="" style={{ left, top }} {...track(value)} />
          ))}
          {playing && analysisSignals.map(({ id, xy: [left, top], track: value }) => (
            <motion.img key={id} src={signal} alt="" style={{ left, top }} {...track(value)} />
          ))}
          <img src={shieldMask} alt="" style={{ left: 168, top: 260 }} />
          {entryPorts.map(({ name, icon, x, y, offsetX, offsetY }, i) => (
            <div className="entry-port" key={name} style={{ left: x, top: y }}>
              <img src={backplate} alt="" style={{ left: 1.5, top: 1.5 }} />
              <img src={outline} alt="" style={{ left: 1, top: 1 }} />
              {playing
                ? <motion.img src={rim} alt="" {...track(analysisRims[i])} />
                : <img src={rim} alt="" style={{ opacity: reducedMotion ? 0.38 : 0.15 }} />}
              {playing
                ? <motion.img src={icon} alt="" style={{ left: offsetX, top: offsetY }} {...track(analysisIcons[i])} />
                : <img src={icon} alt="" style={{ left: offsetX, top: offsetY, opacity: reducedMotion ? 0.82 : 0.72 }} />}
            </div>
          ))}
          {blend && <motion.img src={importIndicator} alt="" style={{ left:159, top:441 }} initial={{opacity:1}} animate={{opacity:0}} transition={{duration:.26}} />}
          {playing ? (
            <>
              <motion.img className="session-shield" src={shield} alt="" {...track(analysisTracks.shield)} />
              <motion.div style={{ position: 'absolute', left:159, top:441 }} initial={blend ? {opacity:0} : false} animate={{opacity:1}} transition={{duration:.26}}>
              <motion.div {...track(analysisTracks.indicator)}>
                {analysisDots.map(({ id, xy: [left, top], track: value }) => (
                  <motion.img key={id} src={dot} alt="" style={{ left, top }} {...track(value)} />
                ))}
              </motion.div>
              </motion.div>
              <motion.img className="analysis-arcs" src={arcs} alt="" style={{ left: 147, top: 242 }} {...track(analysisTracks.arcs)} />
              <div className="analysis-scan-mask" style={{ maskImage: `url("${scanMask}")` }}>
                <motion.div className="analysis-scan" {...track(analysisTracks.scan)} />
              </div>
            </>
          ) : <img className="session-shield" src={shield} alt="" style={{ opacity: reducedMotion ? 0.9 : 0.72 }} />}
        </div>
        {blend && <motion.p aria-hidden="true" className="session-status" initial={{opacity:1}} animate={{opacity:0}} transition={{duration:.24}}>Получаем операции</motion.p>}
        <motion.p className="session-status" role="status" initial={blend ? {opacity:0} : false} animate={{opacity:1}} transition={{duration:.24}}>Анализируем операции</motion.p>
      </div>
    </section>
  );
}
