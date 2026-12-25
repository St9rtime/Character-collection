import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { getSpeedMultiplier } from '../lib/motionPresets';
import { CharImage } from './CharImage';
import { Portal } from './Portal';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes the fallback landing rectangle matching CharacterDetailView's hero artwork stage.
 */
function getFallbackHeroRect(): RectBox {
  if (typeof window === 'undefined') {
    return { left: 40, top: 60, width: 280, height: 320 };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw >= 1024) {
    const stageW = vw * (vw >= 1280 ? 0.42 : 0.44);
    const w = Math.min(420, stageW - 80);
    const h = Math.min(vh * 0.82, vh - 88);
    return {
      left: (stageW - w) / 2,
      top: vh - h - 40,
      width: w,
      height: h,
    };
  }
  const stageH = vh * 0.48;
  const w = Math.min(420, vw - 48);
  const h = Math.max(120, stageH - 80);
  return {
    left: (vw - w) / 2,
    top: stageH - h - 24,
    width: w,
    height: h,
  };
}

/**
 * GPU-only shared-element flying artwork ghost portaled directly to document.body
 * so parent transforms or scrolled pages never shift or trap it.
 */
export const SharedCharFlight: React.FC = () => {
  const { charFlight, clearCharFlight, settings } = useApp();
  const isHemat = !settings.animationsEnabled || settings.motionIntensity === 'hemat';
  const speedFactor = isHemat ? 1 : getSpeedMultiplier(settings.motionSpeed || 'normal');
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);

  useEffect(() => {
    if (!charFlight || isHemat) {
      setTargetRect(null);
      return;
    }

    if (charFlight.to) {
      setTargetRect(charFlight.to);
    } else if (charFlight.mode === 'open') {
      setTargetRect(getFallbackHeroRect());
      const raf = requestAnimationFrame(() => {
        const el = document.querySelector('[data-detail-hero-stage]');
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width > 16 && r.height > 16) {
            setTargetRect({ left: r.left, top: r.top, width: r.width, height: r.height });
          }
        }
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setTargetRect(getFallbackHeroRect());
    }
  }, [charFlight, isHemat]);

  useEffect(() => {
    if (!charFlight) return;
    const durationMs = isHemat
      ? 20
      : Math.round((charFlight.mode === 'open' ? 320 : 280) * speedFactor) + 80;
    const key = charFlight.key;
    const t = window.setTimeout(() => clearCharFlight(key), durationMs);
    return () => {
      window.clearTimeout(t);
    };
  }, [charFlight, isHemat, speedFactor, clearCharFlight]);

  if (!charFlight || isHemat || !targetRect) return null;

  const { from, mode, src, accent, key } = charFlight;
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;
  const toCx = targetRect.left + targetRect.width / 2;
  const toCy = targetRect.top + targetRect.height / 2;

  const startScaleX = Math.max(0.18, from.width / Math.max(1, targetRect.width));
  const startScaleY = Math.max(0.18, from.height / Math.max(1, targetRect.height));
  const uniformStartScale = Math.min(startScaleX, startScaleY);

  return (
    <Portal>
      <motion.div
        key={key}
        aria-hidden="true"
        initial={{
          x: fromCx - toCx,
          y: fromCy - toCy,
          scale: uniformStartScale,
          opacity: mode === 'open' ? 0.96 : 1,
        }}
        animate={{
          x: 0,
          y: 0,
          scale: 1,
          opacity: mode === 'open' ? 1 : 0.88,
        }}
        transition={{
          duration: (mode === 'open' ? 0.3 : 0.26) * speedFactor,
          ease: [0.22, 1, 0.36, 1],
        }}
        onAnimationComplete={() => clearCharFlight(key)}
        className="fixed z-[92] pointer-events-none will-change-transform flex items-end justify-center"
        style={{
          left: targetRect.left,
          top: targetRect.top,
          width: targetRect.width,
          height: targetRect.height,
          transformOrigin: 'center center',
        }}
      >
        <CharImage
          src={src}
          alt=""
          accent={accent}
          fit="contain"
          position="object-bottom"
          transparentBg
          maxDim={520}
          className="w-full h-full"
        />
      </motion.div>
    </Portal>
  );
};
