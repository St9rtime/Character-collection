import React, { useCallback, useEffect, useRef, useState } from 'react';
import { playPop, playWaterWobble } from '../lib/sound';

interface EntryScreenProps {
  reduceMotion: boolean;
  onEnterAsGuest: () => void;
}

/**
 * Minimalist Liquid Glass Entry Screen ("Layar Masuk").
 * - Single centered glass panel with brief greeting and two buttons.
 * - "Masuk sebagai Tamu" preserves all local data without overwriting/recreating/deleting.
 * - "Masuk dengan Google" is dimmed with "Segera hadir" and only wobbles like water (no auth/Firebase/OAuth).
 */
export const EntryScreen: React.FC<EntryScreenProps> = ({ reduceMotion, onEnterAsGuest }) => {
  const [leaving, setLeaving] = useState(false);
  const [wobbleSeq, setWobbleSeq] = useState(0);
  const [googleHint, setGoogleHint] = useState(false);
  const guestBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      guestBtnRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(t);
  }, []);

  const handleGuestClick = useCallback(() => {
    if (leaving) return;
    playPop();
    setLeaving(true);
    const delay = reduceMotion ? 160 : 340;
    window.setTimeout(() => {
      onEnterAsGuest();
    }, delay);
  }, [leaving, reduceMotion, onEnterAsGuest]);

  const handleGoogleTap = useCallback(() => {
    playWaterWobble();
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
    } catch {
      // Ignore unsupported vibrate
    }
    setWobbleSeq((s) => s + 1);
    setGoogleHint(true);
  }, []);

  return (
    <div
      className="fixed inset-0 z-[205] flex items-center justify-center px-5 py-8 overflow-hidden"
      style={{
        opacity: leaving ? 0 : 1,
        transition: reduceMotion
          ? 'opacity 160ms ease'
          : 'opacity 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        pointerEvents: leaving ? 'none' : 'auto',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kk-entry-title"
    >
      {/* Single centered Liquid Glass panel */}
      <div
        className={`relative w-full max-w-[392px] rounded-[32px] px-7 py-9 sm:px-8 sm:py-10 text-center overflow-hidden ${
          reduceMotion ? '' : 'kk-entry-reveal'
        }`}
        style={{
          background:
            'linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, rgba(186, 230, 253, 0.06) 48%, rgba(15, 23, 42, 0.42) 100%)',
          borderTop: '1.5px solid rgba(255, 255, 255, 0.48)',
          borderLeft: '1.5px solid rgba(255, 255, 255, 0.34)',
          borderRight: '1px solid rgba(255, 255, 255, 0.12)',
          borderBottom: '1px solid rgba(0, 0, 0, 0.35)',
          boxShadow:
            'inset 0 1px 0 rgba(255, 255, 255, 0.56), inset 0 -1px 0 rgba(255, 255, 255, 0.1), 0 32px 72px -18px rgba(0, 0, 0, 0.72), 0 10px 32px -12px rgba(0, 82, 255, 0.32)',
          backdropFilter: 'blur(20px) saturate(165%)',
          WebkitBackdropFilter: 'blur(20px) saturate(165%)',
          transform: leaving && !reduceMotion ? 'scale3d(1.04, 1.04, 1)' : 'scale3d(1, 1, 1)',
          transition: reduceMotion
            ? 'none'
            : 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }}
      >
        {/* Static top specular sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.88) 50%, transparent 100%)',
          }}
        />

        {/* Quiet liquid droplet emblem */}
        <div
          aria-hidden="true"
          className="mx-auto mb-5 w-14 h-14 rounded-full flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 32% 26%, rgba(255,255,255,0.52) 0%, rgba(56,189,248,0.28) 50%, rgba(0,71,255,0.42) 100%)',
            border: '1px solid rgba(255,255,255,0.48)',
            boxShadow:
              'inset 0 2px 6px rgba(255,255,255,0.55), 0 12px 26px -10px rgba(0,82,255,0.55)',
          }}
        >
          <span className="font-display font-bold text-lg tracking-tight text-white">
            KK
          </span>
        </div>

        {/* Title & short greeting */}
        <h1
          id="kk-entry-title"
          className="font-display font-bold text-[1.75rem] leading-tight tracking-tight text-white text-balance"
        >
          Koleksi Karakter
        </h1>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-sky-100/80 max-w-[28ch] mx-auto">
          Selamat datang. Simpan dan jelajahi karakter favoritmu di satu tempat.
        </p>

        {/* Two buttons */}
        <div className="mt-8 flex flex-col gap-3">
          {/* Primary: Masuk sebagai Tamu */}
          <button
            ref={guestBtnRef}
            type="button"
            onClick={handleGuestClick}
            className="relative w-full min-h-[52px] px-6 py-3.5 rounded-2xl font-sans font-semibold text-[15px] text-white cursor-pointer touch-manipulation overflow-hidden active:scale-[0.98] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-sky-300 focus-visible:outline-offset-2"
            style={{
              background:
                'linear-gradient(135deg, #2563EB 0%, #0284C7 56%, #0047FF 100%)',
              borderTop: '1px solid rgba(255, 255, 255, 0.56)',
              borderBottom: '1px solid rgba(0, 0, 0, 0.25)',
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.42), 0 14px 30px -10px rgba(0, 82, 255, 0.62)',
            }}
          >
            Masuk sebagai Tamu
          </button>

          {/* Secondary: Masuk dengan Google (dimmed, "Segera hadir", water wobble only) */}
          <button
            key={wobbleSeq}
            type="button"
            onClick={handleGoogleTap}
            aria-disabled="true"
            className={`relative w-full min-h-[52px] px-6 py-3 rounded-2xl font-sans cursor-pointer touch-manipulation flex flex-col items-center justify-center focus-visible:outline-2 focus-visible:outline-sky-300/60 focus-visible:outline-offset-2 ${
              wobbleSeq > 0 && !reduceMotion ? 'kk-google-wobble' : ''
            }`}
            style={{
              background:
                'linear-gradient(145deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              color: 'rgba(226, 232, 240, 0.62)',
              willChange: 'transform',
            }}
          >
            <span className="flex items-center gap-2.5 text-[14.5px] font-medium whitespace-nowrap">
              {/* Simple monochrome G glyph (inline SVG, no external requests) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="w-4 h-4 opacity-70 shrink-0"
                fill="currentColor"
              >
                <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
              </svg>
              <span>Masuk dengan Google</span>
            </span>
            <span className="text-[11.5px] font-normal tracking-wide text-sky-100/50 mt-0.5">
              {googleHint ? 'Segera hadir — gunakan mode tamu dulu' : 'Segera hadir'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
