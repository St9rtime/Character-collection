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

  return (
    <Portal>
      <AnimatePresence>
        {themeWash && (
          <motion.div
            key={themeWash.key}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.28, 0] }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 0.25,
              times: [0, 0.35, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed inset-0 z-[93] pointer-events-none"
            style={{
              background: themeWash.origin
                ? `radial-gradient(circle at ${themeWash.origin.x}px ${themeWash.origin.y}px, ${themeWash.color} 0%, ${themeWash.color} 46%, transparent 92%)`
                : themeWash.color,
            }}
          />
        )}
      </AnimatePresence>
    </Portal>
  );
};
