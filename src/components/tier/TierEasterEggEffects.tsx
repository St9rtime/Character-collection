import React, { useMemo } from 'react';
import { Award, X } from 'lucide-react';
import { Portal } from '../Portal';

export interface SplashParticle {
  id: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
  size: number;
  color: string;
}

export interface TrailPoint {
  id: string;
  x: number;
  y: number;
  size: number;
  color: string;
}

export function detectTierCircleGesture(
  points: { x: number; y: number }[]
): { cx: number; cy: number } | null {
  if (points.length < 14) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    sumX += p.x;
    sumY += p.y;
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  if (bw < 50 || bh < 50) return null;
  const aspect = Math.min(bw, bh) / Math.max(bw, bh);
  if (aspect < 0.42) return null;

  const cx = sumX / points.length;
  const cy = sumY / points.length;
  let meanR = 0;
  for (let i = 0; i < points.length; i++) {
    meanR += Math.hypot(points[i].x - cx, points[i].y - cy);
  }
  meanR /= points.length;
  if (meanR < 22) return null;

  let totalAngle = 0;
  for (let i = 1; i < points.length; i++) {
    const a1 = Math.atan2(points[i - 1].y - cy, points[i - 1].x - cx);
    const a2 = Math.atan2(points[i].y - cy, points[i].x - cx);
    let da = a2 - a1;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    totalAngle += da;
  }
  if (Math.abs(totalAngle) < Math.PI * 1.45) return null;
  return { cx, cy };
}

/**
 * Cute floating rubber ducky SVG rendered on the top S tier water surface (Easter Egg #7).
 */
