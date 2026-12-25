import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Edit3,
  ExternalLink,
  Heart,
  Trash2,
  X,
} from 'lucide-react';
import { Portal } from './Portal';
import { SPRING_GLASS } from '../lib/motionPresets';
import { playClick, playPop, playSheetClose } from '../lib/sound';
import { emitWaterSplash } from './LiquidWaterCanvas';

/**
 * Wavy liquid-filled tube progress bar (GPU transform-only).
 * Never uses whileInView so bars inside cached/hidden views never get stuck empty.
 */
export const LiquidProgressTube: React.FC<{
  value: number; // 0..100
  color?: string;
  heightClass?: string;
  className?: string;
  animated?: boolean;
}> = ({
  value,
  color = '#0047FF',
  heightClass = 'h-3',
  className = '',
  animated = true,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`relative w-full ${heightClass} rounded-full overflow-hidden bg-[#111318]/[0.08] dark:bg-white/[0.12] border border-white/55 dark:border-white/15 shadow-[inset_0_1px_2px_rgba(17,19,24,0.14)] ${className}`}
    >
      <motion.div
        initial={animated ? { scaleX: 0 } : false}
        animate={{ scaleX: clamped / 100 }}
        transition={animated ? { type: 'spring', stiffness: 180, damping: 24 } : { duration: 0 }}
        className="relative h-full w-full origin-left rounded-full overflow-hidden"
        style={{
          background: `linear-gradient(90deg, ${color} 0%, ${color}dd 75%, #7DD3FC 100%)`,
          boxShadow: `0 0 12px ${color}55`,
        }}
      >
        {animated && clamped > 2 && (
          <span
            aria-hidden="true"
            className="kk-liquid-wave-strip absolute inset-0 opacity-45 pointer-events-none"
          />
        )}
        {/* Top glossy water meniscus highlight */}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[42%] rounded-full bg-gradient-to-b from-white/70 to-transparent pointer-events-none"
        />
      </motion.div>
    </div>
  );
};

/**
 * Lightweight SVG wavy liquid crest along the top edge of bottom sheets & modals.
 */
export const LiquidWaveEdge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 400 18"
    preserveAspectRatio="none"
    className={`w-full h-[14px] block pointer-events-none shrink-0 ${className}`}
  >
    <path
      d="M0,12 C55,2 105,18 165,8 C225,-2 280,16 340,7 C370,3 388,6 400,10 L400,18 L0,18 Z"
      className="fill-white/45 dark:fill-white/10"
    />
    <path
      d="M0,14 C65,4 130,17 200,9 C270,1 335,15 400,8"
      fill="none"
      stroke="rgba(255,255,255,0.72)"
      strokeWidth="1.5"
    />
  </svg>
);

export interface BubbleContextMenuPayload {
  title: string;
  subtitle?: string;
  accent?: string;
  anchorX: number;
  anchorY: number;
  isFavorite?: boolean;
  onOpen?: () => void;
  onEdit?: () => void;
  onToggleFavorite?: () => void;
  onCompare?: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
}

/**
 * Liquid Glass bubble context menu shown on long-press (±350ms) without dragging.
 * Includes inline delete confirmation so users never trigger accidental deletion.
 */
