import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  LiquidBubbleContextMenu,
  type BubbleContextMenuPayload,
} from '../components/LiquidEffects';
import { emitWaterSplash, emitWaterTrail } from '../components/LiquidWaterCanvas';
import { getScrollContainer } from '../lib/scrollContainer';
import { playPop, playSheetOpen, playTick } from '../lib/sound';
import type { MenuId } from '../types';

export type LiquidDragKind = 'menu' | 'shortcut' | 'char' | 'fandom' | 'folder' | 'favorite';

export interface LiquidDragItem {
  kind: LiquidDragKind;
  id: string;
  label: string;
  accent?: string;
  menuId?: MenuId;
  imageUrl?: string;
}

export interface LiquidDragDropResult {
  item: LiquidDragItem;
  clientX: number;
  clientY: number;
  targetSlotMenuIdx: number | null;
  targetReorderId: string | null;
  targetMergeCharId: string | null;
}

interface LiquidOSContextValue {
  jiggleMode: boolean;
  setJiggleMode: (v: boolean) => void;
  draggingItem: LiquidDragItem | null;
  hoveredDockSlot: number | null;
  hoveredMergeId: string | null;
  openContextMenu: (payload: BubbleContextMenuPayload) => void;
  closeContextMenu: () => void;
  bindLiquidItem: (opts: {
    item: LiquidDragItem;
    contextMenu?: Omit<BubbleContextMenuPayload, 'anchorX' | 'anchorY'>;
    onReorder?: (dragId: string, overId: string) => void;
    onDropToDock?: (slotIdx: number, menuId: MenuId) => void;
    onMergeIntoFolder?: (sourceId: string, targetId: string) => void;
    disabled?: boolean;
  }) => {
    onPointerDown: (e: React.PointerEvent) => void;
    onPointerMove: (e: React.PointerEvent) => void;
    onPointerUp: (e: React.PointerEvent) => void;
    onPointerCancel: (e: React.PointerEvent) => void;
    onContextMenu: (e: React.MouseEvent) => void;
    consumeLiquidAction: () => boolean;
  };
}

const LiquidOSContext = createContext<LiquidOSContextValue | null>(null);

function vibrate(ms: number) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore
    }
  }
}

