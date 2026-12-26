import React, { useEffect } from 'react';
import { Award, X } from 'lucide-react';
import { Portal } from './Portal';

interface GlassBreakerToastProps {
  visible: boolean;
  reduceMotion: boolean;
  onDismiss: () => void;
  onViewAchievements: () => void;
}

/**
 * Celebratory Liquid Glass badge notification shown once after entering Home
 * when the user unlocked the secret "Pemecah Kaca" badge on the loading screen.
 */
export const GlassBreakerToast: React.FC<GlassBreakerToastProps> = ({
  visible,
  reduceMotion,
  onDismiss,
  onViewAchievements,
}) => {
  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(t);
  }, [visible, onDismiss]);

  if (!visible) return null;

  return (
    <Portal>
      <div
        role="status"
        aria-live="polite"
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[150] w-[calc(100%-24px)] max-w-[380px] pointer-events-auto"
        style={{
          animation: reduceMotion ? undefined : 'enterPop 320ms cubic-bezier(0.22, 1, 0.36, 1) both',
        }}
      >
        <div
          className="relative flex items-center gap-3.5 rounded-2xl px-4 py-3.5 overflow-hidden"
          style={{
            background:
              'linear-gradient(145deg, rgba(14, 24, 48, 0.88) 0%, rgba(12, 74, 110, 0.82) 100%)',
            borderTop: '1px solid rgba(255, 255, 255, 0.48)',
            borderLeft: '1px solid rgba(255, 255, 255, 0.32)',
            borderRight: '1px solid rgba(56, 189, 248, 0.25)',
            borderBottom: '1px solid rgba(0, 0, 0, 0.35)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.38), 0 18px 40px -12px rgba(0, 71, 255, 0.45)',
            backdropFilter: 'blur(18px) saturate(160%)',
            WebkitBackdropFilter: 'blur(18px) saturate(160%)',
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white"
            style={{
              background: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 6px 14px -4px rgba(56,189,248,0.55)',
            }}
          >
            <Award size={20} />
          </div>

          <button
            type="button"
            onClick={() => {
              onViewAchievements();
              onDismiss();
            }}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="text-[11px] font-medium text-sky-200/85">
              Lencana rahasia terbuka
            </div>
            <div className="font-display font-bold text-[15px] text-white truncate">
              Pemecah Kaca
            </div>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup pemberitahuan lencana"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-sky-100/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </Portal>
  );
};
