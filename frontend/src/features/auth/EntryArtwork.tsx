import { motion } from 'motion/react';
import ai from '../../assets/entry/ai.svg';
import aiIntroFrame from '../../assets/entry/ai-intro-frame.svg';
import aiRestFrame from '../../assets/entry/ai-rest-frame.svg';
import background from '../../assets/entry/background.svg';
import cinema from '../../assets/entry/cinema.svg';
import cloud from '../../assets/entry/cloud.svg';
import connections from '../../assets/entry/connections.svg';
import games from '../../assets/entry/games.svg';
import mediaBackplate from '../../assets/entry/media-backplate.svg';
import mediaFrame from '../../assets/entry/media-frame.svg';
import mediaIntroFrame from '../../assets/entry/media-intro-frame.svg';
import music from '../../assets/entry/music.svg';
import network from '../../assets/entry/network.svg';
import shield from '../../assets/entry/shield.svg';
import shieldMask from '../../assets/entry/shield-mask.svg';

import { useEntryPalette } from './entryPalette';

export const entryDuration = 2.88;

// Figma 517:2814. Icons and their frames share one opacity track.
const sideTimes = [0, 0.1962, 0.2344, 0.2743, 0.4861, 1];
const lowerTimes = [0, 0.217, 0.2552, 0.2951, 0.4861, 1];

export const entryPorts = [
  { name: 'cinema', icon: cinema, x: 30, y: 180, offsetX: 15.4272, offsetY: 13.704, times: sideTimes },
  { name: 'music', icon: music, x: 288, y: 180, offsetX: 14.5008, offsetY: 13.5984, times: sideTimes },
  { name: 'cloud', icon: cloud, x: 36, y: 304, offsetX: 15.072, offsetY: 21.9648, times: lowerTimes },
  { name: 'games', icon: games, x: 282, y: 304, offsetX: 15.1152, offsetY: 24, times: lowerTimes },
  { name: 'ai', icon: ai, x: 159, y: 112, offsetX: 13.65, offsetY: 13.65, times: [0, 0.1719, 0.2101, 0.25, 0.4861, 1] },
] as const;

export function EntryBackdrop({ routes = connections }: { routes?: string }) {
  const asset = useEntryPalette();
  return (
    <>
      <img src={asset('background', background)} alt="" />
      <img src={asset('network', network)} alt="" style={{ left: -20, top: -20 }} />
      <img src={asset('connections', routes)} alt="" />
    </>
  );
}

export function EntryArtwork({ intro }: { intro: boolean }) {
  const asset = useEntryPalette();
  return (
    <div className="entry-artwork" aria-hidden="true">
      <EntryBackdrop />
      {entryPorts.map(({ name, icon, x, y, offsetX, offsetY, times }) => {
        const restFrame = icon === ai ? aiRestFrame : mediaFrame;
        const introFrame = icon === ai ? aiIntroFrame : mediaIntroFrame;
        return (
          <div className="entry-port" key={icon} style={{ left: x, top: y }}>
            <img src={asset('media-backplate', mediaBackplate)} alt="" style={{ left: 1.5, top: 1.5 }} />
            <motion.div
              className="entry-port-art"
              initial={intro ? { opacity: 0.055 } : false}
              animate={{ opacity: intro ? [0.055, 0.055, 0.69, 0.44, 0.16, 0.16] : 0.16 }}
              transition={intro ? {
                duration: entryDuration,
                times: [...times],
                ease: ['easeInOut', 'easeInOut', 'easeInOut', 'easeInOut', 'linear'],
              } : { duration: 0 }}
            >
              {intro && <img src={asset(name === 'ai' ? 'ai-rest-frame' : 'media-frame', introFrame)} alt="" />}
              <img src={asset(name, icon)} alt="" style={{ left: offsetX, top: offsetY }} />
            </motion.div>
            {!intro && <img src={asset(name === 'ai' ? 'ai-rest-frame' : 'media-frame', restFrame)} alt="" />}
          </div>
        );
      })}
      <img src={asset('shield-mask', shieldMask)} alt="" style={{ left: 160.5, top: 251.67 }} />
      <motion.img
        src={asset('shield', shield)}
        alt=""
        style={{ left: 149, top: 244 }}
        initial={intro ? { opacity: 0.15 } : false}
        animate={{ opacity: intro ? [0.15, 0.32, 1, 1] : 1 }}
        transition={intro ? {
          duration: entryDuration,
          times: [0, 0.0278, 0.0833, 1],
          ease: ['easeInOut', 'easeInOut', 'linear'],
        } : { duration: 0 }}
      />
    </div>
  );
}
