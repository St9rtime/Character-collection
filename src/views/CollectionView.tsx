import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckSquare,
  Edit3,
  FolderInput,
  Globe,
  Grid,
  Heart,
  LayoutList,
  Library,
  Pin,
  Plus,
  Ruler,
  Search,
  Square,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useLiquidOS } from '../context/LiquidOSContext';
import { hexWithAlpha, prepareUploadedImage } from '../lib/imageUtils';
import { uid } from '../lib/db';
import type { Character, CustomFieldDef, CustomFieldType, Fandom, MotionIntensity } from '../types';
import { CharImage, decodeImageUrl, isImageDecoded, primeCharImageCache } from '../components/CharImage';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { AnimatedTitle, EmptyStateIllustration, SafePressButton, useMotionPrefs, useSafePress } from '../components/TactileUI';
import { useVisibleAnimation } from '../lib/frameLoop';
import { SPRING_BOUNCY, SPRING_LIQUID, SPRING_SNAP, burstHeartConfetti } from '../lib/motionPresets';
import { playClick, playDelete, playNav, playPop, playSheetClose, playSheetOpen } from '../lib/sound';

const TiltCard: React.FC<{
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ disabled, className = '', children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<{ x: number; y: number; touch: boolean } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; locked: 'tilt' | 'scroll' | null; id: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const resetTilt = useCallback(() => {
    pendingRef.current = null;
    touchStartRef.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!ref.current) return;
    ref.current.style.setProperty('--tc-op', '0');
    ref.current.style.transform = '';
  }, []);

  const applyTilt = useCallback((x: number, y: number, touch: boolean) => {
    if (disabled || !ref.current) return;
    pendingRef.current = { x, y, touch };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const p = pendingRef.current;
      const el = ref.current;
      if (!p || !el) return;
      const rect = el.getBoundingClientRect();
      const rx = (p.x - rect.left) / Math.max(1, rect.width);
      const ry = (p.y - rect.top) / Math.max(1, rect.height);
      el.style.setProperty('--tc-gx', `${(rx * 100).toFixed(1)}%`);
      el.style.setProperty('--tc-gy', `${(ry * 100).toFixed(1)}%`);
      el.style.setProperty('--tc-op', '1');
      const px = rx - 0.5;
      const py = ry - 0.5;
      const mult = p.touch ? 5 : 9;
      el.style.transform = `perspective(760px) rotateX(${(-py * mult).toFixed(2)}deg) rotateY(${(px * mult).toFixed(2)}deg)`;
    });
  }, [disabled]);

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === 'touch') {
      touchStartRef.current = { x: e.clientX, y: e.clientY, locked: null, id: e.pointerId };
      return;
    }
    applyTilt(e.clientX, e.clientY, false);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === 'touch') {
      const ts = touchStartRef.current;
      if (!ts || ts.id !== e.pointerId || ts.locked === 'scroll') return;
      const dx = e.clientX - ts.x;
      const dy = e.clientY - ts.y;
      if (!ts.locked) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Cancel immediately on vertical scroll intent so card never tilts or shifts
        if (Math.abs(dx) <= Math.abs(dy) * 2) {
          ts.locked = 'scroll';
          resetTilt();
          return;
        }
        ts.locked = 'tilt';
      }
      applyTilt(e.clientX, e.clientY, true);
      return;
    }
    applyTilt(e.clientX, e.clientY, false);
  };

  return (
    <div
      ref={ref}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={(e) => {
        if (e.pointerType === 'touch') resetTilt();
      }}
      onPointerCancel={resetTilt}
      onPointerLeave={resetTilt}
      className={`relative rounded-xl transition-transform duration-200 ease-out ${className}`}
    >
      {children}
      {!disabled && <div aria-hidden="true" className="tilt-sheen rounded-xl" />}
    </div>
  );
};

type ViewMode = 'grid' | 'list' | 'shelf';
type SortMode = 'custom' | 'newest' | 'name' | 'rating' | 'height_desc' | 'height_asc';

