import { useCallback, useEffect, useRef } from 'react';
import type React from 'react';

interface LongPressOptions {
  delay?: number;
  disabled?: boolean;
}

/**
 * Reusable pointer long-press binder for mapped lists & cards.
 * Cancels automatically if the finger/pointer moves > 8px (prevents scroll collisions)
 * and exposes `consumeTriggered()` so `onClick` skips opening right after a long press.
 */
export function useLongPressBinder<T>(
  onTrigger: (item: T, clientX: number, clientY: number) => void,
  { delay = 420, disabled = false }: LongPressOptions = {}
) {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);
  const onTriggerRef = useRef(onTrigger);
  onTriggerRef.current = onTrigger;

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const consumeTriggered = useCallback(() => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  const bind = useCallback(
    (item: T) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
        triggeredRef.current = false;
        const clientX = e.clientX;
        const clientY = e.clientY;
        startPosRef.current = { x: clientX, y: clientY };
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          startPosRef.current = null;
          triggeredRef.current = true;
          onTriggerRef.current(item, clientX, clientY);
        }, delay);
      },
      onPointerMove: (e: React.PointerEvent) => {
        const start = startPosRef.current;
        if (!start || timerRef.current === null) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (dx * dx + dy * dy > 64) {
          cancel();
        }
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
      onContextMenu: (e: React.MouseEvent) => {
        if (disabled) return;
        e.preventDefault();
        cancel();
        onTriggerRef.current(item, e.clientX, e.clientY);
      },
    }),
    [cancel, delay, disabled]
  );

  return { bind, cancel, consumeTriggered };
}
