import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, type PanInfo } from 'motion/react';
import {
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Heart,
  Plus,
  Ruler,
  Star,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cmToFeetInches, hexWithAlpha, prepareUploadedImage, shadeHex } from '../lib/imageUtils';
import { exportCharacterCardDownload } from '../lib/exportImport';
import { uid } from '../lib/db';
import { RELATION_META, type Character, type CharacterVersion, type MotionIntensity, type RelationshipLink } from '../types';
import { CharImage, primeCharImageCache } from '../components/CharImage';
import { Portal, useBodyScrollLock } from '../components/Portal';
import { RadarChart } from '../components/RadarChart';
import {
  ActionMorphButton,
  AnimatedCounter,
  LiquidGlassSurface,
  TactileButton,
  useMotionPrefs,
} from '../components/TactileUI';
import {
  SPRING_BOUNCY,
  SPRING_LIQUID,
  SPRING_SNAP,
  burstHeartConfetti,
  getIntensityTransition,
} from '../lib/motionPresets';
import {
  playClick,
  playDelete,
  playNav,
  playPop,
  playSheetClose,
  playSheetOpen,
  playSuccess,
  playToggle,
} from '../lib/sound';

type DetailTab = 'profil' | 'statistik' | 'cerita' | 'galeri' | 'hubungan' | 'catatan';

