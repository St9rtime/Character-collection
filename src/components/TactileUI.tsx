import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useAnimation, useInView } from 'motion/react';
import { Check, RefreshCw, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  SPRING_BOUNCY,
  SPRING_GLASS,
  SPRING_SNAP,
  getIntensityTransition,
  getSpeedMultiplier,
} from '../lib/motionPresets';
import { subscribeFrame, useVisibleAnimation } from '../lib/frameLoop';
import { playClick, playRefresh, playToggle } from '../lib/sound';
import { getScrollMetrics, scrollContainerRef } from '../lib/scrollContainer';

export function useMotionPrefs() {
  const { settings } = useApp();
  const [sysReduced, setSysReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setSysReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const disabled = !settings.animationsEnabled || sysReduced;
  const intensity = disabled ? 'hemat' : settings.motionIntensity;
  const speed = settings.motionSpeed || 'normal';
  const speedFactor = disabled ? 1 : getSpeedMultiplier(speed);
  const isRamai = intensity === 'ramai';
  const isNormal = intensity === 'normal';
  const isHemat = intensity === 'hemat';

  return { intensity, disabled, isRamai, isNormal, isHemat, speed, speedFactor };
}

/**
 * Press state hook that cancels immediately when finger moves > 8px
 * so vertical scrolling never triggers unintended card/button shrink.
 */
export function useSafePress(disabled = false) {
  const [pressed, setPressed] = useState(false);
  const startRef = useRef<{ x: number; y: number; id: number } | null>(null);

  const cancel = useCallback(() => {
    startRef.current = null;
    setPressed(false);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (disabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
      startRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      setPressed(true);
    },
    [disabled]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const s = startRef.current;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (dx * dx + dy * dy > 64) {
        startRef.current = null;
        setPressed(false);
      }
    },
    []
  );

  useEffect(() => {
    if (disabled) cancel();
  }, [disabled, cancel]);

  return {
    pressed,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
    },
  };
}

/**
 * Scroll-triggered staggered reveal wrapper (GPU opacity + translateY 12px only, no scale, once per card).
 */
