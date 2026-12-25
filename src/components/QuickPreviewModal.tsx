import React, { useEffect, useMemo } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import { ArrowRight, Edit3, Heart, Ruler, Star, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cmToFeetInches, shadeHex } from '../lib/imageUtils';
import { CharImage } from './CharImage';
import { Portal, useBodyScrollLock } from './Portal';
import { TactileButton, useMotionPrefs } from './TactileUI';
import { SPRING_SNAP, burstHeartConfetti, getIntensityTransition } from '../lib/motionPresets';
import { playClick, playDelete, playPop, playSheetClose } from '../lib/sound';

export const QuickPreviewModal: React.FC = () => {
  const {
    quickPreviewCharId,
    closeQuickPreview,
    allCharacters,
    fandoms,
    openCharacter,
    toggleFavorite,
    jumpToHeightCompare,
    startEditCharacter,
    trashCharacters,
  } = useApp();
  const { intensity, isHemat, speed, speedFactor } = useMotionPrefs();

  const character = useMemo(
    () => (quickPreviewCharId ? allCharacters.find((c) => c.id === quickPreviewCharId && !c.deletedAt) || null : null),
    [allCharacters, quickPreviewCharId]
  );

  const fandom = useMemo(
    () => (character ? fandoms.find((f) => f.id === character.fandomId) : null),
    [fandoms, character]
  );

  useBodyScrollLock(Boolean(character));

  useEffect(() => {
    if (!character) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSheetClose();
        closeQuickPreview();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [character, closeQuickPreview]);

  const handleClose = () => {
    playSheetClose();
    closeQuickPreview();
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 75 || info.velocity.y > 380) {
      handleClose();
    }
  };

  return (
    <Portal>
      <AnimatePresence>
        {character && (
          <motion.div
            key="quick-preview-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: (isHemat ? 0.08 : 0.18) * speedFactor }}
            onClick={handleClose}
            className="fixed inset-0 z-[68] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/62"
          >
            <motion.div
              key={character.id}
              role="dialog"
              aria-modal="true"
              aria-label={`Pratinjau cepat ${character.name}`}
              initial={isHemat ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={isHemat ? { opacity: 0 } : { opacity: 0, y: 36, scale: 0.96 }}
              transition={getIntensityTransition(intensity, SPRING_SNAP, speed)}
              drag={isHemat ? false : 'y'}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.48 }}
              onDragEnd={handleDragEnd}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl liquid-glass-heavy liquid-glass-sheen shadow-2xl pb-safe"
            >
              {/* Color-block artwork stage */}
              <div
                className="relative h-48 sm:h-56 flex items-end justify-center pt-5 px-6 overflow-hidden rounded-t-3xl"
                style={{
                  backgroundColor: character.themeColor,
                  backgroundImage: `linear-gradient(160deg, ${character.themeColor} 0%, ${shadeHex(character.themeColor, -18)} 100%)`,
                }}
              >
                <div className="sm:hidden absolute top-2.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/45 pointer-events-none" />
                <div className="absolute top-3 left-3.5 px-2.5 py-1 rounded-full bg-black/32 text-white text-[11px] font-bold">
                  Pratinjau Cepat
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="absolute top-3 right-3.5 w-9 h-9 rounded-xl bg-black/32 hover:bg-black/48 text-white flex items-center justify-center transition-colors"
                  aria-label="Tutup pratinjau cepat"
                >
                  <X size={17} />
                </button>

                <div className="h-40 sm:h-48 w-full max-w-[230px] flex items-end justify-center">
                  <CharImage
                    src={character.fullBodyUrl || character.avatarUrl}
                    alt={character.name}
                    accent={character.themeColor}
                    fit="contain"
                    position="object-bottom"
                    transparentBg
                    maxDim={520}
                    className="h-full w-full"
                  />
                </div>
              </div>

              {/* Summary details */}
              <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div
                    className="text-xs font-extrabold truncate"
                    style={{ color: character.themeColor }}
                  >
                    {fandom?.name || 'Karakter Orisinal'}
                    {character.subCategory ? ` · ${character.subCategory}` : ''}
                  </div>
                  <h2 className="font-display font-extrabold text-2xl tracking-tight text-[#111318] dark:text-white leading-tight truncate">
                    {character.name}
                  </h2>
                  {character.nickname && (
                    <div className="text-xs font-semibold text-[#111318]/60 dark:text-white/60 truncate mt-0.5">
                      {character.nickname}
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex flex-col items-end gap-1">
                  <span className="inline-flex items-center gap-1 text-[#FF6B1A] text-sm font-extrabold tabular-nums">
                    <Star size={14} fill="currentColor" /> {character.rating}.0
                  </span>
                  {character.heightCm && (
                    <span className="text-xs font-bold text-[#111318]/75 dark:text-white/75 tabular-nums">
                      {character.heightCm} cm ({cmToFeetInches(character.heightCm)})
                    </span>
                  )}
                </div>
              </div>

              {(character.quote || character.story) && (
                <p className="text-xs sm:text-sm text-[#111318]/75 dark:text-white/75 line-clamp-2 leading-relaxed">
                  {character.quote ? `“${character.quote}”` : character.story}
                </p>
              )}

              {/* Top 3 stats snapshot */}
              {character.stats.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {character.stats.slice(0, 3).map((s) => (
                    <div key={s.id} className="p-2.5 rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-semibold text-[#111318]/65 dark:text-white/65 truncate">{s.label}</span>
                        <span className="font-extrabold text-[#111318] dark:text-white tabular-nums">{s.value}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#111318]/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${s.value}%`, backgroundColor: character.themeColor }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Action controls */}
              <div className="flex items-center gap-2 pt-1">
                <TactileButton
                  sound="none"
                  onClick={() => {
                    playClick();
                    const id = character.id;
                    closeQuickPreview();
                    openCharacter(id);
                  }}
                  className="flex-1 min-h-[44px] px-4 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm"
                  style={{ backgroundColor: character.themeColor }}
                >
                  <span>Buka detail</span>
                  <ArrowRight size={16} />
                </TactileButton>

                <TactileButton
                  sound="none"
                  onClick={(e) => {
                    playPop();
                    if (!character.isFavorite) {
                      const r = e.currentTarget.getBoundingClientRect();
                      burstHeartConfetti(
                        (r.left + r.width / 2) / window.innerWidth,
                        (r.top + r.height / 2) / window.innerHeight,
                        intensity
                      );
                    }
                    toggleFavorite(character.id);
                  }}
                  className={`min-h-[44px] w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                    character.isFavorite
                      ? 'bg-[#FF4D79] text-white'
                      : 'glass-btn text-[#111318]/75 dark:text-white/75'
                  }`}
                  aria-label={character.isFavorite ? 'Hapus dari favorit' : 'Tambah ke favorit'}
                >
                  <Heart size={17} fill={character.isFavorite ? 'currentColor' : 'none'} />
                </TactileButton>

                <TactileButton
                  sound="none"
                  onClick={() => {
                    playClick();
                    jumpToHeightCompare([character.id]);
                  }}
                  className="min-h-[44px] w-[44px] rounded-xl glass-btn text-[#111318] dark:text-white flex items-center justify-center"
                  aria-label="Bandingkan tinggi"
                >
                  <Ruler size={17} />
                </TactileButton>

                <TactileButton
                  sound="none"
                  onClick={() => {
                    playClick();
                    startEditCharacter(character.id);
                  }}
                  className="min-h-[44px] w-[44px] rounded-xl glass-btn text-[#111318] dark:text-white flex items-center justify-center"
                  aria-label="Edit karakter"
                >
                  <Edit3 size={17} />
                </TactileButton>

                <TactileButton
                  sound="none"
                  onClick={async () => {
                    playDelete();
                    const id = character.id;
                    closeQuickPreview();
                    await trashCharacters([id]);
                  }}
                  className="min-h-[44px] w-[44px] rounded-xl bg-rose-500/12 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center hover:bg-rose-500/20"
                  aria-label="Hapus karakter"
                >
                  <Trash2 size={17} />
                </TactileButton>
              </div>
            </div>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
};