const DetailProfileTab = React.memo<{
  character: Character;
  displayHeight: number | null;
  accent: string;
  isHemat: boolean;
  intensity: MotionIntensity;
}>(({ character, displayHeight, accent, isHemat, intensity }) => (
  <div className="space-y-8">
    {character.quote && (
      <blockquote className="text-lg sm:text-xl font-display font-semibold leading-snug text-[#111318] dark:text-white max-w-[60ch]">
        “{character.quote}”
      </blockquote>
    )}

    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5">
      {[
        ['Asal', character.origin],
        ['Sumber', character.source],
        ['Gender', character.gender],
        ['Umur', character.age],
        ['Ulang tahun', character.birthday],
        ['Tinggi', displayHeight ? `${displayHeight} cm (${cmToFeetInches(displayHeight)})` : 'Belum diisi'],
        ['Berat', character.weight],
        ['Ras', character.race],
        ['Pekerjaan', character.occupation],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs font-medium text-[#111318]/55 dark:text-white/55">{k}</dt>
            <dd className="text-sm font-bold text-[#111318] dark:text-white mt-0.5 tabular-nums">{v}</dd>
          </div>
        ))}
    </dl>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 pt-6 border-t border-[#111318]/10 dark:border-white/10">
      {[
        ['Kepribadian', character.personality],
        ['Suka', character.likes],
        ['Tidak suka', character.dislikes],
        ['Kemampuan', character.abilities],
        ['Kelemahan', character.weaknesses],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="space-y-1">
            <div className="text-xs font-bold text-[#111318]/55 dark:text-white/55">{k}</div>
            <p className="text-sm text-[#111318]/85 dark:text-white/85 leading-relaxed max-w-[65ch]">{v}</p>
          </div>
        ))}
    </div>

    {character.tags.length > 0 && (
      <div className="text-xs text-[#111318]/60 dark:text-white/60">
        Tag: {character.tags.join(', ')}
      </div>
    )}

    {character.customFields.length > 0 && (
      <div className="pt-6 border-t border-[#111318]/10 dark:border-white/10 space-y-4">
        <h3 className="font-display font-bold text-base text-[#111318] dark:text-white">
          Data khusus
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
          {character.customFields.map((cf) => (
            <div key={cf.defId} className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#111318]/60 dark:text-white/60">
                <span>{cf.label}</span>
                {cf.type === 'bar' && (
                  <span className="tabular-nums font-bold text-[#111318] dark:text-white">
                    {cf.value} / {cf.max || 100}
                  </span>
                )}
              </div>
              {cf.type === 'bar' ? (
                <div className="h-2 bg-[#EEF1F5] dark:bg-[#1E2129] rounded-full overflow-hidden">
                  <motion.div
                    initial={isHemat ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={getIntensityTransition(intensity, SPRING_SNAP)}
                    className="h-full rounded-full origin-left"
                    style={{
                      width: `${Math.min(100, (Number(cf.value) / (cf.max || 100)) * 100)}%`,
                      backgroundColor: accent,
                    }}
                  />
                </div>
              ) : (
                <div className="text-sm font-bold text-[#111318] dark:text-white">
                  {cf.value || '-'} {cf.unit || ''}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
));

const DetailStatsTab = React.memo<{
  character: Character;
  accent: string;
  isHemat: boolean;
}>(({ character, accent, isHemat }) => {
  const axes = useMemo(() => character.stats.map((s) => s.label), [character.stats]);
  const series = useMemo(
    () => [
      {
        id: character.id,
        label: character.name,
        color: accent,
        values: character.stats.map((s) => s.value),
      },
    ],
    [character.id, character.name, character.stats, accent]
  );
  const totalScore = useMemo(() => character.stats.reduce((a, b) => a + b.value, 0), [character.stats]);
  const avgScore = character.stats.length ? Math.round(totalScore / character.stats.length) : 0;

  return (
    <div className="space-y-6">
      {character.stats.length >= 3 && <RadarChart axes={axes} series={series} />}
      <div className="space-y-3.5 max-w-xl">
        {character.stats.map((s, idx) => (
          <div key={s.id} className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="font-semibold text-[#111318]/80 dark:text-white/80">{s.label}</span>
              <span className="tabular-nums font-bold text-[#111318] dark:text-white">
                {s.value}
              </span>
            </div>
            <div className="h-2.5 bg-[#EEF1F5] dark:bg-[#1E2129] rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ scaleX: Math.max(0, Math.min(1, s.value / 100)) }}
                transition={
                  isHemat
                    ? { duration: 0.08 }
                    : { ...SPRING_SNAP, delay: Math.min(5, idx) * 0.03 }
                }
                className="h-full w-full rounded-full origin-left"
                style={{ backgroundColor: accent }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="text-sm text-[#111318]/65 dark:text-white/65 tabular-nums">
        Total skor{' '}
        <strong className="text-[#111318] dark:text-white">
          <AnimatedCounter value={totalScore} skip={isHemat} />
        </strong>
        {'  '}Rata-rata{' '}
        <strong className="text-[#111318] dark:text-white">
          <AnimatedCounter value={avgScore} skip={isHemat} />
        </strong>
      </div>
    </div>
  );
});

const DetailGalleryTab = React.memo<{
  gallery: Character['gallery'];
  accent: string;
  isHemat: boolean;
  onAddGallery: (files: FileList | null) => void;
  onZoom: (url: string) => void;
}>(({ gallery, accent, isHemat, onAddGallery, onZoom }) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium text-[#111318]/65 dark:text-white/65 tabular-nums">
        {gallery.length} foto tersimpan
      </span>
      <label
        className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
        style={{ backgroundColor: accent }}
      >
        <Plus size={14} /> Tambah foto
        <input
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => onAddGallery(e.target.files)}
        />
      </label>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
      {gallery.map((g) => (
        <motion.button
          key={g.id}
          whileTap={isHemat ? undefined : { scale: 0.96 }}
          onClick={() => {
            playClick();
            onZoom(g.url);
          }}
          className="group text-left space-y-1.5 kk-cv-auto"
        >
          <div className="aspect-[3/4] rounded-xl overflow-hidden bg-[#EEF1F5] dark:bg-[#1E2129]">
            <CharImage
              src={g.url}
              alt={g.caption}
              accent={accent}
              lazy
              maxDim={420}
              className="w-full h-full group-hover:scale-105 transition-transform duration-300"
            />
          </div>
          <div className="text-xs font-medium text-[#111318]/75 dark:text-white/75 line-clamp-1">
            {g.caption}
          </div>
        </motion.button>
      ))}
    </div>
  </div>
));

const DetailRelationsTab = React.memo<{
  relatedLinks: { link: RelationshipLink; other: Character }[];
  isHemat: boolean;
  onSelect: (charId: string) => void;
}>(({ relatedLinks, isHemat, onSelect }) => (
  <div className="divide-y divide-[#111318]/10 dark:divide-white/10">
    {relatedLinks.length === 0 ? (
      <p className="text-sm text-[#111318]/55 dark:text-white/55 py-4">
        Belum ada hubungan tercatat. Tambahkan di menu Peta Hubungan.
      </p>
    ) : (
      relatedLinks.map(({ link, other }) => {
        const rm = RELATION_META[link.type];
        return (
          <motion.button
            key={link.id}
            whileTap={isHemat ? undefined : { scale: 0.98 }}
            onClick={() => onSelect(other.id)}
            className="w-full flex items-center gap-4 py-3.5 hover:opacity-85 text-left transition-opacity"
          >
            <CharImage
              src={other.avatarUrl || other.fullBodyUrl}
              alt={other.name}
              accent={other.themeColor}
              lazy
              maxDim={200}
              className="w-12 h-12 rounded-xl shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-base text-[#111318] dark:text-white truncate">
                {other.name}
              </div>
              <div className="text-xs text-[#111318]/60 dark:text-white/60 truncate">
                <span className="font-bold" style={{ color: rm.color }}>
                  {rm.label}
                </span>
                {link.label ? ` — ${link.label}` : ''}
              </div>
            </div>
          </motion.button>
        );
      })
    )}
  </div>
));

const DetailNotesTab = React.memo<{
  characterId: string;
  savedNotes: string;
  accent: string;
  onSave: (nextNotes: string) => Promise<void>;
}>(({ characterId, savedNotes, accent, onSave }) => {
  const [noteDraft, setNoteDraft] = useState<string | null>(null);

  useEffect(() => {
    setNoteDraft(null);
  }, [characterId]);

  return (
    <div className="space-y-3">
      <textarea
        value={noteDraft ?? savedNotes ?? ''}
        onChange={(e) => setNoteDraft(e.target.value)}
        rows={6}
        placeholder="Tulis catatan pribadi, fakta unik, atau ide cerita"
        className="w-full p-4 rounded-xl bg-[#EEF1F5]/90 dark:bg-[#1E2129]/90 border border-transparent input-glow text-sm leading-relaxed text-[#111318] dark:text-white"
      />
      {noteDraft !== null && (
        <div className="flex justify-end gap-2">
          <TactileButton
            rippleColor="rgba(17,19,24,0.12)"
            onClick={() => setNoteDraft(null)}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-[#111318]/65 dark:text-white/65"
          >
            Batal
          </TactileButton>
          <ActionMorphButton
            sound="none"
            onAction={async () => {
              await onSave(noteDraft);
              setNoteDraft(null);
            }}
            icon={<Edit3 size={15} />}
            label="Simpan catatan"
            doneLabel="Tersimpan!"
            className="px-5 py-2 rounded-xl text-sm font-bold text-white shadow-sm"
            style={{ backgroundColor: accent }}
          />
        </div>
      )}
    </div>
  );
});

export const CharacterDetailView: React.FC = () => {
  const {
    selectedCharId,
    charOriginRect,
    charFlight,
    closeCharacter,
    openCharacter,
    characters,
    fandoms,
    relationships,
    toggleFavorite,
    startEditCharacter,
    trashCharacters,
    duplicateCharacter,
    jumpToHeightCompare,
    jumpToStatCompare,
    saveCharacter,
    pushToast,
  } = useApp();

  const { intensity, isHemat, speed, speedFactor } = useMotionPrefs();

  const [tab, setTab] = useState<DetailTab>('profil');
  const [tabDir, setTabDir] = useState<1 | -1>(1);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [sheetMoving, setSheetMoving] = useState(false);
  const sheetScrollTopRef = useRef(0);
  const sheetScrollRafRef = useRef<number | null>(null);
  const heroStageRef = useRef<HTMLDivElement>(null);
  const mobileSheetSwipeRef = useRef<HTMLDivElement>(null);
  const [newVerOpen, setNewVerOpen] = useState(false);
  const [newVerLabel, setNewVerLabel] = useState('');
  const [newVerHeight, setNewVerHeight] = useState('');
  const [newVerColor, setNewVerColor] = useState('');
  const [newVerImg, setNewVerImg] = useState('');
  const [newVerShake, setNewVerShake] = useState(0);
  const [heartBurst, setHeartBurst] = useState(0);
  const [isPeelingDelete, setIsPeelingDelete] = useState(false);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [swipeHintDir, setSwipeHintDir] = useState<'prev' | 'next' | null>(null);
  const swipeRafRef = useRef<number | null>(null);
  const pendingSwipeXRef = useRef(0);
  const swipeTrackRef = useRef<{
    x: number;
    y: number;
    time: number;
    locked: 'h' | 'v' | null;
  } | null>(null);

  const favBtnRef = useRef<HTMLButtonElement>(null);

  const applyHeroTransform = useCallback(
    (scrollTop: number, expanded: boolean) => {
      const el = heroStageRef.current;
      if (!el) return;
      if (isHemat) {
        el.style.transform = '';
        return;
      }
      const ty = -(expanded ? 24 : Math.min(20, scrollTop / 14));
      const sc = Math.max(
        0.76,
        1 - (expanded ? 0.14 : 0) - Math.min(0.1, scrollTop / 1600)
      );
      el.style.transform = `translate3d(0, ${ty}px, 0) scale(${sc.toFixed(3)})`;
    },
    [isHemat]
  );

  useEffect(() => {
    sheetScrollTopRef.current = 0;
    applyHeroTransform(0, sheetExpanded);
  }, [selectedCharId, sheetExpanded, applyHeroTransform]);

  useEffect(() => {
    setSwipeHintDir(null);
    if (mobileSheetSwipeRef.current) {
      mobileSheetSwipeRef.current.style.transform = '';
    }
  }, [selectedCharId]);

  useEffect(() => {
    return () => {
      if (sheetScrollRafRef.current) cancelAnimationFrame(sheetScrollRafRef.current);
      if (swipeRafRef.current) cancelAnimationFrame(swipeRafRef.current);
    };
  }, []);

  const handleSheetScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (isHemat) return;
    const top = e.currentTarget.scrollTop;
    sheetScrollTopRef.current = top;
    if (sheetScrollRafRef.current) return;
    sheetScrollRafRef.current = requestAnimationFrame(() => {
      sheetScrollRafRef.current = null;
      applyHeroTransform(sheetScrollTopRef.current, sheetExpanded);
    });
  };

  const charIndex = useMemo(
    () => characters.findIndex((c) => c.id === selectedCharId),
    [characters, selectedCharId]
  );
  const character = charIndex >= 0 ? characters[charIndex] : null;

  useBodyScrollLock(Boolean(character));

  const fandom = useMemo(
    () => fandoms.find((f) => f.id === character?.fandomId),
    [fandoms, character]
  );

  const relatedLinks = useMemo(() => {
    if (!character) return [];
    return relationships
      .filter((r) => r.sourceId === character.id || r.targetId === character.id)
      .map((r) => {
        const otherId = r.sourceId === character.id ? r.targetId : r.sourceId;
        const other = characters.find((c) => c.id === otherId);
        return other ? { link: r, other } : null;
      })
      .filter(Boolean) as { link: (typeof relationships)[number]; other: (typeof characters)[number] }[];
  }, [relationships, character, characters]);

  // Play opening sound once when detail view mounts
  useEffect(() => {
    playSheetOpen();
    return undefined;
  }, []);

  // Keyboard navigation (Esc to close, Left/Right arrows to switch)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (zoomSrc) setZoomSrc(null);
        else {
          playSheetClose();
          closeCharacter();
        }
      } else if (e.key === 'ArrowLeft' && characters.length > 1 && charIndex >= 0) {
        setSlideDir(-1);
        setActiveVersionId(null);
        playNav();
        openCharacter(characters[(charIndex - 1 + characters.length) % characters.length].id);
      } else if (e.key === 'ArrowRight' && characters.length > 1 && charIndex >= 0) {
        setSlideDir(1);
        setActiveVersionId(null);
        playNav();
        openCharacter(characters[(charIndex + 1) % characters.length].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomSrc, closeCharacter, characters, charIndex, openCharacter]);

  // Compute transform from the pressed card's bounding box to full screen (shared layout effect)
  const originTransform = useMemo(() => {
    if (!charOriginRect || typeof window === 'undefined') {
      return { x: 0, y: 24, scaleX: 0.92, scaleY: 0.92, opacity: 0 };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cx = charOriginRect.left + charOriginRect.width / 2;
    const cy = charOriginRect.top + charOriginRect.height / 2;
    return {
      x: cx - vw / 2,
      y: cy - vh / 2,
      scaleX: Math.max(0.22, Math.min(0.95, charOriginRect.width / vw)),
      scaleY: Math.max(0.22, Math.min(0.95, charOriginRect.height / vh)),
      opacity: 0.85,
    };
  }, [charOriginRect]);

  if (!character) return null;

  const activeVersion =
    character.versions.find((v) => v.id === activeVersionId) || null;
  const accent = activeVersion?.themeColor || character.themeColor || '#0047FF';
  const displayArt =
    activeVersion?.fullBodyUrl || character.fullBodyUrl || activeVersion?.avatarUrl || character.avatarUrl;
  const displayHeight = activeVersion?.heightCm ?? character.heightCm;

  const nameParts = character.name.trim().split(/\s+/);
  const firstName = nameParts[0] || character.name;
  const restName = nameParts.slice(1).join(' ');

  const goPrev = () => {
    if (characters.length < 2) return;
    setSlideDir(-1);
    setActiveVersionId(null);
    playNav();
    const nextIdx = (charIndex - 1 + characters.length) % characters.length;
    openCharacter(characters[nextIdx].id);
  };

  const goNext = () => {
    if (characters.length < 2) return;
    setSlideDir(1);
    setActiveVersionId(null);
    playNav();
    const nextIdx = (charIndex + 1) % characters.length;
    openCharacter(characters[nextIdx].id);
  };

  const handleClose = () => {
    playSheetClose();
    closeCharacter();
  };

  const handleFavorite = () => {
    const willBeFav = !character.isFavorite;
    playToggle(willBeFav);
    if (willBeFav) {
      setHeartBurst((n) => n + 1);
      if (favBtnRef.current) {
        const rect = favBtnRef.current.getBoundingClientRect();
        burstHeartConfetti(
          (rect.left + rect.width / 2) / window.innerWidth,
          (rect.top + rect.height / 2) / window.innerHeight,
          intensity
        );
      } else {
        burstHeartConfetti(0.5, 0.3, intensity);
      }
    }
    toggleFavorite(character.id);
  };

  const handlePeelDelete = () => {
    if (isPeelingDelete) return;
    playDelete();
    if (isHemat) {
      trashCharacters([character.id]);
      return;
    }
    setIsPeelingDelete(true);
    setTimeout(() => {
      trashCharacters([character.id]);
      setIsPeelingDelete(false);
    }, 360);
  };

  const handleAddGallery = async (files: FileList | null) => {
    if (!files?.length) return;
    const additions = [];
    for (const f of Array.from(files)) {
      const { url, thumb420, thumb200 } = await prepareUploadedImage(f);
      void primeCharImageCache(url, thumb420, thumb200);
      additions.push({
        id: uid('gal'),
        url,
        caption: f.name.replace(/\.[^/.]+$/, ''),
        addedAt: new Date().toISOString().slice(0, 10),
        kind: 'gallery' as const,
      });
    }
    await saveCharacter({ ...character, gallery: [...additions, ...character.gallery] });
    playSuccess();
    pushToast({ text: `${additions.length} foto ditambahkan ke galeri.`, kind: 'success' });
  };

  const handleAddVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVerLabel.trim()) {
      setNewVerShake((n) => n + 1);
      return;
    }
    const ver: CharacterVersion = {
      id: uid('ver'),
      label: newVerLabel.trim(),
      fullBodyUrl: newVerImg || character.fullBodyUrl,
      avatarUrl: newVerImg || character.avatarUrl,
      heightCm: newVerHeight ? Number(newVerHeight) : character.heightCm || undefined,
      themeColor: newVerColor || character.themeColor,
    };
    await saveCharacter({ ...character, versions: [...character.versions, ver] });
    setActiveVersionId(ver.id);
    setNewVerOpen(false);
    setNewVerLabel('');
    setNewVerHeight('');
    setNewVerColor('');
    setNewVerImg('');
    playSuccess();
    pushToast({ text: `Versi "${ver.label}" ditambahkan.`, kind: 'success' });
  };

  const handleSaveNotes = async (nextNotes: string) => {
    await saveCharacter({ ...character, notes: nextNotes });
    playSuccess();
    pushToast({ text: 'Catatan disimpan.', kind: 'success' });
  };

  const handleStageDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (characters.length < 2) return;
    if (info.offset.x > 65 || info.velocity.x > 340) {
      goPrev();
    } else if (info.offset.x < -65 || info.velocity.x < -340) {
      goNext();
    }
  };

  const handleDetailTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (zoomSrc || characters.length < 2 || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('.soft-scroll, input, textarea, select, [data-no-swipe="true"]')
    ) {
      swipeTrackRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeTrackRef.current = { x: t.clientX, y: t.clientY, time: Date.now(), locked: null };
  };

  const resetSwipeVisuals = () => {
    if (swipeRafRef.current) {
      cancelAnimationFrame(swipeRafRef.current);
      swipeRafRef.current = null;
    }
    pendingSwipeXRef.current = 0;
    if (mobileSheetSwipeRef.current) {
      mobileSheetSwipeRef.current.style.transform = '';
    }
    setSwipeHintDir(null);
  };

  const handleDetailTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const tr = swipeTrackRef.current;
    if (!tr || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - tr.x;
    const dy = t.clientY - tr.y;

    if (!tr.locked) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        tr.locked = 'h';
      } else {
        tr.locked = 'v';
        return;
      }
    }

    if (tr.locked === 'h') {
      const clamped = Math.max(-56, Math.min(56, dx * 0.34));
      pendingSwipeXRef.current = clamped;
      if (!swipeRafRef.current) {
        swipeRafRef.current = requestAnimationFrame(() => {
          swipeRafRef.current = null;
          const x = pendingSwipeXRef.current;
          if (mobileSheetSwipeRef.current) {
            mobileSheetSwipeRef.current.style.transform = x !== 0 ? `translate3d(${x.toFixed(1)}px, 0, 0)` : '';
          }
          const nextDir = x > 10 ? 'prev' : x < -10 ? 'next' : null;
          setSwipeHintDir((prev) => (prev === nextDir ? prev : nextDir));
        });
      }
    }
  };

  const handleDetailTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const tr = swipeTrackRef.current;
    swipeTrackRef.current = null;
    resetSwipeVisuals();
    if (!tr || tr.locked !== 'h' || characters.length < 2) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - tr.x;
    const elapsed = Math.max(1, Date.now() - tr.time);
    const isFlick = elapsed < 260 && Math.abs(dx) >= 34;
    if (dx >= 56 || (isFlick && dx > 0)) {
      goPrev();
    } else if (dx <= -56 || (isFlick && dx < 0)) {
      goNext();
    }
  };

  const handleSheetDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y < -45 || info.velocity.y < -360) {
      playPop();
      setSheetExpanded(true);
    } else if (info.offset.y > 120 || info.velocity.y > 520) {
      if (sheetExpanded) {
        playPop();
        setSheetExpanded(false);
      } else {
        handleClose();
      }
    } else if (info.offset.y > 40 && sheetExpanded) {
      setSheetExpanded(false);
    }
  };

  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'profil', label: 'Profil' },
    { id: 'statistik', label: 'Statistik' },
    { id: 'cerita', label: 'Cerita' },
    { id: 'galeri', label: 'Galeri' },
    { id: 'hubungan', label: 'Hubungan' },
    { id: 'catatan', label: 'Catatan' },
  ];

  const tabTransition = getIntensityTransition(intensity, SPRING_LIQUID, speed);
  const prevChar =
    characters.length > 1 && charIndex >= 0
      ? characters[(charIndex - 1 + characters.length) % characters.length]
      : null;
  const nextChar =
    characters.length > 1 && charIndex >= 0
      ? characters[(charIndex + 1) % characters.length]
      : null;

  const InfoPanelContent = (
    <div className="space-y-6">
      {/* Desktop Top Controls Row */}
      <div className="hidden lg:flex items-center justify-between gap-4 pb-4 border-b border-[#111318]/10 dark:border-white/10">
        <TactileButton
          sound="none"
          rippleColor="rgba(0,71,255,0.14)"
          onClick={handleClose}
          className="min-h-[40px] px-2 -ml-2 rounded-lg flex items-center gap-2 text-sm font-bold text-[#111318] dark:text-white hover:text-[#0047FF] dark:hover:text-[#7BA4FF] transition-colors"
        >
          <ArrowLeft size={17} /> Kembali
        </TactileButton>

        <div className="flex items-center gap-1.5">
          {characters.length > 1 && (
            <>
              <span className="text-xs tabular-nums font-semibold text-[#111318]/55 dark:text-white/55 mr-2">
                {charIndex + 1} / {characters.length}
              </span>
              <TactileButton
                sound="none"
                rippleColor="rgba(0,71,255,0.16)"
                onClick={goPrev}
                className="min-h-[38px] min-w-[38px] rounded-xl glass-btn text-[#111318] dark:text-white flex items-center justify-center transition-colors"
                aria-label="Karakter sebelumnya"
              >
                <ChevronLeft size={17} />
              </TactileButton>
              <TactileButton
                sound="none"
                rippleColor="rgba(0,71,255,0.16)"
                onClick={goNext}
                className="min-h-[38px] min-w-[38px] rounded-xl glass-btn text-[#111318] dark:text-white flex items-center justify-center transition-colors"
                aria-label="Karakter berikutnya"
              >
                <ChevronRight size={17} />
              </TactileButton>
            </>
          )}
          {displayArt && (
            <TactileButton
              rippleColor="rgba(0,71,255,0.16)"
              onClick={() => setZoomSrc(displayArt)}
              className="min-h-[38px] min-w-[38px] rounded-xl glass-btn text-[#111318] dark:text-white flex items-center justify-center transition-colors"
              aria-label="Perbesar foto"
            >
              <ZoomIn size={17} />
            </TactileButton>
          )}
        </div>
      </div>

      {/* Magazine Masthead Identity — step 2 in reveal order */}
      <motion.div
        key={`id-${character.id}`}
        initial={isHemat ? false : { opacity: 0, x: slideDir * 20, y: 8 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={
          isHemat
            ? { duration: 0.08 }
            : { duration: 0.28 * speedFactor, delay: 0.1 * speedFactor, ease: [0.22, 1, 0.36, 1] }
        }
        className="space-y-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-[38px] sm:text-[52px] lg:text-[60px] tracking-[-0.025em] leading-[0.95] text-[#111318] dark:text-white">
              <span className="block">{firstName}</span>
              {restName && <span className="block">{restName}</span>}
            </h1>
            {character.nickname && (
              <p
                className="mt-2.5 text-base sm:text-lg font-bold transition-colors duration-300"
                style={{ color: accent }}
              >
                {character.nickname}
              </p>
            )}
          </div>

          {/* Heart button with burst ring */}
          <div className="relative shrink-0">
            <AnimatePresence>
              {heartBurst > 0 && !isHemat && (
                <div key={heartBurst} className="pointer-events-none absolute inset-0">
                  <motion.span
                    initial={{ scale: 0.5, opacity: 0.95 }}
                    animate={{ scale: 2.35, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.52, ease: 'easeOut' }}
                    className="absolute inset-0 rounded-2xl border-2 border-[#FF4D79]"
                  />
                  {[0, 60, 120, 180, 240, 300].map((deg) => (
                    <motion.span
                      key={deg}
                      initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                      animate={{
                        x: Math.cos((deg * Math.PI) / 180) * 34,
                        y: Math.sin((deg * Math.PI) / 180) * 34,
                        scale: 0,
                        opacity: 0,
                      }}
                      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute left-1/2 top-1/2 w-2 h-2 -ml-1 -mt-1 rounded-full bg-[#FF4D79]"
                    />
                  ))}
                </div>
              )}
            </AnimatePresence>
            <motion.button
              ref={favBtnRef}
              onClick={handleFavorite}
              whileTap={isHemat ? undefined : { scale: 0.78 }}
              animate={
                character.isFavorite && !isHemat
                  ? { scale: [1, 1.28, 0.95, 1.08, 1] }
                  : { scale: 1 }
              }
              transition={
                character.isFavorite && !isHemat
                  ? { duration: 0.44, ease: [0.22, 1, 0.36, 1], times: [0, 0.25, 0.55, 0.8, 1] }
                  : getIntensityTransition(intensity, SPRING_BOUNCY)
              }
              className="relative z-10 min-h-[48px] min-w-[48px] rounded-2xl flex items-center justify-center border shadow-sm transition-colors"
              style={{
                backgroundColor: character.isFavorite ? '#FF4D79' : 'rgba(255,255,255,0.55)',
                borderColor: character.isFavorite ? '#FF4D79' : 'rgba(148,163,184,0.38)',
                color: character.isFavorite ? '#FFFFFF' : '#64748B',
              }}
              aria-label={character.isFavorite ? 'Hapus dari favorit' : 'Tambah ke favorit'}
            >
              <Heart size={21} fill={character.isFavorite ? 'currentColor' : 'none'} />
            </motion.button>
          </div>
        </div>

        {/* Clean factual line */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#111318]/75 dark:text-white/75">
          <span className="font-bold text-[#111318] dark:text-white">
            {fandom?.name || 'Karakter Orisinal'}
          </span>
          {character.subCategory && <span>{character.subCategory}</span>}
          <span className="inline-flex items-center gap-0.5" aria-label={`Rating ${character.rating} dari 5`}>
            {[1, 2, 3, 4, 5].map((n) => {
              const filled = n <= character.rating;
              return (
                <motion.span
                  key={`${character.id}-star-${n}`}
                  initial={isHemat || !filled ? false : { scale: 0.35, rotate: -22, opacity: 0.3 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={
                    isHemat
                      ? { duration: 0.08 }
                      : { ...SPRING_BOUNCY, delay: Math.min(0.28, n * 0.055) }
                  }
                  className="inline-flex"
                >
                  <Star
                    size={15}
                    className={filled ? 'text-[#FF6B1A]' : 'text-[#111318]/20 dark:text-white/20'}
                    fill={filled ? 'currentColor' : 'none'}
                  />
                </motion.span>
              );
            })}
          </span>
          {character.discoveredAt && (
            <span className="tabular-nums text-xs">
              Ditemukan {character.discoveredAt}
            </span>
          )}
        </div>

        {/* Version switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {character.versions.map((v, i) => {
            const isAct = activeVersionId ? activeVersionId === v.id : i === 0;
            return (
              <TactileButton
                key={v.id}
                onClick={() => setActiveVersionId(v.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                style={{
                  backgroundColor: isAct ? accent : hexWithAlpha(accent, 0.14),
                  color: isAct ? '#FFFFFF' : accent,
                }}
              >
                {v.label}
              </TactileButton>
            );
          })}
          <TactileButton
            rippleColor="rgba(0,71,255,0.14)"
            onClick={() => setNewVerOpen((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#111318]/75 dark:text-white/75 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129] inline-flex items-center gap-1"
          >
            <motion.span
              animate={{ rotate: newVerOpen ? 45 : 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex"
            >
              <Plus size={13} />
            </motion.span>
            Tambah versi
          </TactileButton>
        </div>

        <AnimatePresence>
          {newVerOpen && (
            <motion.form
              initial={isHemat ? false : { opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={getIntensityTransition(intensity, SPRING_SNAP)}
              onSubmit={handleAddVersion}
              className="p-4 rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] space-y-3"
            >
              <div className="text-xs font-bold text-[#111318] dark:text-white">
                Versi atau bentuk alternatif
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  key={`newver-${newVerShake}`}
                  value={newVerLabel}
                  onChange={(e) => setNewVerLabel(e.target.value)}
                  placeholder="Nama versi (mis. Mode Tempur)"
                  className={`px-3 py-2 rounded-lg bg-white dark:bg-[#14161B] text-sm border border-[#111318]/12 dark:border-white/12 input-glow sm:col-span-2 ${
                    newVerShake > 0 && !newVerLabel.trim() ? 'input-shake' : ''
                  }`}
                />
                <input
                  type="number"
                  value={newVerHeight}
                  onChange={(e) => setNewVerHeight(e.target.value)}
                  placeholder="Tinggi cm"
                  className="px-3 py-2 rounded-lg bg-white dark:bg-[#14161B] text-sm border border-[#111318]/12 dark:border-white/12"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#14161B] border border-[#111318]/15 dark:border-white/15 text-xs font-semibold cursor-pointer">
                  {newVerImg ? 'Gambar dipilih' : 'Pilih gambar versi'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const { url, thumb420, thumb200 } = await prepareUploadedImage(f);
                        void primeCharImageCache(url, thumb420, thumb200);
                        setNewVerImg(url);
                      }
                    }}
                  />
                </label>
                <input
                  type="color"
                  value={newVerColor || character.themeColor}
                  onChange={(e) => setNewVerColor(e.target.value)}
                  className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                  aria-label="Warna tema versi"
                />
                <TactileButton
                  sound="none"
                  type="submit"
                  className="ml-auto px-4 py-1.5 rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: accent }}
                >
                  Simpan versi
                </TactileButton>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Action Bar — step 3 in reveal order */}
      <motion.div
        key={`act-${character.id}`}
        initial={isHemat ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={isHemat ? { duration: 0.08 } : { duration: 0.28, delay: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-wrap items-center gap-2"
      >
        <TactileButton
          onClick={() => jumpToHeightCompare([character.id])}
          className="min-h-[44px] px-5 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 shadow-sm transition-colors"
          style={{ backgroundColor: accent }}
        >
          <Ruler size={16} /> Bandingkan tinggi
        </TactileButton>
        <TactileButton
          rippleColor="rgba(0,71,255,0.14)"
          onClick={() => jumpToStatCompare([character.id])}
          className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold glass-btn text-[#111318] dark:text-white inline-flex items-center gap-1.5"
        >
          <BarChart3 size={16} /> VS Stat
        </TactileButton>
        <TactileButton
          rippleColor="rgba(0,71,255,0.14)"
          onClick={() => startEditCharacter(character.id)}
          className="group min-h-[44px] px-3.5 rounded-xl text-sm font-semibold glass-btn text-[#111318] dark:text-white inline-flex items-center gap-1.5"
        >
          <Edit3 size={16} className="icon-pencil-hover" /> Edit
        </TactileButton>
        <ActionMorphButton
          sound="none"
          rippleColor="rgba(43,182,115,0.22)"
          onAction={async () => {
            await exportCharacterCardDownload(character, fandom);
            playSuccess();
            pushToast({ text: 'Kartu PNG diunduh.', kind: 'success' });
          }}
          icon={<Download size={16} />}
          label="Kartu PNG"
          doneLabel="Diunduh!"
          className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold glass-btn text-[#111318] dark:text-white inline-flex items-center gap-1.5"
        />
        <ActionMorphButton
          sound="none"
          rippleColor="rgba(43,182,115,0.22)"
          onAction={() => {
            playSuccess();
            duplicateCharacter(character.id);
          }}
          icon={<Copy size={16} />}
          className="min-h-[44px] w-[44px] rounded-xl glass-btn text-[#111318]/85 dark:text-white/85 flex items-center justify-center"
          aria-label="Duplikat karakter"
          title="Duplikat"
        />
        <TactileButton
          sound="none"
          rippleColor="rgba(225,29,72,0.22)"
          onClick={handlePeelDelete}
          className="group min-h-[44px] w-[44px] rounded-xl bg-rose-500/12 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center hover:bg-rose-500/20"
          aria-label="Pindah ke sampah"
          title="Pindah ke sampah"
        >
          <Trash2 size={16} className="icon-trash-hover" />
        </TactileButton>
      </motion.div>

      {/* Sliding Liquid Tab Strip — isolated so pill always renders behind labels */}
      <LayoutGroup id={`detail-tabs-${character.id}`}>
        <motion.div
          key={`tabs-${character.id}`}
          layoutScroll
          initial={isHemat ? false : { opacity: 1, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={isHemat ? { duration: 0.08 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="relative isolate flex gap-1 overflow-x-auto soft-scroll p-1 rounded-2xl glass-chip"
        >
          {tabs.map((t, tIdx) => {
            const isAct = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  const curIdx = tabs.findIndex((x) => x.id === tab);
                  setTabDir(tIdx >= curIdx ? 1 : -1);
                  playPop();
                  setTab(t.id);
                }}
                className={`relative px-3.5 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
                  isAct
                    ? 'text-white'
                    : 'text-[#111318]/65 dark:text-white/65 hover:text-[#111318] dark:hover:text-white'
                }`}
              >
                {isAct && (
                  <motion.span
                    layoutId="detail-tab-pill"
                    transition={tabTransition}
                    className="absolute inset-0 z-0 pointer-events-none rounded-xl liquid-drop-pill"
                    style={{ backgroundColor: accent }}
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </motion.div>
      </LayoutGroup>

      {/* TAB CONTENT — instant mount without exit delay so Statistik radar draws immediately */}
      <motion.div
        key={`${character.id}-${tab}`}
        initial={isHemat ? false : { opacity: 1, x: tabDir * 14 }}
        animate={{ opacity: 1, x: 0 }}
        transition={isHemat ? { duration: 0.08 } : { duration: 0.18 * speedFactor, ease: [0.22, 1, 0.36, 1] }}
      >
        {tab === 'profil' && (
          <DetailProfileTab
            character={character}
            displayHeight={displayHeight}
            accent={accent}
            isHemat={isHemat}
            intensity={intensity}
          />
        )}

        {tab === 'statistik' && (
          <DetailStatsTab character={character} accent={accent} isHemat={isHemat} />
        )}

        {tab === 'cerita' && (
          <p className="text-[15px] sm:text-base leading-[1.75] text-[#111318]/85 dark:text-white/85 whitespace-pre-line max-w-[65ch]">
            {character.story || 'Belum ada cerita latar untuk karakter ini. Tekan Edit untuk mulai menulis.'}
          </p>
        )}

        {tab === 'galeri' && (
          <DetailGalleryTab
            gallery={character.gallery}
            accent={accent}
            isHemat={isHemat}
            onAddGallery={handleAddGallery}
            onZoom={setZoomSrc}
          />
        )}

        {tab === 'hubungan' && (
          <DetailRelationsTab
            relatedLinks={relatedLinks}
            isHemat={isHemat}
            onSelect={(id) => {
              playNav();
              setActiveVersionId(null);
              openCharacter(id);
            }}
          />
        )}

        {tab === 'catatan' && (
          <DetailNotesTab
            characterId={character.id}
            savedNotes={character.notes}
            accent={accent}
            onSave={handleSaveNotes}
          />
        )}
      </motion.div>
    </div>
  );

  const cardExpandTransition = isHemat
    ? { duration: 0.1 }
    : { duration: 0.28 * speedFactor, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <Portal>
      <motion.div
        initial={{ opacity: 1 }}
        animate={
          isPeelingDelete
            ? {
                opacity: 0,
                scaleX: 0.86,
                scaleY: 0.86,
                rotate: 9,
                y: 220,
                x: 0,
              }
            : { opacity: 1, scaleX: 1, scaleY: 1, rotate: 0, x: 0, y: 0 }
        }
        exit={isHemat ? { opacity: 0 } : { y: '100%', scale: 1, opacity: 1 }}
        transition={
          isPeelingDelete
            ? { duration: 0.32 * speedFactor, ease: [0.55, 0, 0.85, 0.4] }
            : cardExpandTransition
        }
        style={{ transformOrigin: 'center bottom' }}
        onTouchStart={handleDetailTouchStart}
        onTouchMove={handleDetailTouchMove}
        onTouchEnd={handleDetailTouchEnd}
        onTouchCancel={() => {
          swipeTrackRef.current = null;
          resetSwipeVisuals();
        }}
        className="fixed inset-0 z-[70] flex flex-col lg:flex-row bg-white dark:bg-[#14161B] overflow-hidden overscroll-contain"
      >
        {/* Floating horizontal swipe indicator pill */}
        {swipeHintDir && (prevChar || nextChar) && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 z-[72] pointer-events-none px-3.5 py-2 rounded-2xl liquid-glass-heavy shadow-2xl text-xs font-display font-extrabold text-[#111318] dark:text-white flex items-center gap-1.5 ${
              swipeHintDir === 'prev' ? 'left-3' : 'right-3'
            }`}
          >
            {swipeHintDir === 'prev' && prevChar ? (
              <>
                <ChevronLeft size={15} />
                <span className="max-w-[140px] truncate">{prevChar.name}</span>
              </>
            ) : nextChar ? (
              <>
                <span className="max-w-[140px] truncate">{nextChar.name}</span>
                <ChevronRight size={15} />
              </>
            ) : null}
          </div>
        )}

        {/* BOLD FULL-BLEED COLOR-BLOCK STAGE — smooth color melt on character switch */}
        <motion.div
          drag={isHemat || characters.length < 2 ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.28}
          onDragEnd={handleStageDragEnd}
          data-no-swipe="true"
          className="relative lg:w-[44%] xl:w-[42%] h-[48svh] lg:h-full shrink-0 flex items-end justify-center overflow-hidden touch-pan-y"
          style={{
            backgroundColor: accent,
            backgroundImage: `linear-gradient(165deg, ${accent} 0%, ${shadeHex(accent, -18)} 100%)`,
            transition: `background-color ${Math.round(480 * speedFactor)}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        >
          {/* Subtle melting ambient highlight disc */}
          <motion.div
            key={`disc-${accent}`}
            initial={isHemat ? false : { scale: 0.75, opacity: 0.1 }}
            animate={{ scale: 1, opacity: zoomSrc ? 0.08 : 0.22 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-white"
          />

          {/* Mobile Liquid Glass Top Bar over Color Block */}
          <div className="lg:hidden absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 right-3 z-20 flex items-center justify-between gap-2">
          <LiquidGlassSurface variant="bar" refract={false} glare={!isHemat} className="rounded-xl liquid-glass-sheen">
            <TactileButton
              sound="none"
              rippleColor="rgba(255,255,255,0.4)"
              onClick={handleClose}
              className="min-h-[42px] px-3.5 rounded-xl text-[#111318] dark:text-white text-sm font-bold flex items-center gap-1.5"
            >
              <ArrowLeft size={17} /> Kembali
            </TactileButton>
          </LiquidGlassSurface>
          {(characters.length > 1 || displayArt) && (
            <LiquidGlassSurface variant="bar" refract={false} glare={false} className="flex items-center rounded-xl p-0.5 gap-0.5 liquid-glass-sheen">
              {characters.length > 1 && (
                <>
                  <TactileButton
                    sound="none"
                    onClick={goPrev}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-[#111318] dark:text-white flex items-center justify-center"
                    aria-label="Karakter sebelumnya"
                  >
                    <ChevronLeft size={18} />
                  </TactileButton>
                  <TactileButton
                    sound="none"
                    onClick={goNext}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-[#111318] dark:text-white flex items-center justify-center"
                    aria-label="Karakter berikutnya"
                  >
                    <ChevronRight size={18} />
                  </TactileButton>
                </>
              )}
              {displayArt && (
                <TactileButton
                  onClick={() => setZoomSrc(displayArt)}
                  className="min-h-[38px] min-w-[38px] rounded-lg text-[#111318] dark:text-white flex items-center justify-center"
                  aria-label="Perbesar foto"
                >
                  <ZoomIn size={18} />
                </TactileButton>
              )}
            </LiquidGlassSurface>
          )}
        </div>

        {/* Full-body artwork entering cleanly from bottom; shrinks smoothly on mobile as sheet rises/scrolls */}
        <button
          onClick={() => {
            if (!displayArt) return;
            playClick();
            setZoomSrc(displayArt);
          }}
          className="relative z-10 h-full w-full flex items-end justify-center pt-14 lg:pt-12 pb-6 lg:pb-10 px-6 lg:px-10 cursor-zoom-in"
        >
          <div
            ref={heroStageRef}
            data-detail-hero-stage
            className="relative h-full max-h-[82vh] w-full max-w-[420px] origin-bottom transition-transform duration-200 ease-out lg:!transform-none"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-40 h-4 rounded-full bg-black/22"
            />
            <AnimatePresence mode="popLayout" initial={true}>
              <motion.div
                key={`${character.id}-${activeVersion?.id || 'base'}`}
                initial={
                  isHemat
                    ? { opacity: 1 }
                    : charFlight?.mode === 'open' && charFlight.charId === character.id
                      ? { opacity: 0.9, y: 0, x: 0, scale: 1 }
                      : { opacity: 0.85, y: 20, x: slideDir * 20, scale: 0.96 }
                }
                animate={{ opacity: charFlight?.mode === 'open' && charFlight.charId === character.id ? 0.05 : 1, y: 0, x: 0, scale: 1 }}
                exit={
                  isHemat
                    ? { opacity: 0 }
                    : { opacity: 0, y: 16, x: -slideDir * 32, scale: 0.95 }
                }
                transition={
                  charFlight?.mode === 'open' && charFlight.charId === character.id
                    ? { duration: 0.16 * speedFactor, ease: [0.22, 1, 0.36, 1] }
                    : getIntensityTransition(intensity, SPRING_BOUNCY, speed)
                }
                className="h-full w-full flex items-end justify-center"
              >
                <CharImage
                  src={displayArt}
                  alt={character.name}
                  accent={accent}
                  fit="contain"
                  position="object-bottom"
                  transparentBg
                  className="h-full w-full"
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </button>

        {/* Crisp height figure anchored on bottom-left of color block */}
        {displayHeight && (
          <motion.div
            key={`h-${character.id}-${displayHeight}`}
            initial={isHemat ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={getIntensityTransition(intensity, SPRING_SNAP, speed)}
            className="hidden lg:block absolute bottom-7 left-7 z-20 text-white"
          >
            <div className="font-display font-extrabold text-3xl leading-none tabular-nums">
              {displayHeight} cm
            </div>
            <div className="text-xs text-white/85 font-medium mt-1 tabular-nums">
              {cmToFeetInches(displayHeight)}
            </div>
          </motion.div>
        )}

        {/* Mobile swipe hint pill */}
        {characters.length > 1 && (
          <div className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/32 text-white text-[10px] font-bold pointer-events-none tabular-nums flex items-center gap-1">
            <ChevronLeft size={11} />
            <span>Geser · {charIndex + 1} / {characters.length}</span>
            <ChevronRight size={11} />
          </div>
        )}
      </motion.div>

      {/* Desktop Right Editorial Column */}
      <div className="hidden lg:block flex-1 h-full overflow-y-auto soft-scroll bg-white dark:bg-[#14161B] px-10 xl:px-16 py-9">
        <div className="max-w-2xl">{InfoPanelContent}</div>
      </div>

      {/* Mobile Heavy Liquid Glass Draggable Bottom Sheet — pure GPU y-transform, blur off while moving */}
      <div
        ref={mobileSheetSwipeRef}
        className="lg:hidden absolute inset-x-0 bottom-0 h-[88svh] z-30 pointer-events-none"
      >
        <motion.div
          animate={{
            y: sheetExpanded ? 0 : '32svh',
          }}
          transition={getIntensityTransition(intensity, SPRING_SNAP, speed)}
          onAnimationStart={() => setSheetMoving(true)}
          onAnimationComplete={() => setSheetMoving(false)}
          data-moving={sheetMoving ? 'true' : undefined}
          className={`pointer-events-auto h-full w-full rounded-t-3xl liquid-glass-heavy liquid-glass-sheen flex flex-col overflow-hidden ${
            sheetMoving ? 'will-change-transform' : ''
          }`}
        >
          <motion.div
            drag={isHemat ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={0.18}
            onDragEnd={handleSheetDragEnd}
            className="py-2.5 flex flex-col items-center cursor-grab active:cursor-grabbing shrink-0 touch-none"
            onClick={() => {
              playPop();
              setSheetExpanded((v) => !v);
            }}
          >
            <div className="w-12 h-1.5 rounded-full bg-[#111318]/25 dark:bg-white/30" />
            <span className="text-[11px] font-semibold text-[#111318]/60 dark:text-white/60 mt-1">
              {sheetExpanded ? 'Geser turun' : 'Tarik ke atas · Geser turun tutup'}
            </span>
          </motion.div>
          <div
            onScroll={handleSheetScroll}
            className={`flex-1 overflow-y-auto overscroll-contain px-5 ${
              sheetExpanded ? 'pb-8' : 'pb-[calc(32svh+2rem)]'
            }`}
          >
            {InfoPanelContent}
          </div>
        </motion.div>
      </div>

      {/* Zoom Lightbox */}
      <Portal>
        <AnimatePresence>
          {zoomSrc && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[86] bg-black/92 flex items-center justify-center p-4 overscroll-contain"
              onClick={() => setZoomSrc(null)}
            >
              <TactileButton
                onClick={() => setZoomSrc(null)}
                className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                aria-label="Tutup pratinjau"
              >
                <X size={22} />
              </TactileButton>
              <motion.img
                initial={isHemat ? { opacity: 0 } : { scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={isHemat ? { opacity: 0 } : { scale: 0.9, opacity: 0 }}
                transition={getIntensityTransition(intensity, SPRING_BOUNCY)}
                src={zoomSrc}
                alt={character.name}
                className="max-h-[90svh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </Portal>
      </motion.div>
    </Portal>
  );
};
