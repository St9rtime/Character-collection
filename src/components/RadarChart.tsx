import React from 'react';
import { hexWithAlpha } from '../lib/imageUtils';

export interface RadarSeries {
  id: string;
  label: string;
  color: string;
  values: number[]; // aligned with axes, 0..100
}

interface RadarChartProps {
  axes: string[];
  series: RadarSeries[];
  size?: number;
}

export const RadarChart: React.FC<RadarChartProps> = ({ axes, series, size = 300 }) => {
  const count = Math.max(3, axes.length);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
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
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full h-auto max-w-[360px] mx-auto select-none"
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
      {series.map((s) => {
        const pts = axes
          .map((_, i) => {
            const val = Math.max(0, Math.min(100, s.values[i] ?? 0));
            const p = pointFor(i, val / 100);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <g key={s.id}>
            <polygon
              points={pts}
              fill={hexWithAlpha(s.color, series.length > 1 ? 0.2 : 0.26)}
              stroke={s.color}
              strokeWidth={2.4}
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
                  r={3.5}
                  fill={s.color}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
              );
            })}
          </g>
        );
      })}

      {/* Labels */}
      {axes.map((label, i) => {
        const p = pointFor(i, 1.22);
        const anchor =
          Math.abs(p.x - cx) < 10 ? 'middle' : p.x > cx ? 'start' : 'end';
        return (
          <text
            key={label + i}
            x={p.x}
            y={p.y + 4}
            textAnchor={anchor}
            fontSize={11}
            fontWeight={600}
            className="fill-slate-700 dark:fill-slate-300"
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
};
