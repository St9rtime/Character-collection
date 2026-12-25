import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Download, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { downloadBlob } from '../lib/imageUtils';
import type { TierList } from '../types';
import { CharImage } from '../components/CharImage';
import { AnimatedTitle, useMotionPrefs } from '../components/TactileUI';
import { SPRING_LIQUID } from '../lib/motionPresets';
import { playPop } from '../lib/sound';

export const TierListView: React.FC = () => {
  const { tierLists, characters, saveTierList, openCharacter, pushToast } = useApp();
  const { isHemat } = useMotionPrefs();
  const activeTier: TierList = tierLists[0] || {
    id: 'tier_main',
    name: 'Tier Kesayangan',
    rows: [
      { id: 't_s', label: 'S', color: '#E11D48', characterIds: [] },
      { id: 't_a', label: 'A', color: '#F97316', characterIds: [] },
      { id: 't_b', label: 'B', color: '#EAB308', characterIds: [] },
      { id: 't_c', label: 'C', color: '#10B981', characterIds: [] },
      { id: 't_d', label: 'D', color: '#64748B', characterIds: [] },
    ],
    updatedAt: new Date().toISOString(),
  };

  const [dragCharId, setDragCharId] = useState<string | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<string | null>(null);

  const placedSet = useMemo(() => {
    const s = new Set<string>();
    activeTier.rows.forEach((r) => r.characterIds.forEach((id) => s.add(id)));
    return s;
  }, [activeTier]);

  const unplaced = characters.filter((c) => !placedSet.has(c.id));

  const moveToRow = async (charId: string, targetRowId: string | 'pool') => {
    playPop();
    const nextRows = activeTier.rows.map((r) => ({
      ...r,
      characterIds: r.characterIds.filter((id) => id !== charId),
    }));
    if (targetRowId !== 'pool') {
      const target = nextRows.find((r) => r.id === targetRowId);
      if (target) target.characterIds.push(charId);
    }
    await saveTierList({
      ...activeTier,
      rows: nextRows,
      updatedAt: new Date().toISOString(),
    });
    setSelectedCharId(null);
  };

  const handleExportPng = () => {
    const W = 900;
    const rowH = 110;
    const H = 80 + activeTier.rows.length * rowH;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(activeTier.name, 28, 48);

    activeTier.rows.forEach((row, idx) => {
      const y = 72 + idx * rowH;
      ctx.fillStyle = row.color;
      ctx.fillRect(16, y, 90, rowH - 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(row.label, 61, y + 60);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#1E293B';
      ctx.fillRect(110, y, W - 126, rowH - 8);

      row.characterIds.forEach((cid, ci) => {
        const ch = characters.find((c) => c.id === cid);
        if (!ch) return;
        const x = 122 + ci * 130;
        ctx.fillStyle = ch.themeColor;
        ctx.fillRect(x, y + 10, 118, rowH - 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 14px "DM Sans", sans-serif';
        ctx.fillText(ch.name.split(' ')[0], x + 10, y + 54);
      });
    });

    canvas.toBlob((blob) => {
      if (blob) {
        downloadBlob(blob, 'tier-list-koleksi.png');
        pushToast({ text: 'Tier list diunduh sebagai PNG!', kind: 'success' });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <AnimatedTitle text="Tier list" accentColor="#0047FF" />
          <p className="text-sm text-[#111318]/60 dark:text-white/60">
            Seret karakter ke baris S–D, atau ketuk karakter lalu ketuk baris tujuan.
          </p>
        </div>
        <div className="flex gap-2">
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={async () => {
              playPop();
              await saveTierList({
                ...activeTier,
                rows: activeTier.rows.map((r) => ({ ...r, characterIds: [] })),
                updatedAt: new Date().toISOString(),
              });
              pushToast({ text: 'Semua karakter dikembalikan ke daftar bawah.', kind: 'info' });
            }}
            className="min-h-[42px] px-3.5 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw size={14} /> Reset
          </motion.button>
          <motion.button
            whileTap={isHemat ? undefined : { scale: 0.96 }}
            onClick={handleExportPng}
            className="min-h-[42px] px-4 rounded-md bg-[#0047FF] hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Download size={14} /> Unduh PNG
          </motion.button>
        </div>
      </div>

      {/* Tier Rows */}
      <div className="space-y-2 rounded-lg overflow-hidden bg-[#EEF1F5] dark:bg-[#1E2129] p-2">
        {activeTier.rows.map((row) => (
          <div
            key={row.id}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async () => {
              if (dragCharId) {
                await moveToRow(dragCharId, row.id);
                setDragCharId(null);
              }
            }}
            onClick={() => {
              if (selectedCharId) moveToRow(selectedCharId, row.id);
            }}
            className={`flex min-h-[92px] rounded-md overflow-hidden bg-white dark:bg-[#14161B] border transition-colors ${
              selectedCharId
                ? 'border-dashed border-[#0047FF] cursor-pointer hover:bg-[#0047FF]/5'
                : 'border-transparent'
            }`}
          >
            <div
              className="w-16 sm:w-20 shrink-0 flex items-center justify-center font-display font-extrabold text-2xl sm:text-3xl text-white select-none"
              style={{ backgroundColor: row.color }}
            >
              {row.label}
            </div>
            <div className="flex-1 flex flex-wrap gap-2 p-2.5 items-center">
              {row.characterIds.map((cid) => {
                const c = characters.find((x) => x.id === cid);
                if (!c) return null;
                const isSel = selectedCharId === c.id;
                return (
                  <motion.button
                    key={c.id}
                    layout={!isHemat}
                    layoutId={isHemat ? undefined : `tier-char-${c.id}`}
                    transition={SPRING_LIQUID}
                    whileTap={isHemat ? undefined : { scale: 0.94 }}
                    draggable
                    onDragStart={() => setDragCharId(c.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCharId(isSel ? null : c.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      openCharacter(c.id);
                    }}
                    className={`w-20 h-24 sm:w-22 sm:h-26 rounded-lg overflow-hidden relative hover:scale-105 shadow-sm ${
                      isSel ? 'ring-2 ring-[#0047FF]' : ''
                    }`}
                    title={`${c.name} — klik untuk pindah, klik ganda untuk buka profil`}
                  >
                    <CharImage
                      src={c.avatarUrl || c.fullBodyUrl}
                      alt={c.name}
                      accent={c.themeColor}
                      className="w-full h-full"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-[#111318]/90 text-white text-xs font-bold leading-tight px-1 py-1 truncate">
                      {c.name.split(' ')[0]}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Unplaced Pool */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={async () => {
          if (dragCharId) {
            await moveToRow(dragCharId, 'pool');
            setDragCharId(null);
          }
        }}
        onClick={() => {
          if (selectedCharId) moveToRow(selectedCharId, 'pool');
        }}
        className="p-4 rounded-lg bg-[#EEF1F5] dark:bg-[#1E2129] space-y-3"
      >
        <div className="text-xs font-bold text-[#111318]/60 dark:text-white/60">
          Belum masuk tier ({unplaced.length})
          {selectedCharId && (
            <span className="ml-2 text-[#0047FF] dark:text-[#5B8CFF]">
              — Ketuk baris S–D di atas untuk memindahkan karakter terpilih
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5 min-h-[76px]">
          {unplaced.map((c) => {
            const isSel = selectedCharId === c.id;
            return (
              <motion.button
                key={c.id}
                layout={!isHemat}
                layoutId={isHemat ? undefined : `tier-char-${c.id}`}
                transition={SPRING_LIQUID}
                whileTap={isHemat ? undefined : { scale: 0.94 }}
                draggable
                onDragStart={() => setDragCharId(c.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedCharId(isSel ? null : c.id);
                }}
                className={`w-20 h-24 sm:w-22 sm:h-26 rounded-lg overflow-hidden relative hover:scale-105 shadow-sm ${
                  isSel ? 'ring-2 ring-[#0047FF]' : ''
                }`}
              >
                <CharImage
                  src={c.avatarUrl || c.fullBodyUrl}
                  alt={c.name}
                  accent={c.themeColor}
                  className="w-full h-full"
                />
                <span className="absolute inset-x-0 bottom-0 bg-[#111318]/90 text-white text-xs font-bold leading-tight px-1 py-1 truncate">
                  {c.name.split(' ')[0]}
                </span>
              </motion.button>
            );
          })}
          {unplaced.length === 0 && (
            <p className="text-xs text-[#111318]/45 dark:text-white/45 self-center">
              Semua karakter sudah masuk peringkat.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
