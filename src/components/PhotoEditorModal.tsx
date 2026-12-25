import React, { useEffect, useState } from 'react';
import { Check, Eraser, FlipHorizontal2, FlipVertical2, RotateCw, X } from 'lucide-react';
import { transformImage, type CropRect } from '../lib/imageUtils';
import { Portal, useBodyScrollLock } from './Portal';

interface PhotoEditorModalProps {
  src: string;
  title?: string;
  onClose: () => void;
  onSave: (dataUrl: string, removedBg: boolean) => void;
}

export const PhotoEditorModal: React.FC<PhotoEditorModalProps> = ({
  src,
  title = 'Editor Foto',
  onClose,
  onSave,
}) => {
  const [rotate, setRotate] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [removeBg, setRemoveBg] = useState(false);
  const [tolerance, setTolerance] = useState(36);
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, w: 1, h: 1 });
  const [previewUrl, setPreviewUrl] = useState(src);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const out = await transformImage(src, { rotate, flipX, flipY, crop, removeBg, tolerance });
        if (active) setPreviewUrl(out);
      } catch (e) {
        console.error(e);
      } finally {
        if (active) setBusy(false);
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [src, rotate, flipX, flipY, crop, removeBg, tolerance]);

  const setMarginCrop = (top: number, bottom: number, side: number) => {
    setCrop({
      x: side,
      y: top,
      w: Math.max(0.2, 1 - side * 2),
      h: Math.max(0.2, 1 - top - bottom),
    });
  };

  useBodyScrollLock(true);

  return (
    <Portal>
      <div className="fixed inset-0 z-[84] flex items-center justify-center bg-black/68 p-3 sm:p-6">
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-[#1A1D24] overflow-hidden shadow-2xl flex flex-col max-h-[92svh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#111318]/10 dark:border-white/10">
          <h2 className="font-display font-extrabold text-lg text-[#111318] dark:text-white">{title}</h2>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md text-[#111318]/55 dark:text-white/55 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129]"
            aria-label="Tutup editor foto"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          <div className="relative rounded-lg bg-checker h-72 sm:h-80 flex items-center justify-center overflow-hidden">
            <img
              src={previewUrl}
              alt="Pratinjau edit foto"
              className="max-h-full max-w-full object-contain transition-opacity"
              style={{ opacity: busy ? 0.6 : 1 }}
            />
          </div>

          {/* Quick transforms */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => setRotate((r) => (r + 90) % 360)}
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white text-xs font-bold hover:opacity-85"
            >
              <RotateCw size={15} /> Putar 90°
            </button>
            <button
              onClick={() => setFlipX((v) => !v)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-md text-xs font-bold transition-colors ${
                flipX
                  ? 'bg-[#0047FF] text-white'
                  : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white hover:opacity-85'
              }`}
            >
              <FlipHorizontal2 size={15} /> Balik K-K
            </button>
            <button
              onClick={() => setFlipY((v) => !v)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-md text-xs font-bold transition-colors ${
                flipY
                  ? 'bg-[#0047FF] text-white'
                  : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white hover:opacity-85'
              }`}
            >
              <FlipVertical2 size={15} /> Balik A-B
            </button>
            <button
              onClick={() => setRemoveBg((v) => !v)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-md text-xs font-bold transition-colors ${
                removeBg
                  ? 'bg-[#FF6B1A] text-white'
                  : 'bg-[#EEF1F5] dark:bg-[#1E2129] text-[#111318] dark:text-white hover:opacity-85'
              }`}
            >
              <Eraser size={15} /> Hapus putih
            </button>
          </div>

          {removeBg && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-[#111318]/65 dark:text-white/65">
                <span>Toleransi hapus putih</span>
                <span className="tabular-nums">{tolerance}</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-full accent-[#FF6B1A]"
              />
            </div>
          )}

          {/* Crop controls */}
          <div className="space-y-2.5 pt-3 border-t border-[#111318]/10 dark:border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#111318] dark:text-white">Potong gambar</span>
              <button
                onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}
                className="text-xs font-bold text-[#0047FF] dark:text-[#5B8CFF] hover:underline"
              >
                Reset potong
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setMarginCrop(0, 0.55, 0.12)}
                className="px-3 py-2 text-xs font-bold rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] hover:opacity-85"
              >
                Fokus wajah (atas)
              </button>
              <button
                onClick={() => setMarginCrop(0.05, 0.05, 0.12)}
                className="px-3 py-2 text-xs font-bold rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] hover:opacity-85"
              >
                Ramping tengah
              </button>
              <button
                onClick={() => setMarginCrop(0.15, 0.15, 0)}
                className="px-3 py-2 text-xs font-bold rounded-md bg-[#EEF1F5] dark:bg-[#1E2129] hover:opacity-85"
              >
                Potong lebar
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs text-[#111318]/65 dark:text-white/65 tabular-nums">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Geser atas</span>
                  <span>{Math.round(crop.y * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={Math.round(crop.y * 100)}
                  onChange={(e) => {
                    const ny = Number(e.target.value) / 100;
                    setCrop((c) => ({ ...c, y: ny, h: Math.min(1 - ny, Math.max(0.2, c.h)) }));
                  }}
                  className="w-full accent-[#0047FF]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Tinggi area</span>
                  <span>{Math.round(crop.h * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(crop.h * 100)}
                  onChange={(e) => {
                    const nh = Number(e.target.value) / 100;
                    setCrop((c) => ({ ...c, h: Math.min(1 - c.y, nh) }));
                  }}
                  className="w-full accent-[#0047FF]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Geser kiri</span>
                  <span>{Math.round(crop.x * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={Math.round(crop.x * 100)}
                  onChange={(e) => {
                    const nx = Number(e.target.value) / 100;
                    setCrop((c) => ({ ...c, x: nx, w: Math.min(1 - nx, Math.max(0.2, c.w)) }));
                  }}
                  className="w-full accent-[#0047FF]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Lebar area</span>
                  <span>{Math.round(crop.w * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(crop.w * 100)}
                  onChange={(e) => {
                    const nw = Number(e.target.value) / 100;
                    setCrop((c) => ({ ...c, w: Math.min(1 - c.x, nw) }));
                  }}
                  className="w-full accent-[#0047FF]"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-[#111318]/10 dark:border-white/10 bg-[#EEF1F5]/55 dark:bg-[#14161B]/60">
          <button
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-md text-sm font-bold text-[#111318]/65 dark:text-white/65 hover:bg-[#EEF1F5] dark:hover:bg-[#1E2129]"
          >
            Batal
          </button>
          <button
            onClick={() => onSave(previewUrl, removeBg)}
            disabled={busy}
            className="min-h-[44px] px-5 rounded-md text-sm font-bold text-white bg-[#2BB673] hover:opacity-90 disabled:opacity-60 flex items-center gap-2"
          >
            <Check size={16} /> Terapkan foto
          </button>
        </div>
      </div>
      </div>
    </Portal>
  );
};
