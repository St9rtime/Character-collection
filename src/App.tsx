/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { CharacterDetailView } from './views/CharacterDetailView';
import { HomeView } from './views/HomeView';
import { CollectionView } from './views/CollectionView';
import { AddCharacterWizard } from './views/AddCharacterWizard';
import { FavoritesView } from './views/FavoritesView';
import { FoldersView } from './views/FoldersView';
import { HeightCompareView } from './views/HeightCompareView';
import { StatCompareView } from './views/StatCompareView';
import { RelationshipMapView } from './views/RelationshipMapView';
import { GalleryView } from './views/GalleryView';
import { TimelineView } from './views/TimelineView';
import { GamesView } from './views/GamesView';
import { AchievementsView } from './views/AchievementsView';
import { TierListView } from './views/TierListView';
import { HuntListView } from './views/HuntListView';
import { SettingsView } from './views/SettingsView';

const MainRouter: React.FC = () => {
  const { ready, activeMenu, selectedCharId } = useApp();

  if (!ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F6F2] dark:bg-[#0F1117] text-slate-700 dark:text-slate-200 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white font-display font-extrabold text-lg flex items-center justify-center animate-bounce">
          KK
        </div>
        <div className="text-sm font-medium">Memuat koleksi karakter…</div>
      </div>
    );
  }

  let view: React.ReactNode = <HomeView />;
  switch (activeMenu) {
    case 'beranda':
      view = <HomeView />;
      break;
    case 'koleksi':
      view = <CollectionView />;
      break;
    case 'tambah':
      view = <AddCharacterWizard />;
      break;
    case 'favorit':
      view = <FavoritesView />;
      break;
    case 'folder':
      view = <FoldersView />;
      break;
    case 'tinggi':
      view = <HeightCompareView />;
      break;
    case 'statistik':
      view = <StatCompareView />;
      break;
    case 'hubungan':
      view = <RelationshipMapView />;
      break;
    case 'galeri':
      view = <GalleryView />;
      break;
    case 'linimasa':
      view = <TimelineView />;
      break;
    case 'game':
      view = <GamesView />;
      break;
    case 'pencapaian':
      view = <AchievementsView />;
      break;
    case 'tier':
      view = <TierListView />;
      break;
    case 'buruan':
      view = <HuntListView />;
      break;
    case 'pengaturan':
      view = <SettingsView />;
      break;
  }

  return (
    <AppShell>
      {view}
      {selectedCharId && <CharacterDetailView />}
      <GlobalSearchModal />
    </AppShell>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}