interface ScrollRevealProps {
  children: React.ReactNode;
  direction?: 'up' | 'left' | 'scale';
  delay?: number;
  className?: string;
}

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  delay = 0,
  className = '',
}) => {
  const { intensity, isHemat, speedFactor } = useMotionPrefs();
  const [done, setDone] = useState(false);

  if (isHemat || done) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, root: scrollContainerRef, amount: 'some', margin: '100px 0px' }}
      onAnimationComplete={() => setDone(true)}
      transition={{
        duration: (intensity === 'normal' ? 0.2 : 0.24) * speedFactor,
        ease: [0.22, 1, 0.36, 1],
        delay: Math.min(0.08, delay * 0.5) * speedFactor,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Liquid Glass container with cursor/finger-tracking specular glare
 * and optional SVG optical refraction.
 */
interface LiquidGlassProps extends React.HTMLAttributes<HTMLDivElement> {
  refract?: boolean;
  glare?: boolean;
  moving?: boolean;
  variant?: 'default' | 'bar' | 'heavy';
  children: React.ReactNode;
}

export const LiquidGlassSurface: React.FC<LiquidGlassProps> = ({
  refract = true,
  glare = true,
  moving = false,
  variant = 'default',
  className = '',
  onPointerMove,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  children,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { isHemat } = useMotionPrefs();

  const updateGlare = useCallback(
    (clientX: number, clientY: number) => {
      if (!glare || isHemat || !ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
      const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 100;
      ref.current.style.setProperty('--lg-mx', `${x.toFixed(1)}%`);
      ref.current.style.setProperty('--lg-my', `${y.toFixed(1)}%`);
      ref.current.style.setProperty('--lg-op', '1');
    },
    [glare, isHemat]
  );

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

  const handleFade = useCallback(() => {
    if (ref.current) {
      ref.current.style.setProperty('--lg-op', '0');
    }
  }, []);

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

  const baseClass =
    variant === 'bar'
      ? 'liquid-glass-bar'
      : variant === 'heavy'
      ? 'liquid-glass-heavy'
      : 'liquid-glass';

  return (
    <div
      ref={ref}
      data-moving={moving ? 'true' : undefined}
      onPointerMove={handleMove}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleFade}
      onPointerLeave={handleLeave}
      className={`${baseClass} ${refract && variant === 'default' && !isHemat && !moving ? 'liquid-glass-refract' : ''} ${
        glare && !isHemat ? 'liquid-glass-glare' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

/**
 * Tactile spring button with squash/bounce press, touch-origin ripple,
 * and subtle pitch-varied click sound.
 */
interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  sound?: 'click' | 'nav' | 'pop' | 'none';
  rippleColor?: string;
  bounce?: number;
}

export const TactileButton: React.FC<TactileButtonProps> = ({
  sound = 'click',
  rippleColor = 'rgba(255,255,255,0.42)',
  bounce = 0.95,
  className = '',
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  children,
  disabled,
  ...rest
}) => {
  const { intensity, isHemat, speed } = useMotionPrefs();
  const { pressed, handlers } = useSafePress(disabled || isHemat);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const nextId = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    handlers.onPointerDown(e);
    if (!disabled && !isHemat) {
      const rect = e.currentTarget.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.6;
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top - size / 2;
      const id = ++nextId.current;
      setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 650);
    }
    onPointerDown?.(e);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled && sound !== 'none') {
      playClick();
    }
    onClick?.(e);
  };

  return (
    <motion.button
      {...(rest as React.ComponentProps<typeof motion.button>)}
      animate={{ scale: pressed ? bounce : 1 }}
      transition={getIntensityTransition(intensity, SPRING_GLASS, speed)}
      onPointerDown={handlePointerDown}
      onPointerMove={(e) => {
        handlers.onPointerMove(e);
        onPointerMove?.(e);
      }}
      onPointerUp={(e) => {
        handlers.onPointerUp();
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        handlers.onPointerCancel();
        onPointerCancel?.(e);
      }}
      onPointerLeave={(e) => {
        handlers.onPointerLeave();
        onPointerLeave?.(e);
      }}
      onClick={handleClick}
      disabled={disabled}
      className={`relative overflow-hidden ${className}`}
    >
      {children}
      {!isHemat &&
        ripples.map((r) => (
          <span
            key={r.id}
            aria-hidden="true"
            className="tactile-ripple pointer-events-none absolute rounded-full"
            style={{
              left: r.x,
              top: r.y,
              width: r.size,
              height: r.size,
              background: rippleColor,
            }}
          />
        ))}
    </motion.button>
  );
};

/**
 * Elastic jelly toggle switch using Framer Motion spring physics.
 */
interface JellySwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  accentColor?: string;
}

export const JellySwitch: React.FC<JellySwitchProps> = ({
  checked,
  onChange,
  label,
  accentColor = '#0047FF',
}) => {
  const { intensity, isHemat, speed, speedFactor } = useMotionPrefs();
  const [held, setHeld] = useState(false);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onPointerDown={() => setHeld(true)}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onPointerLeave={() => setHeld(false)}
      onClick={() => {
        playToggle(!checked);
        onChange(!checked);
      }}
      className="relative inline-flex items-center h-7 w-12 shrink-0 rounded-full p-1 cursor-pointer transition-colors"
      style={{
        backgroundColor: checked ? accentColor : 'rgba(17, 19, 24, 0.16)',
      }}
    >
      <motion.span
        transition={
          isHemat
            ? getIntensityTransition(intensity, SPRING_GLASS, speed)
            : {
                x: getIntensityTransition(intensity, SPRING_GLASS, speed),
                scaleX: { duration: 0.24 * speedFactor, ease: 'easeOut' },
                scaleY: { duration: 0.24 * speedFactor, ease: 'easeOut' },
              }
        }
        animate={
          isHemat
            ? { x: checked ? 20 : 0 }
            : held
              ? { x: checked ? 18 : 2, scaleX: 1.32, scaleY: 1.18 }
              : { x: checked ? 20 : 0, scaleX: 1, scaleY: 1 }
        }
        className={`w-5 h-5 rounded-full block transition-[background-color,box-shadow] duration-150 ${
          held
            ? 'bg-white/60 ring-1 ring-white/95 shadow-[inset_0_2px_4px_rgba(255,255,255,0.95),0_4px_12px_rgba(0,0,0,0.22)]'
            : 'bg-white shadow-md'
        }`}
      />
    </button>
  );
};

/**
 * Bouncy jelly checkbox with spring-popped checkmark.
 */
interface JellyCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

export const JellyCheckbox: React.FC<JellyCheckboxProps> = ({ checked, onChange, label }) => {
  const { intensity, speed } = useMotionPrefs();
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      whileTap={{ scale: 0.82 }}
      transition={getIntensityTransition(intensity, SPRING_BOUNCY, speed)}
      onClick={() => {
        playToggle(!checked);
        onChange(!checked);
      }}
      className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
        checked
          ? 'bg-[#0047FF] border-[#0047FF] text-white'
          : 'bg-white dark:bg-[#14161B] border-[#111318]/25 dark:border-white/25 text-transparent'
      }`}
    >
      <motion.span
        initial={false}
        animate={{ scale: checked ? 1 : 0, rotate: checked ? 0 : -20 }}
        transition={getIntensityTransition(intensity, SPRING_BOUNCY, speed)}
      >
        <Check size={13} strokeWidth={3} />
      </motion.span>
    </motion.button>
  );
};

/**
 * Elastic jelly slider whose numeric value readout scales up while sliding.
 */
interface JellySliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  formatValue?: (val: number) => string;
  label?: string;
  accentColor?: string;
  className?: string;
}

export const JellySlider: React.FC<JellySliderProps> = ({
  value,
  min,
  max,
  step = 1,
  onChange,
  formatValue,
  label,
  accentColor = '#0047FF',
  className = '',
}) => {
  const { intensity, isHemat, speed } = useMotionPrefs();
  const [dragging, setDragging] = useState(false);
  const [localVal, setLocalVal] = useState(value);
  const rafRef = useRef<number | null>(null);
  const pendingValRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalVal(value);
  }, [value]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const flushPending = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingValRef.current !== null) {
      const next = pendingValRef.current;
      pendingValRef.current = null;
      onChange(next);
    }
  }, [onChange]);

  const scheduleChange = useCallback(
    (next: number) => {
      setLocalVal(next);
      pendingValRef.current = next;
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (pendingValRef.current !== null) {
          const valToEmit = pendingValRef.current;
          pendingValRef.current = null;
          onChange(valToEmit);
        }
      });
    },
    [onChange]
  );

  const frac = Math.max(0, Math.min(1, (localVal - min) / Math.max(0.0001, max - min)));
  const trackRef = useRef<HTMLDivElement>(null);
  const pointerLockRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    mode: 'pending' | 'horizontal' | 'vertical';
  } | null>(null);

  const applyClientX = useCallback(
    (clientX: number) => {
      const tr = trackRef.current;
      if (!tr) return;
      const r = tr.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
      const raw = min + ratio * (max - min);
      const stepped = Math.round(raw / step) * step;
      const clamped = Math.max(min, Math.min(max, Number(stepped.toFixed(4))));
      scheduleChange(clamped);
    },
    [min, max, step, scheduleChange]
  );

  return (
    <div className={`space-y-1.5 ${className}`}>
      {(label || formatValue) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label && (
            <span className="font-semibold text-[#111318]/75 dark:text-white/75 truncate">
              {label}
            </span>
          )}
          <motion.span
            animate={
              isHemat
                ? undefined
                : {
                    scale: dragging ? 1.24 : 1,
                    color: dragging ? accentColor : undefined,
                  }
            }
            transition={getIntensityTransition(intensity, SPRING_BOUNCY, speed)}
            className="font-bold font-mono tabular-nums origin-right text-[#111318] dark:text-white inline-block"
          >
            {formatValue ? formatValue(localVal) : localVal}
          </motion.span>
        </div>
      )}
      <div
        ref={trackRef}
        data-no-ptr="true"
        onPointerDown={(e) => {
          pointerLockRef.current = {
            id: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            mode: e.pointerType === 'mouse' ? 'horizontal' : 'pending',
          };
          if (e.pointerType === 'mouse') {
            setDragging(true);
            applyClientX(e.clientX);
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }
        }}
        onPointerMove={(e) => {
          const p = pointerLockRef.current;
          if (!p || p.id !== e.pointerId) return;
          if (p.mode === 'pending') {
            const dx = Math.abs(e.clientX - p.startX);
            const dy = Math.abs(e.clientY - p.startY);
            if (dx > 6 || dy > 6) {
              if (dy > dx * 0.9) {
                p.mode = 'vertical';
                return;
              }
              p.mode = 'horizontal';
              setDragging(true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            } else {
              return;
            }
          }
          if (p.mode === 'horizontal') {
            applyClientX(e.clientX);
          }
        }}
        onPointerUp={(e) => {
          const p = pointerLockRef.current;
          if (!p || p.id !== e.pointerId) return;
          pointerLockRef.current = null;
          setDragging(false);
          flushPending();
        }}
        onPointerCancel={(e) => {
          const p = pointerLockRef.current;
          if (!p || p.id !== e.pointerId) return;
          pointerLockRef.current = null;
          setDragging(false);
          flushPending();
        }}
        className="relative flex items-center h-7 cursor-pointer select-none touch-pan-y"
        style={{ touchAction: 'pan-y' }}
      >
        <div className="absolute inset-x-0 h-2.5 rounded-full bg-[#111318]/12 dark:bg-white/15 overflow-hidden pointer-events-none shadow-[inset_0_1px_2px_rgba(17,19,24,0.14)]">
          <div
            className="w-full h-full rounded-full origin-left relative"
            style={{
              transform: `scaleX(${frac.toFixed(4)})`,
              background: `linear-gradient(90deg, ${accentColor} 0%, #38BDF8 100%)`,
            }}
          >
            <span className="absolute inset-x-0 top-0 h-[45%] bg-white/45 rounded-full" />
          </div>
        </div>
        {/* Visual glossy droplet thumb */}
        <span
          aria-hidden="true"
          style={{
            left: `${(frac * 100).toFixed(2)}%`,
            borderColor: accentColor,
            transform: `translate(-50%, -50%) scale(${dragging ? 1.32 : 1})`,
          }}
          className="pointer-events-none absolute top-1/2 w-5 h-5 rounded-full bg-white dark:bg-[#F8FAFC] border-[2.5px] shadow-md transition-transform duration-150"
        />
        {/* Accessible hidden keyboard range input — pointer events handled by direction-locked track */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={localVal}
          onChange={(e) => scheduleChange(Number(e.target.value))}
          aria-label={label}
          className="sr-only"
        />
      </div>
    </div>
  );
};