export const LiquidOSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [jiggleMode, setJiggleMode] = useState(false);
  const [draggingItem, setDraggingItem] = useState<LiquidDragItem | null>(null);
  const [hoveredDockSlot, setHoveredDockSlot] = useState<number | null>(null);
  const [hoveredMergeId, setHoveredMergeId] = useState<string | null>(null);
  const [contextPayload, setContextPayload] = useState<BubbleContextMenuPayload | null>(null);

  const ghostRef = useRef<HTMLDivElement>(null);
  const dragActiveRef = useRef<{
    pointerId: number;
    item: LiquidDragItem;
    contextMenu?: Omit<BubbleContextMenuPayload, 'anchorX' | 'anchorY'>;
    onReorder?: (dragId: string, overId: string) => void;
    onDropToDock?: (slotIdx: number, menuId: MenuId) => void;
    onMergeIntoFolder?: (sourceId: string, targetId: string) => void;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    lifted: boolean;
    movedAfterLift: boolean;
    holdTimer: number | null;
    rafId: number | null;
    lastReorderId: string | null;
    lastDockSlot: number | null;
    lastMergeId: string | null;
  } | null>(null);
  const consumedFlagRef = useRef(false);

  const openContextMenu = useCallback((payload: BubbleContextMenuPayload) => {
    setContextPayload(payload);
    playSheetOpen();
  }, []);

  const closeContextMenu = useCallback(() => {
    setContextPayload(null);
  }, []);

  const clearDragTimers = useCallback(() => {
    const d = dragActiveRef.current;
    if (!d) return;
    if (d.holdTimer !== null) {
      window.clearTimeout(d.holdTimer);
      d.holdTimer = null;
    }
    if (d.rafId !== null) {
      cancelAnimationFrame(d.rafId);
      d.rafId = null;
    }
    document.documentElement.classList.remove('kk-nav-scrubbing');
    const scroller = getScrollContainer();
    if (scroller) scroller.style.overflowY = '';
  }, []);

  const updateGhostAndTargets = useCallback(() => {
    const d = dragActiveRef.current;
    if (!d || !d.lifted) return;

    const ghost = ghostRef.current;
    if (ghost) {
      ghost.style.transform = `translate3d(${(d.curX - 74).toFixed(1)}px, ${(d.curY - 30).toFixed(1)}px, 0) scale(1.06)`;
    }

    if (d.movedAfterLift) {
      emitWaterTrail(d.curX, d.curY, d.item.accent || '#38BDF8');

      // Smooth edge auto-scroll inside <main>
      const scroller = getScrollContainer();
      if (scroller) {
        const sr = scroller.getBoundingClientRect();
        const edge = 76;
        if (d.curY < sr.top + edge) {
          scroller.scrollTop -= Math.max(2, ((sr.top + edge - d.curY) / edge) * 14);
        } else if (d.curY > sr.bottom - edge) {
          scroller.scrollTop += Math.max(2, ((d.curY - (sr.bottom - edge)) / edge) * 14);
        }
      }

      // Hit-test elements under finger (ghost has pointer-events-none)
      const hitEl = document.elementFromPoint(d.curX, d.curY) as HTMLElement | null;

      // 1) Bottom dock drop slot (only for menu items & shortcuts)
      let dockSlot: number | null = null;
      if (d.item.menuId && d.onDropToDock) {
        const dockEl = hitEl?.closest('[data-dock-drop-slot]') as HTMLElement | null;
        if (dockEl) {
          const parsed = Number(dockEl.dataset.dockDropSlot);
          if (!Number.isNaN(parsed) && parsed >= 0 && parsed < 4) {
            dockSlot = parsed;
          }
        }
      }
      if (dockSlot !== d.lastDockSlot) {
        d.lastDockSlot = dockSlot;
        setHoveredDockSlot(dockSlot);
        if (dockSlot !== null) {
          playTick();
          vibrate(6);
        }
      }

      // 2) Merge character + character -> folder (when dropping directly onto center)
      let mergeId: string | null = null;
      let reorderId: string | null = null;
      const targetEl = hitEl?.closest(`[data-liquid-kind="${d.item.kind}"]`) as HTMLElement | null;
      const targetId = targetEl?.dataset.liquidId || null;

      if (targetEl && targetId && targetId !== d.item.id) {
        const tr = targetEl.getBoundingClientRect();
        const cx = tr.left + tr.width / 2;
        const cy = tr.top + tr.height / 2;
        const nearCenter =
          Math.abs(d.curX - cx) < tr.width * 0.28 &&
          Math.abs(d.curY - cy) < tr.height * 0.28;

        if (d.item.kind === 'char' && d.onMergeIntoFolder && nearCenter) {
          mergeId = targetId;
        } else if (d.onReorder) {
          reorderId = targetId;
        }
      }

      if (mergeId !== d.lastMergeId) {
        d.lastMergeId = mergeId;
        setHoveredMergeId(mergeId);
        if (mergeId !== null) {
          playTick();
          vibrate(8);
        }
      }

      if (reorderId && reorderId !== d.lastReorderId && !mergeId) {
        d.lastReorderId = reorderId;
        playTick();
        vibrate(5);
        d.onReorder?.(d.item.id, reorderId);
      }
    }

    d.rafId = requestAnimationFrame(updateGhostAndTargets);
  }, []);

  useEffect(() => {
    return () => {
      clearDragTimers();
    };
  }, [clearDragTimers]);

  const bindLiquidItem = useCallback(
    ({
      item,
      contextMenu,
      onReorder,
      onDropToDock,
      onMergeIntoFolder,
      disabled = false,
    }: Parameters<LiquidOSContextValue['bindLiquidItem']>[0]) => {
      const startDrag = (e: React.PointerEvent) => {
        if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const d = {
          pointerId: e.pointerId,
          item,
          contextMenu,
          onReorder,
          onDropToDock,
          onMergeIntoFolder,
          startX: e.clientX,
          startY: e.clientY,
          curX: e.clientX,
          curY: e.clientY,
          lifted: false,
          movedAfterLift: false,
          holdTimer: null as number | null,
          rafId: null as number | null,
          lastReorderId: null as string | null,
          lastDockSlot: null as number | null,
          lastMergeId: null as string | null,
        };
        clearDragTimers();
        dragActiveRef.current = d;

        const holdDelay = jiggleMode ? 120 : 350;
        d.holdTimer = window.setTimeout(() => {
          const cur = dragActiveRef.current;
          if (!cur || cur.pointerId !== e.pointerId || cur.lifted) return;
          cur.lifted = true;
          consumedFlagRef.current = true;
          vibrate(10);
          playPop();
          emitWaterSplash(cur.curX, cur.curY, cur.item.accent || '#38BDF8', 7);
          document.documentElement.classList.add('kk-nav-scrubbing');
          setJiggleMode(true);
          setDraggingItem(cur.item);
          const scroller = getScrollContainer();
          if (scroller) scroller.style.overflowY = 'hidden';
          cur.rafId = requestAnimationFrame(updateGhostAndTargets);
        }, holdDelay);
      };

      const moveDrag = (e: React.PointerEvent) => {
        const d = dragActiveRef.current;
        if (!d || d.pointerId !== e.pointerId) return;
        d.curX = e.clientX;
        d.curY = e.clientY;
        const dist = Math.hypot(d.curX - d.startX, d.curY - d.startY);
        if (!d.lifted) {
          // Moving >8px before 350ms MUST remain normal scroll!
          if (dist > 8) {
            clearDragTimers();
            dragActiveRef.current = null;
          }
        } else if (dist > 10) {
          d.movedAfterLift = true;
        }
      };

      const endDrag = (e: React.PointerEvent, cancelled = false) => {
        const d = dragActiveRef.current;
        if (!d || d.pointerId !== e.pointerId) return;

        const wasLifted = d.lifted;
        const wasMoved = d.movedAfterLift;
        const dockSlot = d.lastDockSlot;
        const mergeId = d.lastMergeId;
        const ctxPayload = d.contextMenu;
        const curItem = d.item;
        const dropX = d.curX;
        const dropY = d.curY;
        const dropToDockFn = d.onDropToDock;
        const mergeFn = d.onMergeIntoFolder;

        clearDragTimers();
        dragActiveRef.current = null;
        setDraggingItem(null);
        setHoveredDockSlot(null);
        setHoveredMergeId(null);

        if (!cancelled && wasLifted) {
          if (dockSlot !== null && curItem.menuId && dropToDockFn) {
            emitWaterSplash(dropX, dropY, curItem.accent || '#0047FF', 14);
            playPop();
            dropToDockFn(dockSlot, curItem.menuId);
          } else if (mergeId && mergeFn) {
            emitWaterSplash(dropX, dropY, curItem.accent || '#0047FF', 16);
            playPop();
            mergeFn(curItem.id, mergeId);
          } else if (wasMoved) {
            emitWaterSplash(dropX, dropY, curItem.accent || '#38BDF8', 10);
          } else if (ctxPayload) {
            // Held ±350ms without dragging -> open Liquid Glass bubble context menu!
            openContextMenu({
              ...ctxPayload,
              anchorX: dropX,
              anchorY: dropY,
            });
          }
        }
      };

      return {
        onPointerDown: startDrag,
        onPointerMove: moveDrag,
        onPointerUp: (e: React.PointerEvent) => endDrag(e, false),
        onPointerCancel: (e: React.PointerEvent) => endDrag(e, true),
        onContextMenu: (e: React.MouseEvent) => {
          if (disabled || !contextMenu) return;
          e.preventDefault();
          consumedFlagRef.current = true;
          openContextMenu({
            ...contextMenu,
            anchorX: e.clientX,
            anchorY: e.clientY,
          });
        },
        consumeLiquidAction: () => {
          if (consumedFlagRef.current) {
            consumedFlagRef.current = false;
            return true;
          }
          return false;
        },
      };
    },
    [jiggleMode, clearDragTimers, updateGhostAndTargets, openContextMenu]
  );

  return (
    <LiquidOSContext.Provider
      value={{
        jiggleMode,
        setJiggleMode,
        draggingItem,
        hoveredDockSlot,
        hoveredMergeId,
        openContextMenu,
        closeContextMenu,
        bindLiquidItem,
      }}
    >
      {children}

      {/* Floating Liquid Glass droplet clone while dragging (GPU translate3d only, zero React per-frame rerenders) */}
      {draggingItem && (
        <div
          ref={ghostRef}
          aria-hidden="true"
          style={{ transform: 'translate3d(-999px, -999px, 0)' }}
          className="fixed top-0 left-0 z-[95] pointer-events-none flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl kk-glass-heavy shadow-2xl max-w-[200px]"
        >
          {draggingItem.imageUrl ? (
            <img
              src={draggingItem.imageUrl}
              alt=""
              className="w-8 h-8 rounded-lg object-cover object-top shrink-0"
            />
          ) : (
            <span
              className="w-4 h-4 rounded-full shrink-0 shadow-inner"
              style={{ backgroundColor: draggingItem.accent || '#0047FF' }}
            />
          )}
          <span className="font-display font-extrabold text-xs text-[#111318] dark:text-white truncate">
            {draggingItem.label}
          </span>
        </div>
      )}

      <LiquidBubbleContextMenu payload={contextPayload} onClose={closeContextMenu} />
    </LiquidOSContext.Provider>
  );
};

export function useLiquidOS() {
  const ctx = useContext(LiquidOSContext);
  if (!ctx) throw new Error('useLiquidOS harus dipakai di dalam LiquidOSProvider');
  return ctx;
}
