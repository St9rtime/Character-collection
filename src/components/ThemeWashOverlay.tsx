import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { Portal } from './Portal';

/**
 * Brief 250ms universe/character theme color wash when opening a universe or character.
 * Uses GPU-only opacity & transform and stays strictly non-interactive.
 */
export const ThemeWashOverlay: React.FC = () => {
  const { themeWash, settings } = useApp();
  const isHemat = !settings.animationsEnabled || settings.motionIntensity === 'hemat';

  if (isHemat) return null;

  const ox = themeWash?.origin?.x ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 180);
  const oy = themeWash?.origin?.y ?? (typeof window !== 'undefined' ? window.innerHeight / 2 : 180);
  const maxR =
    typeof window !== 'undefined'
      ? Math.ceil(Math.hypot(Math.max(ox, window.innerWidth - ox), Math.max(oy, window.innerHeight - oy)))
      : 1200;

  return (
    <Portal>
      <AnimatePresence>
        {themeWash && (
          <motion.div
            key={themeWash.key}
            aria-hidden="true"
            initial={
              themeWash.origin
                ? { opacity: 0.34, clipPath: `circle(0px at ${ox}px ${oy}px)` }
                : { opacity: 0 }
            }
            animate={
              themeWash.origin
                ? { opacity: [0.34, 0.24, 0], clipPath: `circle(${maxR}px at ${ox}px ${oy}px)` }
                : { opacity: [0, 0.28, 0] }
            }
            exit={{ opacity: 0 }}
            transition={{
              duration: themeWash.origin ? 0.36 : 0.25,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed inset-0 z-[93] pointer-events-none"
            style={{
              background: themeWash.origin
                ? `radial-gradient(circle at ${ox}px ${oy}px, ${themeWash.color} 0%, ${themeWash.color} 55%, transparent 98%)`
                : themeWash.color,
            }}
          />
        )}
      </AnimatePresence>
    </Portal>
  );
};