/**
 * Tactile action button (download / copy / save) that morphs into a
 * spring-popped checkmark upon completion.
 */
interface ActionMorphButtonProps extends Omit<TactileButtonProps, 'onClick'> {
  onAction: () => void | Promise<void>;
  icon: React.ReactNode;
  label?: string;
  doneLabel?: string;
}

export const ActionMorphButton: React.FC<ActionMorphButtonProps> = ({
  onAction,
  icon,
  label,
  doneLabel,
  className = '',
  style,
  ...rest
}) => {
  const { intensity, isHemat, speed } = useMotionPrefs();
  const [done, setDone] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    await onAction();
    setDone(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setDone(false), 1400);
  };

  return (
    <TactileButton
      onClick={handleClick}
      className={`transition-colors ${className}`}
      style={
        done
          ? {
              ...style,
              backgroundColor: '#2BB673',
              borderColor: '#2BB673',
              color: '#FFFFFF',
            }
          : style
      }
      {...rest}
    >
      <motion.span
        key={done ? 'check' : 'idle'}
        initial={isHemat ? false : { scale: 0.5, rotate: -20, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={getIntensityTransition(intensity, SPRING_BOUNCY, speed)}
        className="inline-flex items-center justify-center gap-1.5"
      >
        {done ? <AnimatedCheckIcon size={16} /> : icon}
        {(label || doneLabel) && (
          <span>{done && doneLabel ? doneLabel : label}</span>
        )}
      </motion.span>
    </TactileButton>
  );
};

/**
 * Self-drawing SVG checkmark on save/success (E2 #22).
 */
export const AnimatedCheckIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className = '',
}) => {
  const { isHemat, speedFactor } = useMotionPrefs();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <motion.path
        d="M4.5 12.75l5 5 10-11"
        initial={isHemat ? false : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: isHemat ? 0.05 : 0.28 * speedFactor, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
};

/**
 * Smooth count-up counter driven by centralized frameLoop (E2 #7).
 * Only animates from 0 once per session when animateFromZero + onceKey are set;
 * otherwise starts immediately at the real value so views never flash "0" or "1".
 */
const playedCounterKeys = new Set<string>();

export const AnimatedCounter: React.FC<{
  value: number;
  suffix?: string;
  skip?: boolean;
  onceKey?: string;
  animateFromZero?: boolean;
}> = ({ value, suffix = '', skip = false, onceKey, animateFromZero = false }) => {
  const { isHemat, speedFactor } = useMotionPrefs();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const alreadyPlayedOnce = Boolean(onceKey && playedCounterKeys.has(onceKey));
  const shouldCountFromZero = animateFromZero && !skip && !isHemat && !alreadyPlayedOnce;
  const [display, setDisplay] = useState(() => (shouldCountFromZero ? 0 : value));
  const prevValueRef = useRef(display);

  useEffect(() => {
    if (skip || isHemat) {
      prevValueRef.current = value;
      setDisplay(value);
      return;
    }
    if (!inView && shouldCountFromZero) return;
    const fromVal = prevValueRef.current;
    if (fromVal === value) return;
    if (onceKey) playedCounterKeys.add(onceKey);
    let elapsed = 0;
    const duration = 0.5 * speedFactor;
    const unsub = subscribeFrame((dt) => {
      elapsed += dt;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(fromVal + (value - fromVal) * eased);
      prevValueRef.current = nextVal;
      setDisplay(nextVal);
      if (t >= 1) {
        prevValueRef.current = value;
        unsub();
      }
    });
    return unsub;
  }, [value, skip, isHemat, inView, speedFactor, onceKey, shouldCountFromZero]);

  return (
    <span ref={ref} className="inline-block">
      {display}
      {suffix}
    </span>
  );
};

/**
 * Editorial title with word-by-word rise + drawn underline accent (E2 #14 & #15).
 */
export const AnimatedTitle: React.FC<{
  text: string;
  className?: string;
  accentColor?: string;
  showUnderline?: boolean;
}> = ({
  text,
  className = 'font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl tracking-[-0.025em] leading-none text-[#111318] dark:text-white',
  accentColor = '#0047FF',
  showUnderline = true,
}) => {
  const { isHemat, speedFactor } = useMotionPrefs();
  const words = text.split(' ').filter(Boolean);

  if (isHemat) {
    return (
      <div className="inline-block max-w-full">
        <h1 className={className}>{text}</h1>
        {showUnderline && (
          <div
            className="mt-2 h-[3px] w-14 rounded-full"
            style={{ backgroundColor: accentColor }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="inline-block max-w-full">
      <h1 className={className}>
        {words.map((word, idx) => (
          <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.24em] last:mr-0">
            <motion.span
              className="inline-block"
              initial={{ y: '35%', opacity: 1 }}
              animate={{ y: '0%', opacity: 1 }}
              transition={{
                duration: 0.24 * speedFactor,
                delay: Math.min(0.18, idx * 0.035) * speedFactor,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {word}
            </motion.span>
          </span>
        ))}
      </h1>
      {showUnderline && (
        <motion.div
          initial={{ scaleX: 0.25, opacity: 1 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.28 * speedFactor, delay: 0.05 * speedFactor, ease: [0.22, 1, 0.36, 1] }}
          className="mt-2 h-[3px] w-14 rounded-full origin-left"
          style={{ backgroundColor: accentColor }}
        />
      )}
    </div>
  );
};

/**
 * Empty state illustration with calm floating motion (E2 #31).
 */
export const EmptyStateIllustration: React.FC<{
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, icon, action, className = '' }) => {
  const { isHemat } = useMotionPrefs();
  const wrapRef = useRef<HTMLDivElement>(null);
  const visible = useVisibleAnimation(wrapRef);
  const shouldFloat = !isHemat && visible;
  return (
    <div
      ref={wrapRef}
      className={`py-14 px-6 text-center rounded-xl bg-[#EEF1F5] dark:bg-[#1E2129] flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <motion.div
        animate={shouldFloat ? { y: [0, -7, 0] } : { y: 0 }}
        transition={
          shouldFloat ? { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.15 }
        }
        className="w-14 h-14 rounded-2xl bg-white dark:bg-[#14161B] shadow-sm flex items-center justify-center text-[#0047FF] dark:text-[#5B8CFF]"
      >
        {icon || <Sparkles size={24} />}
      </motion.div>
      <div className="space-y-1 max-w-sm">
        <div className="font-display font-bold text-base text-[#111318] dark:text-white">
          {title}
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#111318]/60 dark:text-white/60 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};

/**
 * Lightweight press button that cancels scale immediately if finger moves > 8px (prevents scroll shrink).
 */
export interface SafePressProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  pressScale?: number;
  children: React.ReactNode;
}

export const SafePressButton: React.FC<SafePressProps> = ({
  pressScale = 0.96,
  className = '',
  disabled = false,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  children,
  ...rest
}) => {
  const { isHemat } = useMotionPrefs();
  const { pressed, handlers } = useSafePress(disabled || isHemat);

  return (
    <motion.button
      {...(rest as React.ComponentProps<typeof motion.button>)}
      animate={{ scale: pressed ? pressScale : 1 }}
      transition={isHemat ? { duration: 0.06 } : SPRING_GLASS}
      disabled={disabled}
      onPointerDown={(e) => {
        handlers.onPointerDown(e);
        onPointerDown?.(e);
      }}
      onPointerMove={(e) => {
        handlers.onPointerMove(e);
        onPointerMove?.(e);
      }}
      onPointerUp={(e) => {
        handlers.onPointerUp();
        onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        handlers.onPointerCancel();
        onPointerCancel?.(e);
      }}
      onPointerLeave={(e) => {
        handlers.onPointerLeave();
        onPointerLeave?.(e);
      }}
      className={className}
    >
      {children}
    </motion.button>
  );
};

/**
 * Pull-to-refresh wrapper for mobile / touch screens with bouncing KK mascot.
 * Pushes page content downward below header so the chip never overlaps the page/universe title.
 */
interface PullToRefreshProps {
  onRefresh: () => void | Promise<void>;
  children: React.ReactNode;
}

export const PullToRefresh: React.FC<PullToRefreshProps> = ({ onRefresh, children }) => {
  const { selectedCharId } = useApp();
  const { isHemat } = useMotionPrefs();
  const [refreshing, setRefreshing] = useState(false);
  const [readyToRelease, setReadyToRelease] = useState(false);
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const pullYRef = useRef(0);
  const readyRef = useRef(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const contentWrapRef = useRef<HTMLDivElement>(null);
  const clearTimerRef = useRef<number | null>(null);
  const mascotControls = useAnimation();

  const THRESHOLD = 66;

  const applyPullStyle = useCallback((dist: number, animate = false) => {
    const slot = slotRef.current;
    const pill = pillRef.current;
    const content = contentWrapRef.current;

    if (clearTimerRef.current) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }

    const activeDist = Math.max(0, Math.min(88, dist));
    const pushY = activeDist > 0 ? Math.min(62, activeDist * 0.72) : 0;

    if (slot) {
      slot.style.transition = animate ? 'opacity 180ms ease' : 'none';
      slot.style.opacity = activeDist > 6 ? '1' : '0';
    }
    if (pill) {
      pill.style.transition = animate ? 'transform 240ms cubic-bezier(0.22,1,0.36,1)' : 'none';
      const scale = Math.min(1, 0.78 + activeDist / 190);
      const y = activeDist > 0 ? Math.min(14, activeDist * 0.16) : -8;
      pill.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    }
    if (content) {
      if (pushY > 0) {
        content.style.transition = animate ? 'transform 240ms cubic-bezier(0.22,1,0.36,1)' : 'none';
        content.style.transform = `translate3d(0, ${pushY.toFixed(1)}px, 0)`;
      } else if (animate) {
        content.style.transition = 'transform 240ms cubic-bezier(0.22,1,0.36,1)';
        content.style.transform = 'translate3d(0, 0, 0)';
        clearTimerRef.current = window.setTimeout(() => {
          if (contentWrapRef.current && pullYRef.current === 0) {
            contentWrapRef.current.style.transform = '';
            contentWrapRef.current.style.transition = '';
          }
          clearTimerRef.current = null;
        }, 250);
      } else {
        content.style.transform = '';
        content.style.transition = '';
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isHemat || refreshing || selectedCharId || e.touches.length !== 1) {
      startX.current = null;
      startY.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input[type="range"], input[type="color"], select, textarea, canvas, [data-no-ptr="true"], .touch-none, .touch-pan-x'
      )
    ) {
      startX.current = null;
      startY.current = null;
      return;
    }
    const { scrollTop } = getScrollMetrics();
    startX.current = e.touches[0].clientX;
    startY.current = scrollTop <= 4 ? e.touches[0].clientY : null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || selectedCharId || e.touches.length !== 1) {
      if (pullYRef.current > 0) {
        pullYRef.current = 0;
        applyPullStyle(0, false);
      }
      startX.current = null;
      startY.current = null;
      return;
    }
    if (startY.current !== null) {
      const dx = startX.current !== null ? Math.abs(e.touches[0].clientX - startX.current) : 0;
      const dy = e.touches[0].clientY - startY.current;
      // Early direction lock: abort pull-to-refresh if horizontal swipe dominates
      if (pullYRef.current < 10 && dx > 6 && dx > Math.abs(dy) * 0.85) {
        startX.current = null;
        startY.current = null;
        return;
      }
      if (dy > 0 && getScrollMetrics().scrollTop <= 4) {
        const next = Math.min(88, dy * 0.46);
        pullYRef.current = next;
        applyPullStyle(next, false);
        const isReady = next >= THRESHOLD;
        if (isReady !== readyRef.current) {
          readyRef.current = isReady;
          setReadyToRelease(isReady);
        }
      } else if (dy <= 0 && pullYRef.current > 0) {
        pullYRef.current = 0;
        applyPullStyle(0, false);
        if (readyRef.current) {
          readyRef.current = false;
          setReadyToRelease(false);
        }
      }
    }
  };

  const handleTouchEnd = async () => {
    if (startY.current === null) return;
    const dist = pullYRef.current;
    startY.current = null;
    if (dist >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      pullYRef.current = 58;
      applyPullStyle(58, true);
      playRefresh();
      mascotControls.start({
        scale: [1, 1.15, 0.95, 1.06, 1],
        rotate: [0, -8, 8, -4, 0],
        transition: { duration: 0.45 },
      });
      await onRefresh();
      await new Promise((r) => setTimeout(r, 340));
      setRefreshing(false);
    }
    pullYRef.current = 0;
    readyRef.current = false;
    setReadyToRelease(false);
    applyPullStyle(0, true);
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative w-full"
    >
      {/* Floating Liquid Glass droplet indicator positioned right below header (Stage B) */}
      <div
        ref={slotRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="lg:hidden absolute top-2 left-0 right-0 z-20 flex flex-col items-center justify-center pointer-events-none"
      >
        <motion.div animate={mascotControls} className="flex flex-col items-center">
          <div
            className={`w-3.5 h-3.5 -mb-1 rounded-b-full rounded-t-md bg-gradient-to-b from-[#38BDF8] to-[#0047FF] transition-transform duration-150 ${
              readyToRelease ? 'scale-y-150 scale-x-75 opacity-95' : 'scale-y-100 opacity-75'
            }`}
          />
          <div
            ref={pillRef}
            className="kk-glass-bar kk-bg-blur flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-[#0047FF] dark:text-[#7BA4FF] shadow-lg"
          >
            <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#0047FF] text-white flex items-center justify-center font-display text-[10px] font-black shadow-sm">
              KK
            </span>
            <span>{refreshing ? 'Menyegarkan…' : readyToRelease ? 'Lepas!' : 'Tarik segarkan'}</span>
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
          </div>
        </motion.div>
      </div>
      <div ref={contentWrapRef} className="w-full">
        {children}
      </div>
    </div>
  );
};
