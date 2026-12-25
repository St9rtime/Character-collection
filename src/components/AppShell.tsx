import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  Clock,
  Crosshair,
  FolderOpen,
  Gamepad2,
  Grid2x2,
  Heart,
  Home,
  Images,
  Layers,
  Menu,
  Moon,
  Network,
  Plus,
  Ruler,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MENU_META, type MenuId } from '../types';
import { hexWithAlpha } from '../lib/imageUtils';

export const MENU_ICONS: Record<MenuId, React.ComponentType<{ size?: number; className?: string }>> = {
  beranda: Home,
  koleksi: Grid2x2,
  tambah: Plus,
  favorit: Heart,
  folder: FolderOpen,
  tinggi: Ruler,
  statistik: BarChart3,
  hubungan: Network,
  galeri: Images,
  linimasa: Clock,
  game: Gamepad2,
  pencapaian: Award,
  tier: Layers,
  buruan: Crosshair,
  pengaturan: Settings,
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeMenu,
    setActiveMenu,
    settings,
    updateSettings,
    setSearchOpen,
    toasts,
    dismissToast,
    characters,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleMenus = [...settings.menuPreferences]
    .sort((a, b) => a.order - b.order)
    .filter((m) => m.visible || m.id === 'pengaturan');

  const isDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleDark = () => {
    updateSettings({ themeMode: isDark ? 'light' : 'dark' });
  };

  const activeMeta = MENU_META[activeMenu];

  const mobileTabs: MenuId[] = ['beranda', 'koleksi', 'tambah', 'tinggi'];

  return (
    <div className="min-h-screen flex bg-[#F7F6F2] dark:bg-[#0F1117] text-[#171923] dark:text-[#F3F4F6] transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-0 h-screen border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#141720] px-3 py-5">
        <button
          onClick={() => setActiveMenu('beranda')}
          className="px-3 mb-5 text-left flex items-center gap-3 group"
        >
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-display font-extrabold text-sm shadow-sm transition-transform group-hover:scale-105"
            style={{ backgroundColor: activeMeta.accent }}
          >
            KK
          </div>
          <span className="font-display font-extrabold text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Koleksi Karakter
          </span>
        </button>

        {/* Quick Search */}
        <button
          onClick={() => setSearchOpen(true)}
          className="mx-1 mb-4 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 text-sm hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors"
        >
          <Search size={16} />
          <span className="flex-1 text-left truncate">Cari cepat…</span>
          <span className="font-mono text-[11px] opacity-70">⌘K</span>
        </button>

        <nav className="flex-1 overflow-y-auto soft-scroll space-y-0.5 pr-1">
          {visibleMenus.map((pref) => {
            const Icon = MENU_ICONS[pref.id];
            const meta = MENU_META[pref.id];
            const isActive = activeMenu === pref.id;
            return (
              <button
                key={pref.id}
                onClick={() => setActiveMenu(pref.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all min-h-[42px]"
                style={{
                  backgroundColor: isActive ? hexWithAlpha(meta.accent, isDark ? 0.2 : 0.11) : 'transparent',
                  color: isActive ? meta.accent : undefined,
                }}
              >
                <Icon
                  size={18}
                  className={isActive ? '' : 'text-slate-500 dark:text-slate-400'}
                />
                <span
                  className={`flex-1 text-left truncate ${
                    isActive ? 'font-semibold' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {meta.label}
                </span>
                {pref.id === 'koleksi' && (
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {characters.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-3 mt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2 px-1">
          <button
            onClick={toggleDark}
            className="flex-1 min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200/80 dark:hover:bg-slate-700 transition-colors"
            aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
            <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Bar (52px — combined with 60px bottom nav = 112px < 15% of 812px!) */}
        <header className="lg:hidden sticky top-0 z-30 h-13 px-4 flex items-center justify-between bg-[#F7F6F2]/90 dark:bg-[#0F1117]/90 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800/70">
          <button
            onClick={() => setActiveMenu('beranda')}
            className="flex items-center gap-2 min-w-0"
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-display font-bold text-xs shrink-0"
              style={{ backgroundColor: activeMeta.accent }}
            >
              KK
            </span>
            <span className="font-display font-bold text-base truncate text-slate-900 dark:text-white">
              {activeMeta.label}
            </span>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setSearchOpen(true)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="Cari"
            >
              <Search size={19} />
            </button>
            <button
              onClick={toggleDark}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="Ganti tema"
            >
              {isDark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          </div>
        </header>

        {/* View Content */}
        <main className="flex-1 min-w-0 pb-20 lg:pb-8">
          <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-7">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] pb-safe bg-white/95 dark:bg-[#141720]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-5 items-center"
        aria-label="Navigasi utama"
      >
        {mobileTabs.map((id) => {
          const Icon = MENU_ICONS[id];
          const meta = MENU_META[id];
          const isActive = activeMenu === id;
          return (
            <button
              key={id}
              onClick={() => setActiveMenu(id)}
              className="flex flex-col items-center justify-center h-full min-h-[44px] transition-colors"
              style={{ color: isActive ? meta.accent : undefined }}
            >
              <Icon size={20} className={isActive ? '' : 'text-slate-500 dark:text-slate-400'} />
              <span
                className={`text-[10px] mt-1 font-medium leading-none truncate max-w-full px-1 ${
                  isActive ? 'font-bold' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {meta.shortLabel}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => setDrawerOpen(true)}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
            !mobileTabs.includes(activeMenu)
              ? 'text-slate-900 dark:text-white'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu size={20} />
          <span className="text-[10px] mt-1 font-medium leading-none">Menu</span>
        </button>
      </nav>

      {/* Mobile All Menus Sheet */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] rounded-t-3xl bg-white dark:bg-[#171A24] border-t border-slate-200 dark:border-slate-800 flex flex-col anim-fade-up pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-3 mb-2" />
            <div className="flex items-center justify-between px-5 py-2">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Semua Menu
              </h2>
              <button
                onClick={() => setDrawerOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500"
                aria-label="Tutup menu"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 pt-2 overflow-y-auto grid grid-cols-3 gap-2.5">
              {visibleMenus.map((pref) => {
                const Icon = MENU_ICONS[pref.id];
                const meta = MENU_META[pref.id];
                const isActive = activeMenu === pref.id;
                return (
                  <button
                    key={pref.id}
                    onClick={() => {
                      setActiveMenu(pref.id);
                      setDrawerOpen(false);
                    }}
                    className="flex flex-col items-center justify-center gap-2 p-3 rounded-2xl min-h-[82px] text-center transition-colors border"
                    style={{
                      backgroundColor: isActive
                        ? hexWithAlpha(meta.accent, 0.14)
                        : 'transparent',
                      borderColor: isActive
                        ? hexWithAlpha(meta.accent, 0.4)
                        : 'rgba(148,163,184,0.2)',
                    }}
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                      style={{ backgroundColor: meta.accent }}
                    >
                      <Icon size={18} />
                    </div>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                      {meta.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Toasts with Undo */}
      <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xl text-sm font-medium anim-fade-up"
          >
            <span className="flex-1">{t.text}</span>
            {t.onUndo && (
              <button
                onClick={() => {
                  t.onUndo?.();
                  dismissToast(t.id);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap hover:bg-amber-300"
              >
                {t.undoLabel || 'Urungkan'}
              </button>
            )}
            <button
              onClick={() => dismissToast(t.id)}
              className="opacity-70 hover:opacity-100 p-1"
              aria-label="Tutup notifikasi"
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
