import React from 'react';
import { motion } from 'motion/react';
import { hexWithAlpha } from '../lib/imageUtils';
import { useMotionPrefs } from './TactileUI';

export interface RadarSeries {
  id: string;
  label: string;
  color: string;
  values: number[]; // aligned with axes, 0..100
  dash?: string;
}

interface RadarChartProps {
  axes: string[];
  series: RadarSeries[];
  size?: number;
}

export const RadarChart: React.FC<RadarChartProps> = ({ axes, series, size = 300 }) => {
  const { isHemat } = useMotionPrefs();
  const count = Math.max(3, axes.length);
  const padX = Math.round(size * 0.2);
  const padY = Math.round(size * 0.1);
  const vbW = size + padX * 2;
  const vbH = size + padY * 2;
  const cx = vbW / 2;
  const cy = vbH / 2;
  const radius = size * 0.31;
  const levels = [0.25, 0.5, 0.75, 1];

  const angleFor = (i: number) => (Math.PI * 2 * i) / count - Math.PI / 2;
  const pointFor = (i: number, frac: number) => {
    const a = angleFor(i);
    return {
      x: cx + Math.cos(a) * radius * frac,
      y: cy + Math.sin(a) * radius * frac,
    };
  };

  return (
    <div className="w-full max-w-[380px] mx-auto px-1">
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="w-full h-auto block select-none overflow-visible"
        role="img"
        aria-label="Grafik radar statistik karakter"
      >
        {/* Concentric rings */}
        {levels.map((lvl) => {
          const pts = Array.from({ length: count }, (_, i) => {
            const p = pointFor(i, lvl);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill={lvl === 1 ? 'rgba(148,163,184,0.06)' : 'none'}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeWidth={lvl === 1 ? 1.2 : 0.8}
            />
          );
        })}

        {/* Spokes */}
        {axes.map((_, i) => {
          const p = pointFor(i, 1);
          return (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={p.x}
              y2={p.y}
              stroke="currentColor"
              className="text-slate-300/80 dark:text-slate-700/80"
              strokeWidth={0.8}
            />
          );
        })}

        {/* Data polygons */}
        {series.map((s, sIdx) => {
          const pts = axes
            .map((_, i) => {
              const val = Math.max(0, Math.min(100, s.values[i] ?? 0));
              const p = pointFor(i, val / 100);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          const dashPattern =
            s.dash ?? (series.length > 1 && sIdx > 0 ? ['8 4', '3 3', '10 3 2 3'][(sIdx - 1) % 3] : undefined);
          return (
            <motion.g
              key={s.id}
              initial={false}
              animate={{ scale: 1, opacity: 1 }}
              transition={
                isHemat
                  ? { duration: 0.08 }
                  : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
              }
              style={{ transformOrigin: `${cx}px ${cy}px` }}
            >
              <polygon
                points={pts}
                fill={hexWithAlpha(s.color, series.length > 1 ? 0.16 : 0.26)}
                stroke={s.color}
                strokeWidth={2.8}
                strokeDasharray={dashPattern}
                strokeLinejoin="round"
              />
              {axes.map((_, i) => {
                const val = Math.max(0, Math.min(100, s.values[i] ?? 0));
                const p = pointFor(i, val / 100);
                return (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={4}
                    fill={s.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                  />
                );
              })}
            </motion.g>
          );
        })}

        {/* Labels with safe outer clearance */}
        {axes.map((label, i) => {
          const p = pointFor(i, 1.18);
          const dx = p.x - cx;
          const dy = p.y - cy;
          const anchor =
            Math.abs(dx) < 12 ? 'middle' : dx > 0 ? 'start' : 'end';
          const yOffset = Math.abs(dx) < 12 ? (dy < 0 ? -4 : 12) : 4;
          return (
            <text
              key={label + i}
              x={p.x}
              y={p.y + yOffset}
              textAnchor={anchor}
              fontSize={12}
              fontWeight={700}
              className="fill-slate-700 dark:fill-slate-200"
            >
              {label}
            </text>
          );
        })}
      </svg>
    </div>
  );
};
