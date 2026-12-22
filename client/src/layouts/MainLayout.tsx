import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu, RefreshCw } from 'lucide-react';
import Brand from '../components/Brand';
import Sidebar from '../components/Sidebar';
import MobileNavbar from '../components/MobileNavbar';
import NotificationCenter from '../components/NotificationCenter';
import HelpModule from '../components/HelpModule';
import { useNotifications } from '../context/NotificationContext';
import { useLocationTracker } from '../hooks/useLocationTracker';

const MainLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { fetchNotifications } = useNotifications();
  
  useLocationTracker();

  const handleGlobalRefresh = async () => {
    setIsRefreshing(true);
    await fetchNotifications();
    window.dispatchEvent(new Event('app:refresh'));
    setTimeout(() => setIsRefreshing(false), 500); // Visual feedback duration
  };

  return (
    <div className="flex min-h-screen bg-senufo transition-colors duration-200">
      {/* Sidebar - Pass props for control */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden md:ml-64 relative z-10">
        {/* Header - visible sur mobile et desktop pour les notifications */}
        <header className="glass-card border-none px-3 sm:px-6 sticky top-0 z-30 flex items-center justify-between h-20 shrink-0 mx-4 mt-4 rounded-3xl">
          <div className="flex items-center gap-2 sm:gap-4">
            <div className="md:hidden flex items-center gap-3">
              <button 
                aria-label="Ouvrir le menu"
                onClick={() => setIsSidebarOpen(true)}
                className="p-2 bg-brand-primary/10 rounded-xl text-brand-primary"
              >
                <Menu className="w-6 h-6" />
              </button>
              <Brand compact />
            </div>
            <span className="font-black text-xl text-text-primary hidden md:inline-block tracking-tight">Tableau de Bord</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <button 
              onClick={handleGlobalRefresh}
              className={`hidden sm:inline-flex p-2.5 rounded-2xl hover:bg-white dark:bg-[#1f1f1f]/10 transition-all duration-300 text-gray-400 hover:text-white ${isRefreshing ? 'animate-spin text-brand-primary' : ''}`}
              title="Rafraîchir les données"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
            <HelpModule />
            <NotificationCenter />
          </div>
        </header>

        {/* Zone de contenu principal - scrollable */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 min-w-0 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] md:pb-8">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>

        {/* Navigation mobile en bas */}
        <MobileNavbar onMenuClick={() => setIsSidebarOpen(true)} />
      </div>
    </div>
  );
};

export default MainLayout;
