import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  GripVertical,
  Layers,
  LayoutTemplate,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Portal, useBodyScrollLock } from '../Portal';
import { CharImage } from '../CharImage';
import type { Character, Fandom, TierList, TierRow } from '../../types';
import {
  TIER_COLOR_PRESETS,
  groupCharactersByFandom,
  makeRowId,
} from './tierTemplates';

export type TierSettingsTab = 'template' | 'baris' | 'karakter';

interface TierSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  initialTab?: TierSettingsTab;
  templates: TierList[];
  activeTier: TierList;
  characters: Character[];
  fandoms: Fandom[];
  onSwitchTemplate: (id: string) => void;
  onSaveAsNewTemplate: (name: string, keepPlacements: boolean) => void;
  onRenameTemplate: (id: string, newName: string) => void;
  onDuplicateTemplate: (id: string) => void;
  onDeleteTemplate: (id: string) => void;
  onUpdateRows: (nextRows: TierRow[], undoSnapshot?: { label: string; rows: TierRow[] }) => void;
  onUpdateHiddenCharacters: (hiddenIds: string[]) => void;
}

export const TierSettingsSheet: React.FC<TierSettingsSheetProps> = ({
  open,
  onClose,
  initialTab = 'template',
  templates,
  activeTier,
  characters,
  fandoms,
  onSwitchTemplate,
  onSaveAsNewTemplate,
  onRenameTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onUpdateRows,
  onUpdateHiddenCharacters,
}) => {
  const [tab, setTab] = useState<TierSettingsTab>(initialTab);
  const [newTplName, setNewTplName] = useState('');
  const [keepPlacementsOnSave, setKeepPlacementsOnSave] = useState(true);
  const [renamingTplId, setRenamingTplId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [colorPickerRowId, setColorPickerRowId] = useState<string | null>(null);

  // Character filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFandoms, setExpandedFandoms] = useState<Set<string>>(() => new Set());

  // Drag-to-reorder rows state
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const rowItemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const rowsRef = useRef(activeTier.rows);
  rowsRef.current = activeTier.rows;
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
      setDraggingIdx(null);
      setDragOverIdx(null);
      setRenamingTplId(null);
      setColorPickerRowId(null);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const hiddenSet = useMemo(
    () => new Set(activeTier.hiddenCharacterIds || []),
    [activeTier.hiddenCharacterIds]
  );

  const fandomGroups = useMemo(
    () => groupCharactersByFandom(characters, fandoms),
    [characters, fandoms]
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return fandomGroups;
    return fandomGroups
      .map((g) => {
        const fandomMatches = g.label.toLowerCase().includes(q);
        const chars = fandomMatches
          ? g.characters
          : g.characters.filter((c) => c.name.toLowerCase().includes(q));
        if (!fandomMatches && chars.length === 0) return null;
        return { ...g, characters: chars };
      })
      .filter(Boolean) as typeof fandomGroups;
  }, [fandomGroups, searchQuery]);

  if (!open) return null;

  const visibleCount = characters.filter((c) => !hiddenSet.has(c.id)).length;
  const allChecked = characters.length > 0 && visibleCount === characters.length;
  const someChecked = visibleCount > 0 && visibleCount < characters.length;

  const toggleAllCharacters = () => {
    if (allChecked) {
      onUpdateHiddenCharacters(characters.map((c) => c.id));
    } else {
      onUpdateHiddenCharacters([]);
    }
  };

  const toggleFandomGroup = (groupCharIds: string[]) => {
    const allGroupVisible = groupCharIds.every((id) => !hiddenSet.has(id));
    const next = new Set(hiddenSet);
    if (allGroupVisible) {
      groupCharIds.forEach((id) => next.add(id));
    } else {
      groupCharIds.forEach((id) => next.delete(id));
    }
    onUpdateHiddenCharacters(Array.from(next));
  };

  const toggleSingleChar = (charId: string) => {
    const next = new Set(hiddenSet);
    if (next.has(charId)) next.delete(charId);
    else next.add(charId);
    onUpdateHiddenCharacters(Array.from(next));
  };

  const toggleExpandFandom = (key: string) => {
    setExpandedFandoms((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Row CRUD & Drag-to-reorder
  const handleAddRow = () => {
    const usedColors = new Set(activeTier.rows.map((r) => r.color.toUpperCase()));
    const nextColor =
      TIER_COLOR_PRESETS.find((c) => !usedColors.has(c.toUpperCase())) ||
      TIER_COLOR_PRESETS[activeTier.rows.length % TIER_COLOR_PRESETS.length];
    const nextRows: TierRow[] = [
      ...activeTier.rows,
      {
        id: makeRowId('row'),
        label: `Tier ${activeTier.rows.length + 1}`,
        color: nextColor,
        characterIds: [],
      },
    ];
    onUpdateRows(nextRows);
  };

  const handleRowLabelChange = (rowId: string, label: string) => {
    const nextRows = activeTier.rows.map((r) => (r.id === rowId ? { ...r, label } : r));
    onUpdateRows(nextRows);
  };

  const handleRowColorChange = (rowId: string, color: string) => {
    const nextRows = activeTier.rows.map((r) => (r.id === rowId ? { ...r, color } : r));
    onUpdateRows(nextRows);
  };

  const handleDeleteRow = (rowId: string) => {
    if (activeTier.rows.length <= 1) return;
    const target = activeTier.rows.find((r) => r.id === rowId);
    if (!target) return;
    const snapshotRows = activeTier.rows.map((r) => ({
      ...r,
      characterIds: [...r.characterIds],
    }));
    const nextRows = activeTier.rows.filter((r) => r.id !== rowId);
    onUpdateRows(nextRows, {
      label: `Baris "${target.label || 'Tanpa nama'}" dihapus.`,
      rows: snapshotRows,
    });
  };

  const moveRowOrder = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= activeTier.rows.length) return;
    const next = [...activeTier.rows];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdateRows(next);
  };

  const handleGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>, startIdx: number) => {
    e.preventDefault();
    e.stopPropagation();
    const targetEl = e.currentTarget;
    try {
      targetEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported pointer capture
    }
    setDraggingIdx(startIdx);
    setDragOverIdx(startIdx);

    const onMove = (ev: PointerEvent) => {
      let bestIdx = startIdx;
      for (let i = 0; i < rowItemRefs.current.length; i++) {
        const el = rowItemRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (ev.clientY >= rect.top - 6 && ev.clientY <= rect.bottom + 6) {
          bestIdx = i;
          break;
        }
        if (ev.clientY < rect.top && i === 0) {
          bestIdx = 0;
          break;
        }
        if (ev.clientY > rect.bottom && i === rowItemRefs.current.length - 1) {
          bestIdx = i;
          break;
        }
      }
      setDragOverIdx(bestIdx);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      dragCleanupRef.current = null;
    };

    const onEnd = () => {
      cleanup();
      setDragOverIdx((over) => {
        if (over !== null && over !== startIdx) {
          const list = [...rowsRef.current];
          const [moved] = list.splice(startIdx, 1);
          list.splice(over, 0, moved);
          onUpdateRows(list);
        }
        return null;
      });
      setDraggingIdx(null);
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  const submitNewTemplate = () => {
    const trimmed = newTplName.trim() || `${activeTier.name} Baru`;
    onSaveAsNewTemplate(trimmed, keepPlacementsOnSave);
    setNewTplName('');
  };

  const stopPortalBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <Portal>
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        onPointerDown={stopPortalBubble}
        onPointerMove={stopPortalBubble}
        onPointerUp={stopPortalBubble}
        onPointerCancel={stopPortalBubble}
        onTouchStart={stopPortalBubble}
        onTouchMove={stopPortalBubble}
        onTouchEnd={stopPortalBubble}
        onTouchCancel={stopPortalBubble}
        className="fixed inset-0 z-[160] bg-black/38 flex items-end sm:items-center justify-center p-0 sm:p-5"
      >
        <div
          onClick={stopPortalBubble}
          role="dialog"
          aria-modal="true"
          aria-label="Atur Tier List"
          className="w-full sm:max-w-[520px] max-h-[88dvh] flex flex-col rounded-t-[30px] sm:rounded-[30px] kk-glass-heavy shadow-2xl overflow-hidden border-t border-white/60 dark:border-white/18"
        >
          {/* Sheet Header */}
          <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-black/8 dark:border-white/10 shrink-0">
            <div>
              <h2 className="font-display font-extrabold text-xl text-[#111318] dark:text-white leading-tight">
                Atur Tier List
              </h2>
              <p className="text-[11px] font-medium text-[#111318]/55 dark:text-white/55 truncate max-w-[260px]">
                Aktif: {activeTier.name}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel pengaturan"
              className="w-9 h-9 rounded-full flex items-center justify-center bg-black/6 dark:bg-white/10 text-[#111318] dark:text-white active:scale-95 transition-transform cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* 3 Minimalist Tabs */}
          <div className="grid grid-cols-3 gap-1.5 px-4 py-2.5 border-b border-black/6 dark:border-white/10 shrink-0">
            {(
              [
                { id: 'template', label: 'Template', Icon: LayoutTemplate },
                { id: 'baris', label: 'Baris', Icon: Layers },
                { id: 'karakter', label: 'Karakter', Icon: Users },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0047FF] text-white shadow-md shadow-[#0047FF]/25'
                      : 'text-[#111318]/70 dark:text-white/70 hover:bg-black/5 dark:hover:bg-white/8'
                  }`}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 overscroll-contain">
            {/* TAB 1: TEMPLATE */}
            {tab === 'template' && (
              <>
                <div className="space-y-2">
                  {templates.map((tpl) => {
                    const isActive = tpl.id === activeTier.id;
                    const placedCount = tpl.rows.reduce((sum, r) => sum + r.characterIds.length, 0);
                    const isRenaming = renamingTplId === tpl.id;

                    return (
                      <div
                        key={tpl.id}
                        className={`rounded-2xl p-3 border transition-colors ${
                          isActive
                            ? 'bg-sky-500/12 dark:bg-sky-400/15 border-[#0047FF]/55 dark:border-sky-300/50'
                            : 'bg-white/55 dark:bg-white/5 border-black/8 dark:border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          {isRenaming ? (
                            <div className="flex-1 flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && renameDraft.trim()) {
                                    onRenameTemplate(tpl.id, renameDraft.trim());
                                    setRenamingTplId(null);
                                  }
                                }}
                                autoFocus
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl text-sm bg-white/85 dark:bg-[#101420] border border-black/15 dark:border-white/20 text-[#111318] dark:text-white outline-none focus:border-[#0047FF]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renameDraft.trim()) {
                                    onRenameTemplate(tpl.id, renameDraft.trim());
                                  }
                                  setRenamingTplId(null);
                                }}
                                aria-label="Simpan nama template"
                                className="w-8 h-8 rounded-xl bg-[#0047FF] text-white flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <Check size={15} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!isActive) onSwitchTemplate(tpl.id);
                                onClose();
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-[#111318] dark:text-white truncate">
                                  {tpl.name}
                                </span>
                                {tpl.isBuiltin && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-black/8 dark:bg-white/12 text-[#111318]/65 dark:text-white/70 shrink-0">
                                    Bawaan
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                <span className="text-[11px] text-[#111318]/55 dark:text-white/55 tabular-nums">
                                  {tpl.rows.length} baris · {placedCount} karakter
                                </span>
                                <span className="flex items-center gap-0.5">
                                  {tpl.rows.slice(0, 8).map((r) => (
                                    <span
                                      key={r.id}
                                      className="w-2.5 h-2.5 rounded-full border border-white/60"
                                      style={{ backgroundColor: r.color }}
                                    />
                                  ))}
                                </span>
                              </div>
                            </button>
                          )}

                          {!isRenaming && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => onDuplicateTemplate(tpl.id)}
                                title="Duplikat template"
                                aria-label={`Duplikat ${tpl.name}`}
                                className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-black/8 dark:hover:bg-white/12 text-[#111318]/70 dark:text-white/75 cursor-pointer"
                              >
                                <Copy size={14} />
                              </button>
                              {!tpl.isBuiltin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingTplId(tpl.id);
                                      setRenameDraft(tpl.name);
                                    }}
                                    title="Ganti nama template"
                                    aria-label={`Ganti nama ${tpl.name}`}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-black/8 dark:hover:bg-white/12 text-[#111318]/70 dark:text-white/75 cursor-pointer"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteTemplate(tpl.id)}
                                    title="Hapus template"
                                    aria-label={`Hapus ${tpl.name}`}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Save current layout as new template */}
                <div className="rounded-2xl p-3.5 bg-white/55 dark:bg-white/5 border border-black/8 dark:border-white/10 space-y-2.5">
                  <div className="text-xs font-bold text-[#111318] dark:text-white">
                    Simpan sebagai template baru
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTplName}
                      onChange={(e) => setNewTplName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && submitNewTemplate()}
                      placeholder="Nama template, mis. Tier Anime"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl text-sm bg-white/85 dark:bg-[#101420] border border-black/12 dark:border-white/15 text-[#111318] dark:text-white placeholder:text-[#111318]/40 dark:placeholder:text-white/40 outline-none focus:border-[#0047FF]"
                    />
                    <button
                      type="button"
                      onClick={submitNewTemplate}
                      className="px-3.5 py-2 rounded-xl bg-[#0047FF] text-white text-xs font-bold active:scale-95 transition-transform cursor-pointer shrink-0"
                    >
                      Simpan
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#111318]/72 dark:text-white/72 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepPlacementsOnSave}
                      onChange={(e) => setKeepPlacementsOnSave(e.target.checked)}
                      className="accent-[#0047FF] w-3.5 h-3.5"
                    />
                    Ikut salin posisi karakter saat ini
                  </label>
                </div>
              </>
            )}

            {/* TAB 2: BARIS (CUSTOM ROWS) */}
            {tab === 'baris' && (
              <>
                <div className="space-y-2.5">
                  {activeTier.rows.map((row, idx) => {
                    const isDragged = draggingIdx === idx;
                    const isOver = dragOverIdx === idx && draggingIdx !== null && draggingIdx !== idx;
                    const showPalette = colorPickerRowId === row.id;

                    return (
                      <div
                        key={row.id}
                        ref={(el) => {
                          rowItemRefs.current[idx] = el;
                        }}
                        className={`rounded-2xl p-2.5 border transition-transform ${
                          isDragged
                            ? 'scale-[1.02] bg-sky-500/15 border-[#0047FF]/60 shadow-lg'
                            : isOver
                            ? 'border-sky-400 bg-sky-500/10'
                            : 'bg-white/60 dark:bg-white/5 border-black/8 dark:border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {/* Drag handle (touch-none so row drag never fights scroll) */}
                          <button
                            type="button"
                            onPointerDown={(e) => handleGripPointerDown(e, idx)}
                            aria-label={`Seret urutan baris ${row.label}`}
                            title="Seret untuk urutkan"
                            className="touch-none p-1.5 rounded-xl text-[#111318]/45 dark:text-white/45 hover:bg-black/6 dark:hover:bg-white/10 cursor-grab active:cursor-grabbing shrink-0"
                          >
                            <GripVertical size={16} />
                          </button>

                          {/* Color swatch trigger */}
                          <button
                            type="button"
                            onClick={() =>
                              setColorPickerRowId((cur) => (cur === row.id ? null : row.id))
                            }
                            aria-label={`Ubah warna baris ${row.label}`}
                            className="w-8 h-8 rounded-xl border border-white/80 shadow-inner shrink-0 cursor-pointer active:scale-95 transition-transform"
                            style={{ backgroundColor: row.color }}
                          />

                          {/* Free-text label input */}
                          <input
                            type="text"
                            value={row.label}
                            onChange={(e) => handleRowLabelChange(row.id, e.target.value)}
                            placeholder="Nama baris"
                            aria-label={`Nama baris ke-${idx + 1}`}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl text-sm font-semibold bg-white/80 dark:bg-[#101420] border border-black/10 dark:border-white/14 text-[#111318] dark:text-white outline-none focus:border-[#0047FF]"
                          />

                          {/* Quick up/down accessibility buttons */}
                          <div className="hidden sm:flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveRowOrder(idx, idx - 1)}
                              aria-label="Naikkan baris"
                              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-25 text-[#111318]/70 dark:text-white/70 cursor-pointer disabled:cursor-default"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeTier.rows.length - 1}
                              onClick={() => moveRowOrder(idx, idx + 1)}
                              aria-label="Turunkan baris"
                              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/6 dark:hover:bg-white/10 disabled:opacity-25 text-[#111318]/70 dark:text-white/70 cursor-pointer disabled:cursor-default"
                            >
                              <ArrowDown size={13} />
                            </button>
                          </div>

                          {/* Delete row */}
                          <button
                            type="button"
                            disabled={activeTier.rows.length <= 1}
                            onClick={() => handleDeleteRow(row.id)}
                            title={
                              activeTier.rows.length <= 1
                                ? 'Minimal harus ada 1 baris'
                                : 'Hapus baris (karakter kembali ke Belum masuk tier)'
                            }
                            aria-label={`Hapus baris ${row.label}`}
                            className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-rose-500/15 disabled:opacity-25 text-rose-500 cursor-pointer disabled:cursor-default shrink-0"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {/* Expandable color presets + custom color picker */}
                        {showPalette && (
                          <div className="mt-2.5 pt-2.5 border-t border-black/6 dark:border-white/10 flex flex-wrap items-center gap-1.5 px-1">
                            {TIER_COLOR_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => handleRowColorChange(row.id, preset)}
                                aria-label={`Pilih warna ${preset}`}
                                className={`w-6 h-6 rounded-full cursor-pointer transition-transform active:scale-90 ${
                                  row.color.toUpperCase() === preset.toUpperCase()
                                    ? 'ring-2 ring-offset-1 ring-[#0047FF] scale-110'
                                    : 'border border-white/60'
                                }`}
                                style={{ backgroundColor: preset }}
                              />
                            ))}
                            <label
                              className="ml-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#111318]/70 dark:text-white/75 cursor-pointer"
                              title="Warna bebas"
                            >
                              <input
                                type="color"
                                value={/^#[0-9a-f]{6}$/i.test(row.color) ? row.color : '#38BDF8'}
                                onChange={(e) => handleRowColorChange(row.id, e.target.value)}
                                className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                              />
                              <span>Kustom</span>
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleAddRow}
                  className="w-full py-2.5 rounded-2xl border border-dashed border-[#0047FF]/45 dark:border-sky-300/40 bg-sky-500/8 dark:bg-sky-400/10 text-[#0047FF] dark:text-sky-200 text-sm font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Tambah Baris</span>
                </button>
              </>
            )}

            {/* TAB 3: PILIH KARAKTER & FANDOM */}
            {tab === 'karakter' && (
              <>
                {/* Search */}
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#111318]/45 dark:text-white/45 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari fandom atau karakter…"
                    className="w-full pl-9 pr-8 py-2 rounded-2xl text-sm bg-white/75 dark:bg-[#101420] border border-black/10 dark:border-white/14 text-[#111318] dark:text-white placeholder:text-[#111318]/42 dark:placeholder:text-white/42 outline-none focus:border-[#0047FF]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#111318]/50 dark:text-white/50 cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Master "Semua" checkbox */}
                <label className="flex items-center justify-between px-3 py-2.5 rounded-2xl bg-white/60 dark:bg-white/5 border border-black/8 dark:border-white/10 cursor-pointer select-none">
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      ref={(el) => {
                        if (el) el.indeterminate = someChecked;
                      }}
                      onChange={toggleAllCharacters}
                      className="w-4 h-4 accent-[#0047FF]"
                    />
                    <span className="text-sm font-bold text-[#111318] dark:text-white">
                      Semua
                    </span>
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-[#111318]/58 dark:text-white/58">
                    {visibleCount}/{characters.length} tampil
                  </span>
                </label>

                {/* Fandom checklist groups */}
                <div className="space-y-2">
                  {filteredGroups.map((group) => {
                    const groupIds = group.characters.map((c) => c.id);
                    const visInGroup = groupIds.filter((id) => !hiddenSet.has(id)).length;
                    const groupAll = groupIds.length > 0 && visInGroup === groupIds.length;
                    const groupSome = visInGroup > 0 && visInGroup < groupIds.length;
                    const isOpen =
                      expandedFandoms.has(group.key) || searchQuery.trim().length > 0;

                    return (
                      <div
                        key={group.key}
                        className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/8 dark:border-white/10 overflow-hidden"
                      >
                        <div className="flex items-center gap-2 px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={groupAll}
                            ref={(el) => {
                              if (el) el.indeterminate = groupSome;
                            }}
                            onChange={() => toggleFandomGroup(groupIds)}
                            aria-label={`Tampilkan fandom ${group.label}`}
                            className="w-4 h-4 accent-[#0047FF] shrink-0 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => toggleExpandFandom(group.key)}
                            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: group.color }}
                            />
                            <span className="text-sm font-bold text-[#111318] dark:text-white truncate">
                              {group.label}
                            </span>
                            <span className="text-[11px] font-semibold tabular-nums text-[#111318]/50 dark:text-white/50 ml-auto shrink-0">
                              {visInGroup}/{group.characters.length}
                            </span>
                            {isOpen ? (
                              <ChevronDown size={15} className="text-[#111318]/50 dark:text-white/50 shrink-0" />
                            ) : (
                              <ChevronRight size={15} className="text-[#111318]/50 dark:text-white/50 shrink-0" />
                            )}
                          </button>
                        </div>

                        {isOpen && (
                          <div className="px-3 pb-2.5 pt-1 border-t border-black/6 dark:border-white/8 space-y-1">
                            {group.characters.map((ch) => {
                              const checked = !hiddenSet.has(ch.id);
                              return (
                                <label
                                  key={ch.id}
                                  className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-black/4 dark:hover:bg-white/6 cursor-pointer select-none"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleSingleChar(ch.id)}
                                    className="w-4 h-4 accent-[#0047FF] shrink-0"
                                  />
                                  <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 border border-white/50">
                                    <CharImage
                                      src={ch.avatarUrl || ch.fullBodyUrl}
                                      alt={ch.name}
                                      accent={ch.themeColor}
                                      className="w-full h-full"
                                    />
                                  </div>
                                  <span
                                    className={`text-xs font-semibold truncate ${
                                      checked
                                        ? 'text-[#111318] dark:text-white'
                                        : 'text-[#111318]/45 dark:text-white/45'
                                    }`}
                                  >
                                    {ch.name}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredGroups.length === 0 && (
                    <p className="text-center text-xs text-[#111318]/50 dark:text-white/50 py-6">
                      Tidak ada fandom atau karakter yang cocok.
                    </p>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed text-[#111318]/55 dark:text-white/55 px-1">
                  Karakter yang tidak dicentang hanya disembunyikan. Posisinya di dalam baris tetap tersimpan.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
};
