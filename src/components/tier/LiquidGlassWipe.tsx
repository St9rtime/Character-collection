import React from 'react';

interface LiquidGlassWipeProps {
  wipeKey: number;
  active: boolean;
  reduceMotion: boolean;
}

/**
 * Brief <= 0.6s refractive liquid glass sheet sweeping strictly across the Tier List area
 * when opening Tier List or switching templates. Never covers header, bottom nav, or app shell.
 * No text, no spinner, compositor transform/opacity only. Unmounts immediately when inactive.
 */
export const LiquidGlassWipe: React.FC<LiquidGlassWipeProps> = ({
  wipeKey,
  active,
  reduceMotion,
}) => {
  if (!active || wipeKey <= 0) return null;

  return (
    <div
      key={`glass-wipe-${wipeKey}`}
      aria-hidden="true"
      data-tier-glass-wipe="true"
      className="pointer-events-none absolute -inset-x-2 -inset-y-1 z-30 overflow-hidden rounded-[26px]"
    >
      {reduceMotion ? (
        <div
          className="kk-tier-wipe-fade absolute inset-0 bg-white/30 dark:bg-sky-200/12"
          style={{ willChange: 'opacity' }}
        />
      ) : (
        <div
          className="kk-tier-glass-wipe absolute -inset-y-4 left-0 w-[68%] max-w-[460px] min-w-[200px]"
          style={{
            background:
              'linear-gradient(108deg, transparent 0%, rgba(255,255,255,0.14) 18%, rgba(255,255,255,0.44) 48%, rgba(186,230,253,0.42) 56%, rgba(255,255,255,0.16) 80%, transparent 100%)',
            borderLeft: '1px solid rgba(255,255,255,0.45)',
            borderRight: '1.5px solid rgba(255,255,255,0.78)',
            boxShadow:
              'inset 0 0 42px rgba(255,255,255,0.28), 0 0 48px rgba(56,189,248,0.22)',
            backdropFilter: 'blur(10px) saturate(165%)',
            WebkitBackdropFilter: 'blur(10px) saturate(165%)',
            willChange: 'transform, opacity',
          }}
        >
          {/* Bright liquid caustic ribbon along leading edge */}
          <div
            className="absolute inset-y-0 right-10 w-10 opacity-75"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.7) 50%, transparent 100%)',
            }}
          />
        </div>
      )}
    </div>
  );
};