export const LiquidBubbleContextMenu: React.FC<{
  payload: BubbleContextMenuPayload | null;
  onClose: () => void;
}> = ({ payload, onClose }) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [payload]);

  useEffect(() => {
    if (!payload) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload, onClose]);

  const menuW = 228;
  const menuH = 264;
  const left = payload
    ? Math.max(12, Math.min(window.innerWidth - menuW - 12, payload.anchorX - menuW / 2))
    : 0;
  const top = payload
    ? Math.max(16, Math.min(window.innerHeight - menuH - 16, payload.anchorY - 24))
    : 0;

  return (
    <Portal>
      <AnimatePresence>
        {payload && (
          <motion.div
            key="liquid-bubble-ctx-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => {
              playSheetClose();
              onClose();
            }}
            className="fixed inset-0 z-[94] bg-black/32"
          >
            <motion.div
              role="menu"
              aria-label={`Menu konteks ${payload.title}`}
              initial={{ opacity: 0, scale: 0.65, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.72, y: 8 }}
              transition={SPRING_GLASS}
              style={{ left, top, width: menuW }}
              onClick={(e) => e.stopPropagation()}
              className="fixed rounded-[26px] kk-glass-heavy p-2.5 overflow-hidden shadow-2xl"
            >
              <div className="flex items-start justify-between gap-2 px-2.5 pt-1 pb-2 border-b border-[#111318]/10 dark:border-white/10">
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-sm text-[#111318] dark:text-white truncate">
                    {payload.title}
                  </div>
                  {payload.subtitle && (
                    <div className="text-[11px] font-medium text-[#111318]/60 dark:text-white/60 truncate">
                      {payload.subtitle}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playSheetClose();
                    onClose();
                  }}
                  className="p-1 rounded-full hover:bg-[#111318]/8 dark:hover:bg-white/10 text-[#111318]/70 dark:text-white/70 shrink-0"
                  aria-label="Tutup menu"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="pt-1.5 space-y-1">
                {payload.onOpen && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      playClick();
                      onClose();
                      payload.onOpen?.();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold text-[#111318] dark:text-white hover:bg-[#0047FF]/10 dark:hover:bg-[#5B8CFF]/15 transition-colors text-left"
                  >
                    <ExternalLink size={15} className="text-[#0047FF] dark:text-[#7BA4FF] shrink-0" />
                    <span>Buka</span>
                  </button>
                )}

                {payload.onEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      playClick();
                      onClose();
                      payload.onEdit?.();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold text-[#111318] dark:text-white hover:bg-[#0047FF]/10 dark:hover:bg-[#5B8CFF]/15 transition-colors text-left"
                  >
                    <Edit3 size={15} className="text-[#0047FF] dark:text-[#7BA4FF] shrink-0" />
                    <span>Edit</span>
                  </button>
                )}

                {payload.onToggleFavorite && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(e) => {
                      playPop();
                      emitWaterSplash(e.clientX, e.clientY, '#FF6B1A', 8);
                      onClose();
                      payload.onToggleFavorite?.();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold text-[#111318] dark:text-white hover:bg-[#FF6B1A]/10 transition-colors text-left"
                  >
                    <Heart
                      size={15}
                      fill={payload.isFavorite ? '#FF6B1A' : 'none'}
                      className="text-[#FF6B1A] shrink-0"
                    />
                    <span>{payload.isFavorite ? 'Lepas favorit' : 'Favoritkan'}</span>
                  </button>
                )}

                {payload.onCompare && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      playClick();
                      onClose();
                      payload.onCompare?.();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold text-[#111318] dark:text-white hover:bg-[#2BB673]/12 transition-colors text-left"
                  >
                    <ArrowLeftRight size={15} className="text-[#2BB673] shrink-0" />
                    <span>Bandingkan</span>
                  </button>
                )}

                {payload.onDelete && !confirmDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      playClick();
                      setConfirmDelete(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/12 transition-colors text-left"
                  >
                    <Trash2 size={15} className="shrink-0" />
                    <span>{payload.deleteLabel || 'Hapus'}</span>
                  </button>
                )}

                {payload.onDelete && confirmDelete && (
                  <div className="p-2 rounded-2xl bg-rose-500/12 space-y-2">
                    <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300 px-1">
                      Yakin hapus item ini?
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="flex-1 py-1.5 rounded-xl bg-white/80 dark:bg-[#1E2129] text-[11px] font-bold text-[#111318] dark:text-white"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          playPop();
                          emitWaterSplash(e.clientX, e.clientY, '#EF4444', 10);
                          onClose();
                          payload.onDelete?.();
                        }}
                        className="flex-1 py-1.5 rounded-xl bg-rose-600 text-[11px] font-extrabold text-white"
                      >
                        Ya, hapus
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};
