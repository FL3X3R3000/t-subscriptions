import { motion } from 'motion/react';
import check from '../../assets/entry/import/check.svg';
import backplate from '../../assets/entry/media-backplate.svg';
import background from '../../assets/entry/background.svg';
import network from '../../assets/entry/network.svg';
import outline from '../../assets/entry/session/port-outline.svg';
import routes from '../../assets/entry/session/routes.svg';
import mask from '../../assets/entry/session/shield-mask.svg';
import clean from '../../assets/entry/result/clean-background.svg';
import core from '../../assets/entry/result/core.svg';
import tail from '../../assets/entry/result/tail.svg';
import wave from '../../assets/entry/result/wave.svg';
import wavefront from '../../assets/entry/result/wavefront.svg';
import { entryPorts } from '../auth/EntryArtwork';
import { resultImpulses, resultPackets, resultPorts, resultTracks } from './publicationMotion';
import { sceneMotion, type SceneTrack } from './sceneMotion';

export function cascadeMotion(value: SceneTrack) {
  return sceneMotion(value, 3.497);
}

const centralPaths = [
  { x: 65, y: 214.27, width: 130.99, height: 77.47, length: 148.718, angle: -150.16 },
  { x: 194, y: 214.27, width: 130.99, height: 77.47, length: 148.718, angle: -29.84 },
  { x: 71.25, y: 288.15, width: 124.506, height: 53.706, length: 132.774, angle: 157.88 },
  { x: 194.25, y: 288.15, width: 124.506, height: 53.706, length: 132.774, angle: 22.12 },
  { x: 193, y: 148, width: 4, height: 142, length: 142, angle: -90 },
];

const ringPath = 'M35.8 1.3C54.8538 1.3 70.3 16.7462 70.3 35.8C70.3 54.8538 54.8538 70.3 35.8 70.3C16.7462 70.3 1.3 54.8538 1.3 35.8C1.3 16.7462 16.35 1.304 35.2 1.305';

export function ResultCascade() {
  return (
    <div className="entry-artwork" aria-hidden="true">
      <motion.div className="cascade-network" {...cascadeMotion(resultTracks.background)}>
        <img src={background} alt="" />
        <img src={network} alt="" style={{ left: -20, top: -20 }} />
      </motion.div>
      {centralPaths.map(({ x, y, width, height, length, angle }, i) => (
        <div key={angle} className="cascade-route" style={{ left: x, top: y, width, height }}>
          <div className="cascade-route-clip" style={{ width: length, transform: `rotate(${angle}deg)` }}>
            <motion.span {...cascadeMotion(resultImpulses[i])} />
          </div>
        </div>
      ))}
      <motion.img src={wave} alt="" style={{ left: 163, top: 258, maxWidth: 'none' }} {...cascadeMotion(resultTracks.wave)} />
      <motion.img src={routes} alt="" {...cascadeMotion(resultTracks.routes)} />
      {resultPackets.map(({ id, xy: [left, top], track, stretch }) => (
        <motion.div key={id} style={{ position: 'absolute', left, top, width: 18, height: 18 }} {...cascadeMotion(track)}>
          <motion.img src={tail} alt="" {...cascadeMotion(stretch)} />
          <img src={core} alt="" style={{ left: 2, top: 2 }} />
        </motion.div>
      ))}
      {entryPorts.map(({ name, icon, x, y, offsetX, offsetY }, i) => {
        const tracks = resultPorts[i];
        return (
          <motion.div className="entry-port" style={{ left: x, top: y }} key={name} {...cascadeMotion(resultTracks.background)}>
            <img src={backplate} alt="" style={{ left: 1.5, top: 1.5 }} />
            <motion.img src={outline} alt="" style={{ left: 1, top: 1 }} {...cascadeMotion(tracks.outline)} />
            <motion.svg width="71.6" height="71.6" viewBox="0 0 71.6 71.6" style={{ position: 'absolute', left: 0.2, top: 0.2 }} {...cascadeMotion(tracks.rim)}>
              <motion.path d={ringPath} fill="none" stroke="#51e6c8" strokeWidth="2.6" strokeLinecap="round" {...cascadeMotion(tracks.ring)} />
            </motion.svg>
            <motion.img src={icon} alt="" style={{ left: offsetX, top: offsetY }} {...cascadeMotion(tracks.icon)} />
            <motion.img src={check} alt="" style={{ left: 18, top: 22 }} {...cascadeMotion(tracks.check)} />
          </motion.div>
        );
      })}
      <motion.img src={mask} alt="" style={{ left: 168, top: 260 }} {...cascadeMotion(resultTracks.background)} />
      <motion.img src={clean} alt="" style={{ left: 163, top: 258 }} {...cascadeMotion(resultTracks.clear)} />
      <motion.img src={wavefront} alt="" style={{ left: 163, top: 258 }} {...cascadeMotion(resultTracks.front)} />
    </div>
  );
}
