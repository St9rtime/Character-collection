import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useAnimation, useInView } from 'motion/react';
import { Check, RefreshCw, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  SPRING_BOUNCY,
  SPRING_SNAP,
  getIntensityTransition,
  getSpeedMultiplier,
} from '../lib/motionPresets';
import { subscribeFrame, useVisibleAnimation } from '../lib/frameLoop';
import { playClick, playRefresh, playToggle } from '../lib/sound';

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
 * Scroll-triggered staggered reveal wrapper (GPU transform + opacity only).
 * Uses viewport amount 'some' so tall cards on small screens never get stuck invisible.
 */
interface ScrollRevealProps {
  children: React.ReactNode;
  direction?: 'up' | 'left' | 'scale';
  delay?: number;
  className?: string;
}

export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  direction = 'up',
  delay = 0,
  className = '',
}) => {
  const { intensity, isHemat, isNormal, speedFactor } = useMotionPrefs();

  if (isHemat) {
    return <div className={className}>{children}</div>;
  }

  const dist = isNormal ? 6 : 10;
  const initial =
    direction === 'left'
      ? { opacity: 1, x: -dist }
      : direction === 'scale'
      ? { opacity: 1, scale: isNormal ? 0.99 : 0.975, y: 3 }
      : { opacity: 1, y: dist };

  return (
    <motion.div
      initial={initial}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 'some', margin: '140px 0px' }}
      transition={{
        duration: (intensity === 'normal' ? 0.16 : 0.22) * speedFactor,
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
  bounce = 0.96,
  className = '',
  onClick,
  onPointerDown,
  children,
  disabled,
  ...rest
}) => {
  const { intensity, isHemat, speed } = useMotionPrefs();
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const nextId = useRef(0);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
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
      whileTap={disabled || isHemat ? undefined : { scale: bounce }}
      transition={getIntensityTransition(intensity, SPRING_BOUNCY, speed)}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      disabled={disabled}
      className={`relative overflow-hidden ${className}`}
      {...(rest as React.ComponentProps<typeof motion.button>)}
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

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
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
        layout
        transition={
          isHemat
            ? getIntensityTransition(intensity, SPRING_BOUNCY, speed)
            : {
                x: getIntensityTransition(intensity, SPRING_BOUNCY, speed),
                scaleX: { duration: 0.26 * speedFactor, ease: 'easeOut' },
                scaleY: { duration: 0.26 * speedFactor, ease: 'easeOut' },
              }
        }
        className="w-5 h-5 rounded-full bg-white shadow-md block"
        animate={isHemat ? { x: checked ? 20 : 0 } : { x: checked ? 20 : 0, scaleX: [1, 1.24, 1], scaleY: [1, 0.86, 1] }}
        key={String(checked)}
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
                    scale: dragging ? 1.28 : 1,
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
      <div className="relative flex items-center h-6">
        <div className="absolute inset-x-0 h-2 rounded-full bg-[#111318]/12 dark:bg-white/15 overflow-hidden pointer-events-none">
          <div
            className="w-full h-full rounded-full origin-left"
            style={{ transform: `scaleX(${frac.toFixed(4)})`, backgroundColor: accentColor }}
          />
        </div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={localVal}
          data-no-ptr="true"
          onTouchStart={(e) => e.stopPropagation()}
          onPointerDown={() => setDragging(true)}
          onPointerUp={() => {
            setDragging(false);
            flushPending();
          }}
          onPointerCancel={() => {
            setDragging(false);
            flushPending();
          }}
          onBlur={() => {
            setDragging(false);
            flushPending();
          }}
          onChange={(e) => scheduleChange(Number(e.target.value))}
          aria-label={label}
          className="relative z-10 w-full h-6 jelly-range touch-pan-x"
          style={{ '--jr-accent': accentColor } as React.CSSProperties}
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
 * Pull-to-refresh wrapper for mobile / touch screens with bouncing KK mascot.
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
  const mascotControls = useAnimation();

  const THRESHOLD = 68;

  const applyPullStyle = useCallback((dist: number, animate = false) => {
    const slot = slotRef.current;
    const pill = pillRef.current;
    if (slot) {
      slot.style.transition = animate ? 'opacity 180ms ease' : 'none';
      slot.style.opacity = dist > 8 ? '1' : '0';
    }
    if (pill) {
      pill.style.transition = animate ? 'transform 220ms cubic-bezier(0.22,1,0.36,1)' : 'none';
      const scale = Math.min(1, 0.72 + dist / 150);
      const y = Math.min(52, dist * 0.56);
      pill.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    }
  }, []);

  const bottomStretchRef = useRef<HTMLDivElement>(null);
  const bottomEdgeYRef = useRef(0);
  const bottomStartYRef = useRef<number | null>(null);
  const bottomClearTimerRef = useRef<number | null>(null);

  const applyBottomStretch = useCallback((dy: number, animate = false) => {
    const el = bottomStretchRef.current;
    if (!el) return;
    if (bottomClearTimerRef.current) {
      window.clearTimeout(bottomClearTimerRef.current);
      bottomClearTimerRef.current = null;
    }
    if (dy !== 0) {
      el.style.transition = animate ? 'transform 260ms cubic-bezier(0.22,1,0.36,1)' : 'none';
      el.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
    } else if (animate) {
      el.style.transition = 'transform 260ms cubic-bezier(0.22,1,0.36,1)';
      el.style.transform = 'translate3d(0, 0, 0)';
      bottomClearTimerRef.current = window.setTimeout(() => {
        if (bottomStretchRef.current && bottomEdgeYRef.current === 0) {
          bottomStretchRef.current.style.transform = '';
          bottomStretchRef.current.style.transition = '';
        }
        bottomClearTimerRef.current = null;
      }, 280);
    } else {
      el.style.transition = '';
      el.style.transform = '';
    }
  }, []);

  useEffect(() => {
    return () => {
      if (bottomClearTimerRef.current) window.clearTimeout(bottomClearTimerRef.current);
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isHemat || refreshing || selectedCharId || e.touches.length !== 1) {
      startX.current = null;
      startY.current = null;
      bottomStartYRef.current = null;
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
      bottomStartYRef.current = null;
      return;
    }
    const y = window.scrollY;
    const docH = document.documentElement.scrollHeight;
    const atTop = y <= 4;
    const atBottom = window.innerHeight + y >= docH - 6;
    startX.current = e.touches[0].clientX;
    if (atTop) {
      startY.current = e.touches[0].clientY;
    } else {
      startY.current = null;
    }
    if (atBottom) {
      bottomStartYRef.current = e.touches[0].clientY;
    } else {
      bottomStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || selectedCharId || e.touches.length !== 1) {
      if (pullYRef.current > 0) {
        pullYRef.current = 0;
        applyPullStyle(0, false);
      }
      startX.current = null;
      startY.current = null;
      bottomStartYRef.current = null;
      return;
    }
    if (startY.current !== null) {
      const dx = startX.current !== null ? Math.abs(e.touches[0].clientX - startX.current) : 0;
      const dy = e.touches[0].clientY - startY.current;
      // Abort pull-to-refresh if horizontal swipe dominates before pull starts
      if (pullYRef.current < 10 && dx > 8 && dx > Math.abs(dy) * 0.9) {
        startX.current = null;
        startY.current = null;
        bottomStartYRef.current = null;
        return;
      }
      if (dy > 0 && window.scrollY <= 4) {
        const next = Math.min(92, dy * 0.48);
        pullYRef.current = next;
        applyPullStyle(next, false);
        const isReady = next >= THRESHOLD;
        if (isReady !== readyRef.current) {
          readyRef.current = isReady;
          setReadyToRelease(isReady);
        }
      } else if (dy < 0 && pullYRef.current > 0) {
        pullYRef.current = 0;
        applyPullStyle(0, false);
        if (readyRef.current) {
          readyRef.current = false;
          setReadyToRelease(false);
        }
      }
    }
    if (bottomStartYRef.current !== null && !isHemat) {
      const dy = e.touches[0].clientY - bottomStartYRef.current;
      const docH = document.documentElement.scrollHeight;
      if (dy < 0 && window.innerHeight + window.scrollY >= docH - 6) {
        const stretch = Math.max(-22, dy * 0.22);
        bottomEdgeYRef.current = stretch;
        applyBottomStretch(stretch, false);
      } else if (bottomEdgeYRef.current !== 0) {
        bottomEdgeYRef.current = 0;
        applyBottomStretch(0, false);
      }
    }
  };

  const handleTouchEnd = async () => {
    if (bottomEdgeYRef.current !== 0) {
      bottomEdgeYRef.current = 0;
      applyBottomStretch(0, true);
    }
    bottomStartYRef.current = null;
    if (startY.current === null) return;
    const dist = pullYRef.current;
    startY.current = null;
    if (dist >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      pullYRef.current = 56;
      applyPullStyle(56, true);
      playRefresh();
      mascotControls.start({
        scale: [1, 1.18, 0.94, 1.08, 1],
        rotate: [0, -10, 10, -5, 0],
        transition: { duration: 0.55 },
      });
      await onRefresh();
      await new Promise((r) => setTimeout(r, 380));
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
      className="relative"
    >
      {/* Transform-only floating pull chip below sticky header (no height layout animation) */}
      <div
        ref={slotRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="lg:hidden absolute top-1 left-0 right-0 z-20 flex items-center justify-center pointer-events-none"
      >
        <motion.div animate={mascotControls}>
          <div
            ref={pillRef}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#1A1E28]/95 border border-[#111318]/12 dark:border-white/15 shadow-md text-xs font-extrabold text-[#0047FF] dark:text-[#7BA4FF]"
          >
            <span className="w-5 h-5 rounded-full bg-[#0047FF] text-white flex items-center justify-center font-display text-[10px] font-black shadow-sm">
              KK
            </span>
            <span>{refreshing ? 'Menyegarkan…' : readyToRelease ? 'Lepas!' : 'Tarik segarkan'}</span>
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
          </div>
        </motion.div>
      </div>
      <div ref={bottomStretchRef}>{children}</div>
    </div>
  );
};
