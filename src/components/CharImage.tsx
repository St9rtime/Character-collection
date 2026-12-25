import React, { useState } from 'react';
import { UserRound } from 'lucide-react';
import { hexWithAlpha } from '../lib/imageUtils';

interface CharImageProps {
  src?: string;
  alt: string;
  accent?: string;
  className?: string;
  imgClassName?: string;
  silhouette?: boolean;
  fit?: 'cover' | 'contain';
  position?: string;
}

export const CharImage: React.FC<CharImageProps> = ({
  src,
  alt,
  accent = '#2563EB',
  className = '',
  imgClassName = '',
  silhouette = false,
  fit = 'cover',
  position = 'object-top',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center select-none ${className}`}
        style={{
          background: silhouette
            ? '#1E293B'
            : `linear-gradient(145deg, ${hexWithAlpha(accent, 0.14)}, ${hexWithAlpha(accent, 0.28)})`,
        }}
        role="img"
        aria-label={alt}
      >
        <UserRound
          className={silhouette ? 'text-slate-600' : ''}
          style={!silhouette ? { color: accent } : undefined}
          size={40}
          strokeWidth={1.6}
        />
        {!silhouette && (
          <span
            className="mt-2 px-2 text-center text-xs font-medium line-clamp-2"
            style={{ color: accent }}
          >
            {alt}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full ${fit === 'contain' ? 'object-contain' : 'object-cover'} ${position} ${
          silhouette ? 'brightness-0 contrast-200 dark:invert' : ''
        } ${imgClassName}`}
      />
    </div>
  );
};
