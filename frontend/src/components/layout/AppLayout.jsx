import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from './Sidebar';
import { useAuth } from '../../context/AuthContext';
import { useDiary } from '../../context/DiaryContext';
import ParticleBackground from '../effects/ParticleBackground';
import CommandPalette from '../command/CommandPalette';

export function applyUserTheme(prefs = {}) {
  const theme  = prefs.theme  || 'pastel';
  const bgType = prefs.backgroundType || 'theme-default';

  document.body.setAttribute('data-theme', theme);
  document.body.style.background            = '';
  document.body.style.backgroundImage       = '';
  document.body.style.backgroundSize        = '';
  document.body.style.backgroundPosition    = '';
  document.body.style.backgroundAttachment  = '';

  if (bgType === 'color') {
    document.body.style.background = prefs.backgroundColor || '';
  } else if (bgType === 'gradient') {
    document.body.style.background = prefs.backgroundGradient || '';
  } else if (bgType === 'image' && prefs.backgroundImage) {
    document.body.style.backgroundImage     = `url(${prefs.backgroundImage})`;
    document.body.style.backgroundSize      = 'cover';
    document.body.style.backgroundPosition  = 'center';
    document.body.style.backgroundAttachment = 'fixed';
  }

  if (prefs.fontFamily) document.documentElement.style.setProperty('--font-main', prefs.fontFamily);
  if (prefs.fontSize)   document.documentElement.style.setProperty('--font-size-base', `${prefs.fontSize}px`);
}

const pageVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } },
  exit:    { opacity: 0, transition: { duration: 0.15 } },
};

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { user } = useAuth();
  const { zenMode, setZenMode, setCommandOpen } = useDiary();
  const location = useLocation();

  const isZenActive = zenMode && location.pathname === '/diary';

  useEffect(() => {
    applyUserTheme(user?.preferences || {});
  }, [user?.preferences, location.pathname]);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(v => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandOpen]);

  // Auto-exit Zen mode when leaving the diary page
  useEffect(() => {
    if (location.pathname !== '/diary' && zenMode) {
      setZenMode(false);
    }
  }, [location.pathname, zenMode, setZenMode]);

  return (
    <div className="flex h-screen overflow-hidden relative">
      {/* Global aesthetic effects */}
      <ParticleBackground />
      <CommandPalette />

      {!isZenActive && <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />}

      <main className={`flex-1 overflow-y-auto relative z-10 ${isZenActive ? 'pt-4' : 'pt-16 lg:pt-0'}`}>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="min-h-full"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
