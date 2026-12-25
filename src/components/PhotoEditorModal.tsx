import React, { useEffect, useState } from 'react';
import { Check, Eraser, FlipHorizontal2, FlipVertical2, RotateCw, X } from 'lucide-react';
import { transformImage, type CropRect } from '../lib/imageUtils';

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-[#171A24] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80 dark:border-slate-800">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">{title}</h2>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tutup editor foto"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          <div className="relative rounded-2xl bg-checker border border-slate-200 dark:border-slate-700 h-72 sm:h-80 flex items-center justify-center overflow-hidden">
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
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCw size={16} /> Putar 90°
            </button>
            <button
              onClick={() => setFlipX((v) => !v)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors ${
                flipX
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <FlipHorizontal2 size={16} /> Balik Kiri-Kanan
            </button>
            <button
              onClick={() => setFlipY((v) => !v)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors ${
                flipY
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <FlipVertical2 size={16} /> Balik Atas-Bawah
            </button>
            <button
              onClick={() => setRemoveBg((v) => !v)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors ${
                removeBg
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Eraser size={16} /> Hapus Latar Putih
            </button>
          </div>

          {removeBg && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Toleransi Hapus Putih</span>
                <span className="font-mono tabular-nums">{tolerance}</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>
          )}

          {/* Crop controls */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">Potong Gambar</span>
              <button
                onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Reset Potong
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setMarginCrop(0, 0.55, 0.12)}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Fokus Wajah (Atas)
              </button>
              <button
                onClick={() => setMarginCrop(0.05, 0.05, 0.12)}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Ramping Tengah
              </button>
              <button
                onClick={() => setMarginCrop(0.15, 0.15, 0)}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                Potong Lebar
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs text-slate-600 dark:text-slate-400">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Geser Atas</span>
                  <span className="font-mono tabular-nums">{Math.round(crop.y * 100)}%</span>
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
                  className="w-full accent-slate-700 dark:accent-slate-300"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Tinggi Area</span>
                  <span className="font-mono tabular-nums">{Math.round(crop.h * 100)}%</span>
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
                  className="w-full accent-slate-700 dark:accent-slate-300"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Geser Kiri</span>
                  <span className="font-mono tabular-nums">{Math.round(crop.x * 100)}%</span>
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
                  className="w-full accent-slate-700 dark:accent-slate-300"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Lebar Area</span>
                  <span className="font-mono tabular-nums">{Math.round(crop.w * 100)}%</span>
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
                  className="w-full accent-slate-700 dark:accent-slate-300"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <button
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            onClick={() => onSave(previewUrl, removeBg)}
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 flex items-center gap-2"
          >
            <Check size={16} /> Terapkan Foto
          </button>
        </div>
      </div>
    </div>
  );
};
