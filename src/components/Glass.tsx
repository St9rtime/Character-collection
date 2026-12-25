import React, { useCallback, useRef } from 'react';
import { useApp } from '../context/AppContext';

export type GlassVariant =
  | 'surface'
  | 'bar'
  | 'heavy'
  | 'bubble'
  | 'toast'
  | 'control'
  | 'card-lite';

export interface GlassProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  /** Enables SVG edge refraction ONLY on nav dock / floating bubble when supported */
  refract?: boolean;
  /** Enables touch/pointer-reactive specular glare */
  glare?: boolean;
  /** Adds top 1px bevel highlight + diagonal glass reflection streak */
  sheen?: boolean;
  /** Temporarily disables backdrop-filter while dragging/animating */
  moving?: boolean;
  children: React.ReactNode;
}

const VARIANT_CLASS: Record<GlassVariant, string> = {
  surface: 'kk-glass',
  bar: 'kk-glass-bar',
  heavy: 'kk-glass-heavy',
  bubble: 'kk-glass-bubble',
  toast: 'kk-glass-toast',
  control: 'kk-glass-control',
  'card-lite': 'kk-glass-card-lite',
};

export const Glass = React.forwardRef<HTMLDivElement, GlassProps>(
  (
    {
      variant = 'surface',
      refract = false,
      glare = true,
      sheen = true,
      moving = false,
      className = '',
      onPointerMove,
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      children,
      ...rest
    },
    forwardedRef
  ) => {
    const innerRef = useRef<HTMLDivElement>(null);
    const { settings } = useApp();
    const isHemat =
      !settings.animationsEnabled ||
      settings.motionIntensity === 'hemat' ||
      settings.targetFps === 30;

    const setRefs = useCallback(
      (node: HTMLDivElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const allowGlare =
      glare && !isHemat && variant !== 'card-lite' && variant !== 'control';

    const updateGlare = useCallback(
      (clientX: number, clientY: number) => {
        if (!allowGlare || !innerRef.current) return;
        const rect = innerRef.current.getBoundingClientRect();
        const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 100;
        innerRef.current.style.setProperty('--lg-mx', `${x.toFixed(1)}%`);
        innerRef.current.style.setProperty('--lg-my', `${y.toFixed(1)}%`);
        innerRef.current.style.setProperty('--lg-op', '1');
      },
      [allowGlare]
    );

    const handleFade = useCallback(() => {
      if (innerRef.current) {
        innerRef.current.style.setProperty('--lg-op', '0');
      }
    }, []);

    const handleMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        updateGlare(e.clientX, e.clientY);
        onPointerMove?.(e);
      },
      [updateGlare, onPointerMove]
    );

    const handleDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        updateGlare(e.clientX, e.clientY);
        onPointerDown?.(e);
      },
      [updateGlare, onPointerDown]
    );

    const handleUp = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.pointerType === 'touch') {
          handleFade();
        }
        onPointerUp?.(e);
      },
      [handleFade, onPointerUp]
    );

    const handleLeave = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        handleFade();
        onPointerLeave?.(e);
      },
      [handleFade, onPointerLeave]
    );

    const canRefract =
      refract &&
      !isHemat &&
      !moving &&
      (variant === 'bar' || variant === 'bubble');

    return (
      <div
        ref={setRefs}
        data-moving={moving ? 'true' : undefined}
        onPointerMove={handleMove}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
        onPointerCancel={handleFade}
        onPointerLeave={handleLeave}
        className={`${VARIANT_CLASS[variant]} ${canRefract ? 'kk-glass-refract' : ''} ${
          allowGlare ? 'liquid-glass-glare' : ''
        } ${sheen && variant !== 'card-lite' ? 'liquid-glass-sheen' : ''} ${className}`}
        {...rest}
      >
        {children}
      </div>
    );
  }
);

Glass.displayName = 'Glass';