export const RubberDuckSprite: React.FC<{ reduceMotion: boolean }> = ({ reduceMotion }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute top-1 left-2 z-20 w-10 h-10 ${
      reduceMotion ? '' : 'kk-tier-duck-swim'
    }`}
    style={{ willChange: 'transform, opacity' }}
  >
    <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-md">
      <ellipse cx="30" cy="40" rx="20" ry="14" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
      <path d="M12 36 Q4 28 10 22 Q15 28 18 32 Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
      <circle cx="40" cy="24" r="12" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.8" />
      <ellipse cx="52" cy="25" rx="7" ry="4" fill="#F97316" />
      <circle cx="43" cy="21" r="2.6" fill="#0F172A" />
      <circle cx="44" cy="20" r="1" fill="#FFFFFF" />
      <ellipse cx="26" cy="41" rx="8" ry="5" fill="#EAB308" />
      <ellipse cx="36" cy="18" rx="4.5" ry="2.2" transform="rotate(-25 36 18)" fill="rgba(255,255,255,0.75)" />
    </svg>
  </div>
);

export const WhaleBehindGlass: React.FC<{ whaleKey: number; reduceMotion: boolean }> = ({
  whaleKey,
  reduceMotion,
}) => {
  if (whaleKey <= 0 || reduceMotion) return null;
  return (
    <div
      key={`whale-${whaleKey}`}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-[34%] z-0 w-80 sm:w-[440px] opacity-75 overflow-visible"
    >
      <svg
        viewBox="0 0 360 150"
        className="kk-tier-whale-swim w-full h-auto"
        style={{ willChange: 'transform, opacity' }}
      >
        <path
          d="M340 76 C332 30 250 10 152 38 C98 54 62 66 36 62 C18 42 4 36 0 42 C10 56 18 68 24 76 C14 88 8 102 2 114 C16 112 30 100 44 86 C86 106 168 128 246 116 C300 108 338 96 340 76 Z"
          fill="rgba(14, 116, 144, 0.34)"
          className="dark:fill-sky-300/25"
        />
        <path
          d="M210 96 C198 124 176 138 158 134 C172 118 184 104 192 94 Z"
          fill="rgba(14, 116, 144, 0.24)"
          className="dark:fill-sky-300/20"
        />
        <circle cx="294" cy="70" r="3.5" fill="rgba(255,255,255,0.68)" />
      </svg>
    </div>
  );
};

interface TierEasterEggOverlayProps {
  reduceMotion: boolean;
  goldRainKey: number;
  vortex: { key: number; x: number; y: number } | null;
  waveKey: number;
  masterAirKey: number;
  showMasterBanner: boolean;
  onDismissMasterBanner: () => void;
  splashes: SplashParticle[];
  trail: TrailPoint[];
}

export const TierEasterEggOverlay: React.FC<TierEasterEggOverlayProps> = ({
  reduceMotion,
  goldRainKey,
  vortex,
  waveKey,
  masterAirKey,
  showMasterBanner,
  onDismissMasterBanner,
  splashes,
  trail,
}) => {
  const goldDrops = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: `gd-${i}`,
        left: `${((i * 19 + 7) % 94) + 3}%`,
        size: 8 + (i % 4) * 3,
        dur: `${1.8 + (i % 5) * 0.28}s`,
        delay: `${(i % 7) * 0.14}s`,
        dx: `${(i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 9)}px`,
        rot: `${(i % 2 === 0 ? 1 : -1) * (140 + i * 9)}deg`,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [goldRainKey]
  );

  return (
    <Portal>
      {/* Drag trail water droplets */}
      {trail.length > 0 && !reduceMotion && (
        <div className="pointer-events-none fixed inset-0 z-[120] overflow-hidden" aria-hidden="true">
          {trail.map((pt) => (
            <span
              key={pt.id}
              className="kk-tier-trail-dot absolute rounded-full"
              style={{
                left: pt.x,
                top: pt.y,
                width: pt.size,
                height: pt.size,
                backgroundColor: pt.color,
              }}
            />
          ))}
        </div>
      )}

      {/* Drop splash droplets */}
      {splashes.length > 0 && !reduceMotion && (
        <div className="pointer-events-none fixed inset-0 z-[125] overflow-hidden" aria-hidden="true">
          {splashes.map((sp) => (
            <span
              key={sp.id}
              className="kk-tier-splash-dot absolute rounded-full"
              style={
                {
                  left: sp.x,
                  top: sp.y,
                  width: sp.size,
                  height: sp.size,
                  background: `radial-gradient(circle at 30% 30%, #FFFFFF, ${sp.color})`,
                  '--sx': `${sp.sx}px`,
                  '--sy': `${sp.sy}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Easter Egg #1: Golden Rain (S x5) */}
      {goldRainKey > 0 && !reduceMotion && (
        <div
          key={`gold-${goldRainKey}`}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[130] overflow-hidden"
        >
          {goldDrops.map((d) => (
            <span
              key={d.id}
              className="kk-tier-gold-drop absolute -top-6 rounded-full"
              style={
                {
                  left: d.left,
                  width: d.size,
                  height: d.size * 1.35,
                  background: 'linear-gradient(160deg, #FEF08A 0%, #FACC15 55%, #D97706 100%)',
                  boxShadow: '0 0 8px rgba(250, 204, 21, 0.72)',
                  '--dur': d.dur,
                  '--delay': d.delay,
                  '--dx': d.dx,
                  '--rot': d.rot,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Easter Egg #3: Swirling Vortex (circle gesture in empty area) */}
      {vortex && !reduceMotion && (
        <div
          key={`vortex-${vortex.key}`}
          aria-hidden="true"
          className="pointer-events-none fixed z-[128]"
          style={{ left: vortex.x, top: vortex.y }}
        >
          <svg
            viewBox="0 0 160 160"
            className="kk-tier-vortex w-40 h-40"
            style={{ willChange: 'transform, opacity' }}
          >
            <circle cx="80" cy="80" r="68" fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="4" strokeDasharray="36 18" />
            <circle cx="80" cy="80" r="48" fill="none" stroke="rgba(14,165,233,0.68)" strokeWidth="4" strokeDasharray="28 14" />
            <circle cx="80" cy="80" r="28" fill="none" stroke="rgba(186,230,253,0.9)" strokeWidth="3.5" strokeDasharray="18 10" />
            <circle cx="80" cy="80" r="10" fill="rgba(255,255,255,0.85)" />
          </svg>
        </div>
      )}

      {/* Easter Egg #4: Giant Tidal Wave (rapid back-and-forth swipe) */}
      {waveKey > 0 && !reduceMotion && (
        <div
          key={`wave-${waveKey}`}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[129] overflow-hidden"
        >
          <div
            className="kk-tier-wave-sweep absolute inset-y-0 left-0 w-[85vw]"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(14, 165, 233, 0.34) 36%, rgba(56, 189, 248, 0.68) 68%, rgba(224, 242, 254, 0.88) 88%, transparent 100%)',
              willChange: 'transform, opacity',
            }}
          >
            <svg
              viewBox="0 0 120 400"
              preserveAspectRatio="none"
              className="absolute right-0 top-0 h-full w-24 opacity-90"
            >
              <path
                d="M0,0 L48,0 C98,42 18,90 78,136 C122,172 28,224 84,268 C118,300 32,356 72,400 L0,400 Z"
                fill="rgba(224, 242, 254, 0.68)"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Easter Egg #8: Screen Crack + Liquid Rainbow Flow */}
      {masterAirKey > 0 && !reduceMotion && (
        <div
          key={`master-${masterAirKey}`}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[140] overflow-hidden"
        >
          {/* Screen glass cracks */}
          <svg
            viewBox="0 0 400 800"
            preserveAspectRatio="none"
            className="kk-tier-crack-fade absolute inset-0 w-full h-full"
            style={{ willChange: 'transform, opacity' }}
          >
            <g fill="none" stroke="rgba(255,255,255,0.92)" strokeWidth="2.2" strokeLinecap="round">
              <path d="M200 380 L145 290 L108 215 L62 120" />
              <path d="M145 290 L92 310 L28 302" />
              <path d="M200 380 L265 280 L318 180 L372 70" />
              <path d="M265 280 L330 315 L392 340" />
              <path d="M200 380 L130 460 L72 560 L20 675" />
              <path d="M200 380 L268 470 L328 590 L382 710" />
              <path d="M200 380 L198 510 L170 645 L155 770" />
            </g>
          </svg>

          {/* Flowing liquid rainbow wash */}
          <div
            className="kk-tier-rainbow-flow absolute inset-0"
            style={{
              background:
                'linear-gradient(120deg, rgba(244,63,94,0.45) 0%, rgba(251,146,60,0.45) 20%, rgba(250,204,21,0.45) 38%, rgba(52,211,153,0.48) 56%, rgba(56,189,248,0.5) 74%, rgba(168,85,247,0.48) 100%)',
              willChange: 'transform, opacity',
            }}
          />
        </div>
      )}

      {/* Secret badge notification banner for "Master Air" */}
      {showMasterBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[155] w-[calc(100%-24px)] max-w-[380px] pointer-events-auto"
        >
          <div
            className="relative flex items-center gap-3.5 rounded-2xl px-4 py-3.5 overflow-hidden shadow-2xl"
            style={{
              background:
                'linear-gradient(145deg, rgba(14, 24, 48, 0.92) 0%, rgba(14, 116, 144, 0.86) 100%)',
              borderTop: '1px solid rgba(255,255,255,0.55)',
              borderBottom: '1px solid rgba(0,0,0,0.35)',
              backdropFilter: 'blur(18px) saturate(165%)',
              WebkitBackdropFilter: 'blur(18px) saturate(165%)',
            }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white"
              style={{
                background:
                  'linear-gradient(135deg, #38BDF8 0%, #818CF8 50%, #F472B6 100%)',
              }}
            >
              <Award size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] font-medium text-sky-200/85">
                Lencana rahasia terbuka (8/8)
              </div>
              <div className="font-display font-bold text-[15px] text-white truncate">
                Master Air
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissMasterBanner}
              aria-label="Tutup pemberitahuan Master Air"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-sky-100/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </Portal>
  );
};
