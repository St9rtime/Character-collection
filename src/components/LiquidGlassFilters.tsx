import React from 'react';

/**
 * Lightweight optical refraction filter (feDisplacementMap) without heavy
 * nested feGaussianBlur so Liquid Glass stays silky smooth at 60fps.
 */
export const LiquidGlassFilters: React.FC = () => (
  <svg
    aria-hidden="true"
    width="0"
    height="0"
    className="fixed top-0 left-0 pointer-events-none opacity-0"
    style={{ position: 'fixed', width: 0, height: 0, overflow: 'hidden' }}
  >
    <defs>
      <filter id="kk-liquid-refract" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.006 0.012"
          numOctaves="1"
          seed="9"
          result="noise"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="noise"
          scale="3.5"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);
