import React from 'react';

/**
 * Shared seamless dark drifting gradient backdrop for Loading Screen & Entry Screen.
 * Animates ONLY compositor `transform` — zero animated blur or filter layers for 60 FPS mobile.
 */
export const StartupBackdrop: React.FC<{ reduceMotion: boolean; className?: string }> = ({
  reduceMotion,
  className = '',
}) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    style={{
      background:
        'radial-gradient(120% 90% at 50% 10%, #0D1B3E 0%, #070C1A 52%, #04060D 100%)',
    }}
  >
    {/* Drifting deep-cobalt caustic glow */}
    <div
      className={`absolute -top-[24%] -left-[22%] w-[78vw] h-[78vw] max-w-[680px] max-h-[680px] rounded-full opacity-75 ${
        reduceMotion ? '' : 'kk-boot-drift-1'
      }`}
      style={{
        background:
          'radial-gradient(circle, rgba(0, 82, 255, 0.34) 0%, rgba(0, 62, 204, 0.12) 44%, transparent 72%)',
        willChange: reduceMotion ? 'auto' : 'transform',
      }}
    />

    {/* Drifting ocean-teal caustic glow */}
    <div
      className={`absolute -bottom-[26%] -right-[20%] w-[82vw] h-[82vw] max-w-[720px] max-h-[720px] rounded-full opacity-70 ${
        reduceMotion ? '' : 'kk-boot-drift-2'
      }`}
      style={{
        background:
          'radial-gradient(circle, rgba(14, 165, 233, 0.28) 0%, rgba(2, 132, 199, 0.1) 46%, transparent 72%)',
        willChange: reduceMotion ? 'auto' : 'transform',
      }}
    />

    {/* Drifting indigo-violet rim shimmer */}
    <div
      className={`absolute top-[28%] left-[14%] w-[64vw] h-[64vw] max-w-[560px] max-h-[560px] rounded-full opacity-60 ${
        reduceMotion ? '' : 'kk-boot-drift-3'
      }`}
      style={{
        background:
          'radial-gradient(circle, rgba(79, 70, 229, 0.22) 0%, rgba(56, 189, 248, 0.08) 48%, transparent 74%)',
        willChange: reduceMotion ? 'auto' : 'transform',
      }}
    />

    {/* Subtle quiet vignette for depth & WCAG legibility */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, transparent 25%, rgba(2, 4, 10, 0.62) 100%)',
      }}
    />
  </div>
);
