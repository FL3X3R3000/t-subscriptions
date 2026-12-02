import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { useAppearance } from '../../theme/Appearance';

export function FadeSwap({ valueKey, children, className }: { valueKey: string; children: ReactNode; className?: string }) {
  const { reducedMotion } = useAppearance();
  if (reducedMotion) return <div className={className}>{children}</div>;
  return <AnimatePresence mode="wait" initial={false}>
    <motion.div key={valueKey} className={className} initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: .2925, ease: 'easeOut' } }}
      exit={{ opacity: 0, transition: { duration: .1575, ease: 'easeIn' } }}>
      {children}
    </motion.div>
  </AnimatePresence>;
}