const FandomCoverImg: React.FC<{ src: string; alt: string; disabled?: boolean }> = ({
  src,
  alt,
}) => {
  const [loaded, setLoaded] = useState(() => isImageDecoded(src));

  useEffect(() => {
    if (isImageDecoded(src)) {
      setLoaded(true);
      return;
    }
    let alive = true;
    decodeImageUrl(src).then(() => {
      if (alive) setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [src]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 skeleton-shimmer pointer-events-none"
        />
      )}
      <img
        src={src}
        alt={alt}
        decoding="async"
        loading="eager"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        className="relative w-full h-full object-cover transition-transform duration-200 group-hover:scale-105 opacity-100"
      />
    </div>
  );
};

const FandomPortalCard = React.memo<{
  fm: Fandom;
  idx: number;
  total: number;
  count: number;
  isHemat: boolean;
  jiggleMode: boolean;
  bindLiquidItem: ReturnType<typeof useLiquidOS>['bindLiquidItem'];
  onReorderFandom: (dragId: string, overId: string) => void;
  onOpen: (id: string) => void;
  onTogglePin: (fm: Fandom) => void;
  onMove: (idx: number, dir: -1 | 1) => void;
  onEdit: (fm: Fandom) => void;
  onDelete: (id: string) => void;
}>(({ fm, idx, total, count, isHemat, jiggleMode, bindLiquidItem, onReorderFandom, onOpen, onTogglePin, onMove, onEdit, onDelete }) => {
  const dragBind = bindLiquidItem({
    item: {
      kind: 'fandom',
      id: fm.id,
      label: fm.name,
      accent: fm.color,
      imageUrl: fm.coverUrl || undefined,
    },
    contextMenu: {
      title: fm.name,
      subtitle: `${count} karakter`,
      accent: fm.color,
      onOpen: () => onOpen(fm.id),
      onEdit: () => onEdit(fm),
      onDelete: fm.isSystem ? undefined : () => onDelete(fm.id),
    },
    onReorder: onReorderFandom,
    disabled: isHemat,
  });

  return (
  <motion.article
    data-liquid-kind="fandom"
    data-liquid-id={fm.id}
    initial={isHemat ? false : { opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={
      isHemat
        ? { duration: 0.1 }
        : { ...SPRING_LIQUID, delay: Math.min(5, idx) * 0.025 }
    }
    className={`group flex flex-col space-y-3 ${jiggleMode && !isHemat ? 'kk-jiggle' : ''}`}
  >
    <TiltCard disabled={isHemat}>
      <SafePressButton
        pressScale={0.97}
        onPointerDown={dragBind.onPointerDown}
        onPointerMove={dragBind.onPointerMove}
        onPointerUp={dragBind.onPointerUp}
        onPointerCancel={dragBind.onPointerCancel}
        onContextMenu={dragBind.onContextMenu}
        onClick={() => {
          if (dragBind.consumeLiquidAction()) return;
          playNav();
          onOpen(fm.id);
        }}
        className="relative h-52 w-full rounded-lg overflow-hidden text-left shadow-sm block"
        style={{ backgroundColor: fm.color }}
      >
        {fm.coverUrl && <FandomCoverImg src={fm.coverUrl} alt={fm.name} disabled={isHemat} />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <div
          className="absolute top-3 left-3 w-10 h-10 rounded-md flex items-center justify-center font-display font-extrabold text-sm text-white"
          style={{ backgroundColor: fm.color }}
        >
          {fm.logoText}
        </div>
        <div className="absolute bottom-4 left-4 right-4 text-white">
          <div className="text-xs text-white/80 font-medium tabular-nums">
            {count} karakter{fm.pinned ? ' — disematkan' : ''}
          </div>
          <h3 className="font-display font-extrabold text-2xl tracking-tight leading-tight">
            {fm.name}
          </h3>
        </div>
      </SafePressButton>
    </TiltCard>

    <div className="space-y-2 flex-1 flex flex-col justify-between">
      <p className="text-sm text-[#111318]/65 dark:text-white/65 line-clamp-2">
        {fm.description || 'Belum ada deskripsi universe.'}
      </p>
      <div className="flex items-center justify-between pt-2 border-t border-[#111318]/10 dark:border-white/10">
        <button
          onClick={() => onOpen(fm.id)}
          className="text-sm font-bold hover:underline"
          style={{ color: fm.color }}
        >
          Buka album
        </button>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => onTogglePin(fm)}
            className={`p-2 rounded-md ${fm.pinned ? 'text-[#FF6B1A]' : 'text-[#111318]/40 dark:text-white/40 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129]'}`}
            aria-label="Sematkan fandom"
          >
            <Pin size={14} />
          </button>
          <button
            onClick={() => onMove(idx, -1)}
            disabled={idx === 0}
            className="p-2 rounded-md text-[#111318]/40 dark:text-white/40 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129] disabled:opacity-25"
            aria-label="Geser naik"
          >
            <ArrowUp size={14} />
          </button>
          <button
            onClick={() => onMove(idx, 1)}
            disabled={idx === total - 1}
            className="p-2 rounded-md text-[#111318]/40 dark:text-white/40 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129] disabled:opacity-25"
            aria-label="Geser turun"
          >
            <ArrowDown size={14} />
          </button>
          <button
            onClick={() => onEdit(fm)}
            className="p-2 rounded-md text-[#111318]/55 dark:text-white/55 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129]"
            aria-label="Edit fandom"
          >
            <Edit3 size={14} />
          </button>
          {!fm.isSystem && (
            <button
              onClick={() => onDelete(fm.id)}
              className="p-2 rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              aria-label="Hapus fandom"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  </motion.article>
  );
});

const CollectionGridCard = React.memo<{
  c: Character;
  fandomName: string;
  idx: number;
  checked: boolean;
  selectMode: boolean;
  isHemat: boolean;
  intensity: MotionIntensity;
  jiggleMode: boolean;
  isMergeTarget: boolean;
  bindLiquidItem: ReturnType<typeof useLiquidOS>['bindLiquidItem'];
  onReorderChar: (dragId: string, overId: string) => void;
  onMergeChar: (sourceId: string, targetId: string) => void;
  onToggleSelect: (id: string) => void;
  onOpenChar: (id: string, rect: DOMRect) => void;
  onEditChar: (id: string) => void;
  onCompareChar: (id: string) => void;
  onDeleteChar: (id: string) => void;
  onToggleFav: (id: string) => void;
}>(({
  c,
  fandomName,
  idx,
  checked,
  selectMode,
  isHemat,
  intensity,
  jiggleMode,
  isMergeTarget,
  bindLiquidItem,
  onReorderChar,
  onMergeChar,
  onToggleSelect,
  onOpenChar,
  onEditChar,
  onCompareChar,
  onDeleteChar,
  onToggleFav,
}) => {
  const { pressed, handlers: pressHandlers } = useSafePress(isHemat);
  const dragBind = bindLiquidItem({
    item: {
      kind: 'char',
      id: c.id,
      label: c.name,
      accent: c.themeColor,
      imageUrl: c.avatarUrl || c.fullBodyUrl || undefined,
    },
    contextMenu: {
      title: c.name,
      subtitle: fandomName,
      accent: c.themeColor,
      isFavorite: c.isFavorite,
      onOpen: () => onOpenChar(c.id, new DOMRect()),
      onEdit: () => onEditChar(c.id),
      onToggleFavorite: () => onToggleFav(c.id),
      onCompare: () => onCompareChar(c.id),
      onDelete: () => onDeleteChar(c.id),
    },
    onReorder: onReorderChar,
    onMergeIntoFolder: onMergeChar,
    disabled: isHemat || selectMode,
  });

  return (
  <motion.div
    data-liquid-kind="char"
    data-liquid-id={c.id}
    initial={isHemat ? false : { opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0, scale: pressed ? 0.97 : 1 }}
    transition={
      isHemat
        ? { duration: 0.08 }
        : { duration: 0.18, ease: [0.22, 1, 0.36, 1], delay: Math.min(5, idx) * 0.02 }
    }
    onPointerDown={(e) => {
      pressHandlers.onPointerDown(e);
      dragBind.onPointerDown(e);
    }}
    onPointerMove={(e) => {
      pressHandlers.onPointerMove(e);
      dragBind.onPointerMove(e);
    }}
    onPointerUp={(e) => {
      pressHandlers.onPointerUp();
      dragBind.onPointerUp(e);
    }}
    onPointerCancel={(e) => {
      pressHandlers.onPointerCancel();
      dragBind.onPointerCancel(e);
    }}
    onPointerLeave={() => {
      pressHandlers.onPointerLeave();
    }}
    onContextMenu={(e) => {
      if (!selectMode) dragBind.onContextMenu(e);
    }}
    onClick={(e) => {
      if (dragBind.consumeLiquidAction()) return;
      if (selectMode) {
        playClick();
        onToggleSelect(c.id);
      } else {
        playClick();
        onOpenChar(c.id, e.currentTarget.getBoundingClientRect());
      }
    }}
    className={`group cursor-pointer space-y-2.5 select-none rounded-xl ${
      jiggleMode && !selectMode && !isHemat ? 'kk-jiggle' : ''
    } ${isMergeTarget ? 'kk-merge-target' : ''}`}
  >
    <TiltCard disabled={isHemat || jiggleMode}>
      <div
        className={`aspect-[3/4] w-full rounded-lg flex items-end justify-center pt-4 overflow-hidden relative ${
          checked ? 'ring-4 ring-[#0047FF]' : ''
        }`}
        style={{ backgroundColor: c.themeColor }}
      >
        {/* Gleam sheen across rating 5 cards */}
        {c.rating === 5 && !isHemat && (
          <div
            aria-hidden="true"
            className="star5-gleam pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent z-10"
          />
        )}
        <CharImage
          src={c.fullBodyUrl || c.avatarUrl}
          alt={c.name}
          accent={c.themeColor}
          fit="contain"
          position="object-bottom"
          transparentBg
          lazy
          maxDim={420}
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {selectMode ? (
          <motion.div
            animate={{ scale: checked ? 1.12 : 1 }}
            transition={SPRING_BOUNCY}
            className="absolute top-2.5 left-2.5 w-7 h-7 rounded bg-white text-[#0047FF] flex items-center justify-center"
          >
            {checked ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
          </motion.div>
        ) : (
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.82 }}
            transition={SPRING_BOUNCY}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              playPop();
              if (!c.isFavorite) {
                const r = e.currentTarget.getBoundingClientRect();
                burstHeartConfetti(
                  (r.left + r.width / 2) / window.innerWidth,
                  (r.top + r.height / 2) / window.innerHeight,
                  intensity
                );
              }
              onToggleFav(c.id);
            }}
            className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-md flex items-center justify-center transition-colors ${
              c.isFavorite ? 'bg-[#FF6B1A] text-white' : 'bg-white/90 text-[#111318]/60 hover:text-[#FF6B1A]'
            }`}
            aria-label="Favorit"
          >
            <Heart size={15} fill={c.isFavorite ? 'currentColor' : 'none'} />
          </motion.button>
        )}
      </div>
    </TiltCard>
    <div className="space-y-0.5">
      <div className="font-display font-bold text-base text-[#111318] dark:text-white truncate">
        {c.name}
      </div>
      <div className="flex items-center justify-between text-xs text-[#111318]/55 dark:text-white/55">
        <span className="truncate">{fandomName}</span>
        <span className="inline-flex items-center gap-0.5 font-bold text-[#FF6B1A] tabular-nums shrink-0 ml-1">
          <Star size={12} fill="currentColor" /> {c.rating}
        </span>
      </div>
    </div>
  </motion.div>
  );
});

export const CollectionView: React.FC = () => {
  const {
    characters,
    fandoms,
    selectedFandomId,
    setSelectedFandomId,
    openCharacter,
    toggleFavorite,
    trashCharacters,
    bulkUpdateCharacters,
    saveFandom,
    deleteFandom,
    reorderFandoms,
    startEditCharacter,
    jumpToHeightCompare,
    mergeCharactersToFolder,
    settings,
    updateSettings,
    pushToast,
  } = useApp();
  const { jiggleMode, hoveredMergeId, bindLiquidItem } = useLiquidOS();
  const { isHemat, intensity } = useMotionPrefs();

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [query, setQuery] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [subFilter, setSubFilter] = useState('all');
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>(() =>
    settings.characterOrder && settings.characterOrder.length > 0 ? 'custom' : 'newest'
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkTargetFandom, setBulkTargetFandom] = useState('');
  const [quickChar, setQuickChar] = useState<Character | null>(null);
  const [radialPos] = useState<{ x: number; y: number } | null>(null);
  const gridWrapRef = useRef<HTMLDivElement>(null);
  const gridVisible = useVisibleAnimation(gridWrapRef);

  const [fandomModalOpen, setFandomModalOpen] = useState(false);
  const [editingFandom, setEditingFandom] = useState<Fandom | null>(null);
  const [fmName, setFmName] = useState('');
  const [fmNameShake, setFmNameShake] = useState(0);
  const [fmDesc, setFmDesc] = useState('');
  const [fmLogo, setFmLogo] = useState('');
  const [fmColor, setFmColor] = useState('#0047FF');
  const [fmCover, setFmCover] = useState('');
  const [fmSubs, setFmSubs] = useState('');
  const [fmFields, setFmFields] = useState<CustomFieldDef[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldType>('text');
  const [newFieldOpts, setNewFieldOpts] = useState('');

  const openFandomEditor = useCallback((fm?: Fandom) => {
    if (fm) {
      setEditingFandom(fm);
      setFmName(fm.name);
      setFmDesc(fm.description);
      setFmLogo(fm.logoText);
      setFmColor(fm.color);
      setFmCover(fm.coverUrl);
      setFmSubs(fm.subCategories.join(', '));
      setFmFields(fm.customFields || []);
    } else {
      setEditingFandom(null);
      setFmName('');
      setFmDesc('');
      setFmLogo('');
      setFmColor('#FF6B1A');
      setFmCover('');
      setFmSubs('Season 1, Faksi Utama');
      setFmFields([]);
    }
    setFandomModalOpen(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onNewFandom = () => openFandomEditor();
    window.addEventListener('kk-open-new-fandom', onNewFandom);
    return () => window.removeEventListener('kk-open-new-fandom', onNewFandom);
  }, [openFandomEditor]);

  const handleSaveFandom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fmName.trim()) {
      setFmNameShake((n) => n + 1);
      return;
    }
    const isNew = !editingFandom;
    const obj: Fandom = {
      id: editingFandom?.id || uid('fandom'),
      name: fmName.trim(),
      description: fmDesc.trim(),
      coverUrl: fmCover,
      logoText: (fmLogo.trim() || fmName.trim().slice(0, 2)).toUpperCase().slice(0, 3),
      color: fmColor,
      subCategories: fmSubs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      customFields: fmFields,
      pinned: editingFandom?.pinned || false,
      order: editingFandom?.order ?? fandoms.length,
      isSystem: editingFandom?.isSystem,
      createdAt: editingFandom?.createdAt || new Date().toISOString(),
    };
    await saveFandom(obj, isNew);
    setFandomModalOpen(false);
    pushToast({ text: isNew ? `Universe "${obj.name}" dibuat.` : `Universe "${obj.name}" diperbarui.`, kind: 'success' });
  };

  const moveFandomOrder = useCallback(async (idx: number, dir: -1 | 1) => {
    const list = [...fandoms];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    await reorderFandoms(list.map((f) => f.id));
  }, [fandoms, reorderFandoms]);

  const handleReorderFandomById = useCallback(
    (dragId: string, overId: string) => {
      if (dragId === overId) return;
      const ids = fandoms.map((f) => f.id);
      const fromIdx = ids.indexOf(dragId);
      const toIdx = ids.indexOf(overId);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, moved);
      void reorderFandoms(ids);
    },
    [fandoms, reorderFandoms]
  );

  const handleOpenFandom = useCallback((id: string) => {
    setSubFilter('all');
    setSelectedFandomId(id);
  }, [setSelectedFandomId]);

  const handleToggleFandomPin = useCallback((fm: Fandom) => {
    void saveFandom({ ...fm, pinned: !fm.pinned });
  }, [saveFandom]);

  const activeFandom =
    selectedFandomId && selectedFandomId !== 'all'
      ? fandoms.find((f) => f.id === selectedFandomId) || null
      : null;

  const filteredChars = useMemo(() => {
    const base =
      selectedFandomId === 'all'
        ? characters
        : characters.filter((c) => c.fandomId === selectedFandomId);
    const q = query.trim().toLowerCase();
    const list = base.filter((c) => {
      if (favOnly && !c.isFavorite) return false;
      if (subFilter !== 'all' && c.subCategory !== subFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.nickname.toLowerCase().includes(q) ||
        c.occupation.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    const orderList = settings.characterOrder || [];
    const orderRank = new Map<string, number>();
    orderList.forEach((id, i) => orderRank.set(id, i));
    return [...list].sort((a, b) => {
      if (sortBy === 'custom' && orderRank.size > 0) {
        const ra = orderRank.get(a.id) ?? 99999;
        const rb = orderRank.get(b.id) ?? 99999;
        if (ra !== rb) return ra - rb;
      }
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'height_desc') return (b.heightCm || 0) - (a.heightCm || 0);
      if (sortBy === 'height_asc') return (a.heightCm || 9999) - (b.heightCm || 9999);
      return (b.discoveredAt || b.createdAt).localeCompare(a.discoveredAt || a.createdAt);
    });
  }, [characters, selectedFandomId, query, subFilter, favOnly, sortBy, settings.characterOrder]);

  const handleReorderCharById = useCallback(
    (dragId: string, overId: string) => {
      if (dragId === overId) return;
      const baseIds = characters.map((c) => c.id);
      const currentOrder =
        settings.characterOrder && settings.characterOrder.length > 0
          ? [
              ...settings.characterOrder.filter((id) => baseIds.includes(id)),
              ...baseIds.filter((id) => !settings.characterOrder!.includes(id)),
            ]
          : filteredChars.map((c) => c.id).concat(
              baseIds.filter((id) => !filteredChars.some((c) => c.id === id))
            );
      const fromIdx = currentOrder.indexOf(dragId);
      const toIdx = currentOrder.indexOf(overId);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = currentOrder.splice(fromIdx, 1);
      currentOrder.splice(toIdx, 0, moved);
      if (sortBy !== 'custom') setSortBy('custom');
      updateSettings({ characterOrder: currentOrder });
    },
    [characters, settings.characterOrder, filteredChars, sortBy, updateSettings]
  );

  const handleMergeChar = useCallback(
    (sourceId: string, targetId: string) => {
      void mergeCharactersToFolder(sourceId, targetId);
    },
    [mergeCharactersToFolder]
  );

  const handleCompareSingle = useCallback(
    (id: string) => {
      jumpToHeightCompare([id]);
    },
    [jumpToHeightCompare]
  );

  const handleDeleteSingle = useCallback(
    (id: string) => {
      void trashCharacters([id]);
    },
    [trashCharacters]
  );

  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedFandomId, query, subFilter, favOnly, sortBy, viewMode]);

  useEffect(() => {
    if (visibleCount >= filteredChars.length) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(filteredChars.length, prev + PAGE_SIZE));
        }
      },
      { rootMargin: '280px 0px' }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [visibleCount, filteredChars.length]);

  const visibleChars = useMemo(
    () => filteredChars.slice(0, visibleCount),
    [filteredChars, visibleCount]
  );

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  useBodyScrollLock(fandomModalOpen || Boolean(quickChar && radialPos));

  const FandomModal = (
    <Portal>
      <AnimatePresence>
        {fandomModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/55"
            onClick={() => setFandomModalOpen(false)}
          >
          <motion.form
            initial={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            transition={isHemat ? { duration: 0.12 } : SPRING_SNAP}
            onSubmit={handleSaveFandom}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90svh] overflow-y-auto rounded-2xl liquid-glass-heavy liquid-glass-sheen p-6 space-y-4 shadow-2xl"
          >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl text-[#111318] dark:text-white">
            {editingFandom ? 'Edit universe' : 'Tambah universe'}
          </h2>
          <button
            type="button"
            onClick={() => setFandomModalOpen(false)}
            className="p-2 rounded-md hover:bg-[#EEF1F5] dark:hover:bg-[#14161B]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="sm:col-span-3 space-y-1">
            <span className="text-xs font-semibold text-[#111318]/65 dark:text-white/65">Nama universe</span>
            <input
              key={`fmname-${fmNameShake}`}
              value={fmName}
              onChange={(e) => setFmName(e.target.value)}
              placeholder="Mis. Aksara Langit"
              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#EEF1F5] dark:bg-[#14161B] border border-transparent input-glow text-sm ${
                fmNameShake > 0 && !fmName.trim() ? 'input-shake' : ''
              }`}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#111318]/65 dark:text-white/65">Logo (2–3)</span>
            <input
              value={fmLogo}
              onChange={(e) => setFmLogo(e.target.value)}
              maxLength={3}
              placeholder="AL"
              className="w-full px-3.5 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-sm uppercase font-bold text-center"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#111318]/65 dark:text-white/65">Deskripsi singkat</span>
          <textarea
            value={fmDesc}
            onChange={(e) => setFmDesc(e.target.value)}
            rows={2}
            className="w-full px-3.5 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-sm"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#111318]/65 dark:text-white/65">Warna tema</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={fmColor}
                onChange={(e) => setFmColor(e.target.value)}
                className="w-10 h-10 rounded-md border-0 bg-transparent cursor-pointer"
              />
              <input
                value={fmColor}
                onChange={(e) => setFmColor(e.target.value)}
                className="flex-1 px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-sm font-mono"
              />
            </div>
          </label>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#111318]/65 dark:text-white/65 block">Sampul universe</span>
            <label className="flex items-center justify-center min-h-[42px] px-3 rounded-md border border-dashed border-[#111318]/25 dark:border-white/25 text-xs font-semibold cursor-pointer hover:bg-[#EEF1F5] dark:hover:bg-[#14161B]">
              {fmCover ? 'Ganti gambar sampul' : 'Unggah gambar sampul'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const { url, thumb420, thumb200 } = await prepareUploadedImage(f);
                    void primeCharImageCache(url, thumb420, thumb200);
                    setFmCover(url);
                  }
                }}
              />
            </label>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#111318]/65 dark:text-white/65">
            Sub-kategori (pisahkan koma)
          </span>
          <input
            value={fmSubs}
            onChange={(e) => setFmSubs(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-sm"
          />
        </label>

        <div className="pt-3 border-t border-[#111318]/10 dark:border-white/10 space-y-2.5">
          <div className="text-xs font-bold text-[#111318] dark:text-white">
            Kolom khusus universe
          </div>
          {fmFields.map((fd, i) => (
            <div key={fd.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-sm">
              <span className="font-medium truncate">
                {fd.label}{' '}
                <span className="text-xs opacity-60">
                  ({fd.type}{fd.options?.length ? `: ${fd.options.join(', ')}` : ''})
                </span>
              </span>
              <button
                type="button"
                onClick={() => setFmFields((prev) => prev.filter((_, idx) => idx !== i))}
                className="text-rose-600 p-1"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              placeholder="Nama kolom"
              className="px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-xs"
            />
            <select
              value={newFieldType}
              onChange={(e) => setNewFieldType(e.target.value as CustomFieldType)}
              className="px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-xs"
            >
              <option value="text">Teks</option>
              <option value="number">Angka</option>
              <option value="select">Pilihan</option>
              <option value="date">Tanggal</option>
              <option value="bar">Bar (0-100)</option>
            </select>
            <button
              type="button"
              onClick={() => {
                if (!newFieldLabel.trim()) return;
                setFmFields((prev) => [
                  ...prev,
                  {
                    id: uid('fld'),
                    label: newFieldLabel.trim(),
                    type: newFieldType,
                    options:
                      newFieldType === 'select'
                        ? newFieldOpts
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                        : undefined,
                    max: newFieldType === 'bar' ? 100 : undefined,
                  },
                ]);
                setNewFieldLabel('');
                setNewFieldOpts('');
              }}
              className="px-3 py-2 rounded-md bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-xs font-bold"
            >
              Tambah kolom
            </button>
          </div>
          {newFieldType === 'select' && (
            <input
              value={newFieldOpts}
              onChange={(e) => setNewFieldOpts(e.target.value)}
              placeholder="Opsi pilihan (pisahkan koma)"
              className="w-full px-3 py-2 rounded-md bg-[#EEF1F5] dark:bg-[#14161B] text-xs"
            />
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#111318]/10 dark:border-white/10">
          <button
            type="button"
            onClick={() => setFandomModalOpen(false)}
            className="min-h-[42px] px-4 rounded-md text-sm font-semibold text-[#111318]/60 dark:text-white/60"
          >
            Batal
          </button>
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            type="submit"
            className="min-h-[42px] px-5 rounded-md text-sm font-bold text-white bg-[#0047FF] hover:opacity-90"
          >
            Simpan universe
          </motion.button>
        </div>
      </motion.form>
    </motion.div>
      )}
      </AnimatePresence>
    </Portal>
  );

  // === EDITORIAL PORTAL SELECTION SCREEN ===
  if (selectedFandomId === null) {
    return (
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <AnimatedTitle text="Pilih universe" />
            <p className="text-sm text-[#111318]/60 dark:text-white/60">
              Setiap universe punya tema warna, sub-kategori, dan kolom khusus sendiri.
            </p>
          </div>
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={() => openFandomEditor()}
            className="group min-h-[42px] px-4 rounded-md bg-[#0047FF] text-white text-sm font-bold flex items-center gap-1.5 hover:opacity-90"
          >
            <Plus size={16} className="transition-transform duration-200 group-hover:rotate-45" /> Tambah universe
          </motion.button>
        </div>

        {/* All Universe Feature Strip */}
        <motion.button
          whileTap={isHemat ? undefined : { scale: 0.985 }}
          onClick={() => {
            setSubFilter('all');
            setSelectedFandomId('all');
          }}
          className="w-full rounded-lg px-6 sm:px-8 py-6 text-left bg-[#111318] dark:bg-[#0047FF] text-white flex flex-wrap items-center justify-between gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/75">
              <Globe size={15} />
              <span>Indeks gabungan</span>
            </div>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              Semua universe
            </h2>
          </div>
          <div className="font-display font-extrabold text-4xl sm:text-5xl tabular-nums leading-none">
            {characters.length}
          </div>
        </motion.button>

        {/* Portal Cover Plates */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {fandoms.map((fm, idx) => (
            <FandomPortalCard
              key={fm.id}
              fm={fm}
              idx={idx}
              total={fandoms.length}
              count={characters.filter((c) => c.fandomId === fm.id).length}
              isHemat={isHemat}
              jiggleMode={jiggleMode}
              bindLiquidItem={bindLiquidItem}
              onReorderFandom={handleReorderFandomById}
              onOpen={handleOpenFandom}
              onTogglePin={handleToggleFandomPin}
              onMove={moveFandomOrder}
              onEdit={openFandomEditor}
              onDelete={deleteFandom}
            />
          ))}
        </div>

        {FandomModal}
      </div>
    );
  }

  // === EDITORIAL ALBUM VIEW ===
  const accent = activeFandom?.color || '#0047FF';
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <button
            onClick={() => {
              setSelectedFandomId(null);
              setSelectMode(false);
              setSelectedIds([]);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111318]/65 dark:text-white/65 hover:text-[#111318] dark:hover:text-white"
          >
            <ArrowLeft size={16} /> Semua portal
          </button>
          <AnimatedTitle text={activeFandom ? activeFandom.name : 'Semua universe'} accentColor={accent} />
        </div>
        <div className="flex items-center gap-2">
          {activeFandom && (
            <motion.button
              whileTap={isHemat ? undefined : { scale: 0.96 }}
              onClick={() => openFandomEditor(activeFandom)}
              className="min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1.5"
            >
              <Edit3 size={14} /> Edit tema
            </motion.button>
          )}
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={() =>
              startEditCharacter(null, activeFandom ? { fandomId: activeFandom.id } : undefined)
            }
            className="group min-h-[42px] px-4 rounded-md text-white text-sm font-bold flex items-center gap-1.5"
            style={{ backgroundColor: accent }}
          >
            <Plus size={16} className="transition-transform duration-200 group-hover:rotate-45" /> Tambah karakter
          </motion.button>
        </div>
      </div>

      {activeFandom && activeFandom.subCategories.length > 0 && (
        <LayoutGroup id={`subfilter-${activeFandom.id}`}>
          <motion.div
            layoutScroll
            className="relative isolate flex items-center gap-1.5 overflow-x-auto soft-scroll p-1 rounded-2xl glass-chip"
          >
            {['all', ...activeFandom.subCategories].map((sub) => {
              const act = subFilter === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => {
                    playPop();
                    setSubFilter(sub);
                  }}
                  className={`relative py-2 px-3.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                    act ? 'text-white' : 'text-[#111318]/65 dark:text-white/65 hover:text-[#111318] dark:hover:text-white'
                  }`}
                >
                  {act && (
                    <motion.span
                      layoutId="subfilter-pill"
                      transition={SPRING_LIQUID}
                      className="absolute inset-0 z-0 pointer-events-none rounded-xl liquid-drop-pill"
                      style={{ backgroundColor: accent }}
                    />
                  )}
                  <span className="relative z-10">{sub === 'all' ? 'Semua' : sub}</span>
                </button>
              );
            })}
          </motion.div>
        </LayoutGroup>
      )}

      {/* Search & Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {searchExpanded || query ? (
          <motion.div
            initial={isHemat ? false : { scaleX: 0.65, opacity: 0.7 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 min-w-[200px] relative origin-left"
          >
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#0047FF] dark:text-[#7BA4FF] pointer-events-none" />
            <input
              ref={searchInputRef}
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={() => {
                if (!query.trim()) setSearchExpanded(false);
              }}
              placeholder="Cari nama atau tag…"
              className="w-full min-h-[42px] pl-10 pr-9 rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] border border-transparent input-glow text-sm"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery('');
                setSearchExpanded(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md opacity-60 hover:opacity-100"
              aria-label="Tutup pencarian"
            >
              <X size={14} />
            </button>
          </motion.div>
        ) : (
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={() => {
              playClick();
              setSearchExpanded(true);
              window.setTimeout(() => searchInputRef.current?.focus(), 40);
            }}
            className="min-h-[42px] px-3.5 rounded-xl glass-btn text-[#111318] dark:text-white text-xs font-bold inline-flex items-center gap-1.5"
            aria-label="Buka kolom pencarian"
          >
            <Search size={15} />
            <span>Cari</span>
          </motion.button>
        )}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          className="min-h-[42px] px-3 rounded-xl glass-btn text-[#111318] dark:text-white text-xs font-bold"
        >
          <option value="custom">Urutan saya</option>
          <option value="newest">Terbaru</option>
          <option value="name">Nama (A–Z)</option>
          <option value="rating">Rating tertinggi</option>
          <option value="height_desc">Tertinggi</option>
          <option value="height_asc">Terpendek</option>
        </select>
        <motion.button
          animate={favOnly && !isHemat ? { scale: [1, 1.1, 1] } : { scale: 1 }}
          whileTap={isHemat ? undefined : { scale: 0.96 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          onClick={() => {
            playPop();
            setFavOnly((v) => !v);
          }}
          className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
            favOnly ? 'bg-[#FF6B1A] text-white liquid-drop-pill' : 'glass-btn text-[#111318] dark:text-white'
          }`}
        >
          <Heart size={14} fill={favOnly ? 'currentColor' : 'none'} /> Favorit
        </motion.button>
        <motion.button
          whileTap={isHemat ? undefined : { scale: 0.96 }}
          onClick={() => {
            setSelectMode((v) => !v);
            setSelectedIds([]);
          }}
          className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
            selectMode ? 'bg-[#111318] dark:bg-white text-white dark:text-[#111318]' : 'glass-btn text-[#111318] dark:text-white'
          }`}
        >
          <CheckSquare size={14} /> Pilih
        </motion.button>
        <LayoutGroup id="collection-viewmode">
          <div className="relative isolate flex items-center p-0.5 rounded-xl glass-chip">
            {([
              ['grid', Grid, 'Grid'],
              ['list', LayoutList, 'Daftar'],
              ['shelf', Library, 'Rak'],
            ] as const).map(([m, Icon, lbl]) => {
              const active = viewMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    playPop();
                    setViewMode(m);
                  }}
                  className={`relative min-h-[36px] px-2.5 rounded-lg flex items-center transition-colors ${
                    active
                      ? 'text-[#111318] dark:text-white'
                      : 'text-[#111318]/55 dark:text-white/55 hover:text-[#111318] dark:hover:text-white'
                  }`}
                  aria-label={`Tampilan ${lbl}`}
                  title={lbl}
                >
                  {active && (
                    <motion.span
                      layoutId="viewmode-pill"
                      transition={SPRING_LIQUID}
                      className="absolute inset-0 z-0 pointer-events-none rounded-lg bg-white dark:bg-[#14161B] shadow-sm"
                    />
                  )}
                  <Icon size={15} className="relative z-10" />
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      {/* Bulk Edit Bar */}
      <AnimatePresence>
        {selectMode && selectedIds.length > 0 && (
          <motion.div
            initial={isHemat ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isHemat ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="p-3.5 rounded-lg bg-[#111318] dark:bg-[#1E2129] text-white flex flex-wrap items-center gap-2.5"
          >
          <span className="text-xs font-bold mr-1 tabular-nums">{selectedIds.length} dipilih</span>
          <div className="flex items-center gap-1.5">
            <select
              value={bulkTargetFandom}
              onChange={(e) => setBulkTargetFandom(e.target.value)}
              className="px-2.5 py-1.5 rounded bg-white/10 text-xs text-white"
            >
              <option value="">Pindah ke universe</option>
              {fandoms.map((f) => (
                <option key={f.id} value={f.id} className="text-black">{f.name}</option>
              ))}
            </select>
            <button
              disabled={!bulkTargetFandom}
              onClick={async () => {
                await bulkUpdateCharacters(
                  selectedIds,
                  (c) => ({ ...c, fandomId: bulkTargetFandom, subCategory: '' }),
                  `Memindahkan ${selectedIds.length} karakter ke universe lain`
                );
                setBulkTargetFandom('');
                setSelectedIds([]);
                setSelectMode(false);
              }}
              className="px-2.5 py-1.5 rounded bg-[#0047FF] text-xs font-bold disabled:opacity-40 flex items-center gap-1"
            >
              <FolderInput size={13} /> Pindah
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder="Tambah tag"
              className="w-28 px-2.5 py-1.5 rounded bg-white/10 text-xs text-white placeholder:text-white/50"
            />
            <button
              disabled={!bulkTag.trim()}
              onClick={async () => {
                const t = bulkTag.trim().toLowerCase();
                await bulkUpdateCharacters(
                  selectedIds,
                  (c) => ({ ...c, tags: Array.from(new Set([...c.tags, t])) }),
                  `Menambah tag ${t} ke ${selectedIds.length} karakter`
                );
                setBulkTag('');
              }}
              className="px-2.5 py-1.5 rounded bg-[#2BB673] text-xs font-bold disabled:opacity-40 flex items-center gap-1"
            >
              <Tag size={13} /> Tambah
            </button>
          </div>
          <button
            onClick={async () => {
              await trashCharacters(selectedIds);
              setSelectedIds([]);
              setSelectMode(false);
            }}
            className="group ml-auto px-3 py-1.5 rounded bg-rose-600 text-xs font-bold flex items-center gap-1"
          >
            <Trash2 size={13} className="icon-trash-hover" /> Hapus
          </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Character Plates */}
      {filteredChars.length === 0 ? (
        <EmptyStateIllustration
          icon={<Search size={24} />}
          title="Belum ada karakter di tampilan ini."
          subtitle="Tambah karakter baru atau ubah kata kunci pencarian dan filter."
          action={
            <motion.button
              whileTap={isHemat ? undefined : { scale: 0.96 }}
              onClick={() =>
                startEditCharacter(null, activeFandom ? { fandomId: activeFandom.id } : undefined)
              }
              className="px-4 py-2.5 rounded-md text-white text-sm font-bold"
              style={{ backgroundColor: accent }}
            >
              Tambah karakter pertama
            </motion.button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div
          ref={gridWrapRef}
          data-offscreen={!gridVisible ? 'true' : undefined}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5"
        >
          {visibleChars.map((c, idx) => {
            const fm = fandoms.find((f) => f.id === c.fandomId);
            return (
              <CollectionGridCard
                key={c.id}
                c={c}
                fandomName={fm?.name || 'Karakter Orisinal'}
                idx={idx}
                checked={selectedIds.includes(c.id)}
                selectMode={selectMode}
                isHemat={isHemat}
                intensity={intensity}
                jiggleMode={jiggleMode}
                isMergeTarget={hoveredMergeId === c.id}
                bindLiquidItem={bindLiquidItem}
                onReorderChar={handleReorderCharById}
                onMergeChar={handleMergeChar}
                onToggleSelect={toggleSelect}
                onOpenChar={openCharacter}
                onEditChar={startEditCharacter}
                onCompareChar={handleCompareSingle}
                onDeleteChar={handleDeleteSingle}
                onToggleFav={toggleFavorite}
              />
            );
          })}
        </div>
      ) : viewMode === 'list' ? (
        <div className="divide-y divide-[#111318]/10 dark:divide-white/10 border-y border-[#111318]/10 dark:border-white/10">
          {visibleChars.map((c) => {
            const fm = fandoms.find((f) => f.id === c.fandomId);
            const checked = selectedIds.includes(c.id);
            const dragBind = bindLiquidItem({
              item: {
                kind: 'char',
                id: c.id,
                label: c.name,
                accent: c.themeColor,
                imageUrl: c.avatarUrl || c.fullBodyUrl || undefined,
              },
              contextMenu: {
                title: c.name,
                subtitle: fm?.name || 'Orisinal',
                accent: c.themeColor,
                isFavorite: c.isFavorite,
                onOpen: () => openCharacter(c.id),
                onEdit: () => startEditCharacter(c.id),
                onToggleFavorite: () => toggleFavorite(c.id),
                onCompare: () => handleCompareSingle(c.id),
                onDelete: () => handleDeleteSingle(c.id),
              },
              onReorder: handleReorderCharById,
              onMergeIntoFolder: handleMergeChar,
              disabled: isHemat || selectMode,
            });
            return (
              <div
                key={c.id}
                data-liquid-kind="char"
                data-liquid-id={c.id}
                onPointerDown={dragBind.onPointerDown}
                onPointerMove={dragBind.onPointerMove}
                onPointerUp={dragBind.onPointerUp}
                onPointerCancel={dragBind.onPointerCancel}
                onContextMenu={dragBind.onContextMenu}
                onClick={(e) => {
                  if (dragBind.consumeLiquidAction()) return;
                  if (selectMode) toggleSelect(c.id);
                  else openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                }}
                className={`flex items-center gap-4 py-3.5 hover:bg-[#EEF1F5]/50 dark:hover:bg-[#1E2129]/60 px-2 cursor-pointer transition-colors select-none kk-cv-auto ${
                  hoveredMergeId === c.id ? 'kk-merge-target rounded-xl' : ''
                }`}
              >
                {selectMode && (
                  <div className="text-[#0047FF]">
                    {checked ? <CheckSquare size={18} /> : <Square size={18} className="opacity-40" />}
                  </div>
                )}
                <div className="w-12 h-12 rounded-md overflow-hidden shrink-0" style={{ backgroundColor: hexWithAlpha(c.themeColor, 0.2) }}>
                  <CharImage
                    src={c.avatarUrl || c.fullBodyUrl}
                    alt={c.name}
                    accent={c.themeColor}
                    lazy
                    maxDim={200}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display font-bold text-base text-[#111318] dark:text-white truncate">
                    {c.name}
                  </div>
                  <div className="text-xs text-[#111318]/55 dark:text-white/55 truncate">
                    {fm?.name || 'Orisinal'}
                    {c.occupation ? ` — ${c.occupation}` : ''}
                  </div>
                </div>
                <div className="hidden sm:block text-sm font-semibold tabular-nums text-[#111318]/65 dark:text-white/65">
                  {c.heightCm ? `${c.heightCm} cm` : '-'}
                </div>
                <div className="inline-flex items-center gap-0.5 text-[#FF6B1A] text-xs font-bold tabular-nums">
                  <Star size={13} fill="currentColor" /> {c.rating}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-10 pt-2">
          {Array.from({ length: Math.ceil(visibleChars.length / 4) }).map((_, rowIdx) => {
            const slice = visibleChars.slice(rowIdx * 4, rowIdx * 4 + 4);
            return (
              <div key={rowIdx} className="kk-cv-auto">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-2 items-end">
                  {slice.map((c) => {
                    const fm = fandoms.find((f) => f.id === c.fandomId);
                    const dragBind = bindLiquidItem({
                      item: {
                        kind: 'char',
                        id: c.id,
                        label: c.name,
                        accent: c.themeColor,
                        imageUrl: c.avatarUrl || c.fullBodyUrl || undefined,
                      },
                      contextMenu: {
                        title: c.name,
                        subtitle: fm?.name || 'Orisinal',
                        accent: c.themeColor,
                        isFavorite: c.isFavorite,
                        onOpen: () => openCharacter(c.id),
                        onEdit: () => startEditCharacter(c.id),
                        onToggleFavorite: () => toggleFavorite(c.id),
                        onCompare: () => handleCompareSingle(c.id),
                        onDelete: () => handleDeleteSingle(c.id),
                      },
                      onReorder: handleReorderCharById,
                      onMergeIntoFolder: handleMergeChar,
                      disabled: isHemat || selectMode,
                    });
                    return (
                      <button
                        key={c.id}
                        data-liquid-kind="char"
                        data-liquid-id={c.id}
                        onPointerDown={dragBind.onPointerDown}
                        onPointerMove={dragBind.onPointerMove}
                        onPointerUp={dragBind.onPointerUp}
                        onPointerCancel={dragBind.onPointerCancel}
                        onContextMenu={dragBind.onContextMenu}
                        onClick={(e) => {
                          if (dragBind.consumeLiquidAction()) return;
                          openCharacter(c.id, e.currentTarget.getBoundingClientRect());
                        }}
                        className={`group flex flex-col items-center select-none rounded-xl ${
                          jiggleMode && !isHemat ? 'kk-jiggle' : ''
                        } ${hoveredMergeId === c.id ? 'kk-merge-target' : ''}`}
                      >
                        <div className="h-44 sm:h-56 w-full flex items-end justify-center">
                          <CharImage
                            src={c.fullBodyUrl || c.avatarUrl}
                            alt={c.name}
                            accent={c.themeColor}
                            fit="contain"
                            position="object-bottom"
                            transparentBg
                            lazy
                            maxDim={420}
                            className="h-full w-full transition-transform duration-300 group-hover:-translate-y-1"
                          />
                        </div>
                        <span className="mt-1 text-xs font-display font-bold text-[#111318] dark:text-white truncate max-w-full">
                          {c.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="h-2 bg-[#111318] dark:bg-white/80 mt-2" />
              </div>
            );
          })}
        </div>
      )}

      {filteredChars.length > visibleCount && (
        <div ref={loadMoreRef} className="flex justify-center pt-2">
          <button
            onClick={() => setVisibleCount((prev) => Math.min(filteredChars.length, prev + PAGE_SIZE))}
            className="min-h-[42px] px-5 rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] text-sm font-bold text-[#111318] dark:text-white hover:bg-[#0047FF] hover:text-white transition-colors tabular-nums"
          >
            Muat lebih banyak ({filteredChars.length - visibleCount} tersisa)
          </button>
        </div>
      )}

      {FandomModal}

      {/* Long-press Radial Arc Menu (Tahap C) — viewport-clamped so never clipped on 360px phones */}
      <Portal>
        <AnimatePresence>
          {quickChar && radialPos && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => {
                playSheetClose();
                setQuickChar(null);
              }}
              className="fixed inset-0 z-[64] bg-black/55"
            >
            <div
              className="fixed"
              style={{ left: radialPos.x, top: radialPos.y }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Name label pill above radial ring */}
              <motion.div
                initial={isHemat ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={SPRING_SNAP}
                className="absolute left-0 -translate-x-1/2 -top-[116px] px-3 py-1 rounded-full liquid-glass-heavy text-xs font-display font-extrabold text-[#111318] dark:text-white whitespace-nowrap shadow-lg pointer-events-none"
              >
                {quickChar.name}
              </motion.div>

              {/* Center Avatar / Close Button */}
              <motion.button
                initial={isHemat ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={SPRING_BOUNCY}
                onClick={() => {
                  playSheetClose();
                  setQuickChar(null);
                }}
                aria-label="Tutup menu radial"
                className="relative -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full overflow-hidden ring-4 ring-white dark:ring-[#1E2129] shadow-2xl bg-white dark:bg-[#1E2129]"
              >
                <CharImage
                  src={quickChar.avatarUrl || quickChar.fullBodyUrl}
                  alt={quickChar.name}
                  accent={quickChar.themeColor}
                  className="w-full h-full"
                />
                <span className="absolute inset-0 bg-black/25 flex items-center justify-center text-white opacity-0 hover:opacity-100 transition-opacity">
                  <X size={18} />
                </span>
              </motion.button>

              {/* 4 Orbiting Radial Actions */}
              {([
                {
                  key: 'fav',
                  label: quickChar.isFavorite ? 'Batal' : 'Favorit',
                  dx: 0,
                  dy: -72,
                  color: '#FF4D79',
                  icon: <Heart size={18} fill={quickChar.isFavorite ? 'currentColor' : 'none'} />,
                  action: () => {
                    playPop();
                    if (!quickChar.isFavorite) {
                      burstHeartConfetti(
                        radialPos.x / window.innerWidth,
                        radialPos.y / window.innerHeight,
                        intensity
                      );
                    }
                    toggleFavorite(quickChar.id);
                    setQuickChar(null);
                  },
                },
                {
                  key: 'height',
                  label: 'Tinggi',
                  dx: 74,
                  dy: 0,
                  color: '#0047FF',
                  icon: <Ruler size={18} />,
                  action: () => {
                    playClick();
                    jumpToHeightCompare([quickChar.id]);
                    setQuickChar(null);
                  },
                },
                {
                  key: 'edit',
                  label: 'Edit',
                  dx: -74,
                  dy: 0,
                  color: '#2BB673',
                  icon: <Edit3 size={18} className="icon-pencil-hover" />,
                  action: () => {
                    playClick();
                    startEditCharacter(quickChar.id);
                    setQuickChar(null);
                  },
                },
                {
                  key: 'del',
                  label: 'Hapus',
                  dx: 0,
                  dy: 74,
                  color: '#E11D48',
                  icon: <Trash2 size={18} className="icon-trash-hover" />,
                  action: async () => {
                    playDelete();
                    const id = quickChar.id;
                    setQuickChar(null);
                    await trashCharacters([id]);
                  },
                },
              ]).map((item, idx) => (
                <motion.button
                  key={item.key}
                  initial={isHemat ? { opacity: 0 } : { x: 0, y: 0, scale: 0.3, opacity: 0 }}
                  animate={{ x: item.dx, y: item.dy, scale: 1, opacity: 1 }}
                  exit={isHemat ? { opacity: 0 } : { x: 0, y: 0, scale: 0.3, opacity: 0 }}
                  transition={
                    isHemat
                      ? { duration: 0.1 }
                      : { ...SPRING_BOUNCY, delay: idx * 0.035 }
                  }
                  whileTap={isHemat ? undefined : { scale: 0.86 }}
                  onClick={item.action}
                  className="group absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                >
                  <span
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-xl ring-2 ring-white/90"
                    style={{ backgroundColor: item.color }}
                  >
                    {item.icon}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/95 dark:bg-[#141720]/95 text-[10px] font-extrabold text-[#111318] dark:text-white shadow">
                    {item.label}
                  </span>
                </motion.button>
              ))}
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
    </div>
  );
};
