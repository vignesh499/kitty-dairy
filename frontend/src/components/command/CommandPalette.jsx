import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search, BookOpen, Calendar, BarChart3, Settings, Plus,
  Maximize2, Palette, FileText, Sparkles, CornerDownLeft,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { useDiary } from '../../context/DiaryContext';
import toast from 'react-hot-toast';

const THEMES = [
  { id: 'pastel', label: 'Theme: Pastel 🌸' },
  { id: 'dark', label: 'Theme: Dark 🌙' },
  { id: 'floral', label: 'Theme: Floral 🌺' },
  { id: 'cute', label: 'Theme: Cute 💕' },
  { id: 'minimal', label: 'Theme: Minimal ✨' },
];

const PAPERS = [
  { id: 'plain', label: 'Paper: Plain' },
  { id: 'lined', label: 'Paper: Lined Notebook' },
  { id: 'dots', label: 'Paper: Dot Grid' },
];

const getTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function CommandPalette() {
  const { user, updatePreferences } = useAuth();
  const {
    commandOpen, setCommandOpen, entries, entriesLoaded, fetchEntries,
    setSelectedDate, fetchEntryByDate, toggleZenMode, zenMode, setPaperStyle,
  } = useDiary();
  const navigate = useNavigate();
  const isDark = user?.preferences?.theme === 'dark';

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setActiveIndex(0);
      if (!entriesLoaded) fetchEntries();
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandOpen, entriesLoaded, fetchEntries]);

  const close = () => setCommandOpen(false);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [];

    // Direct date jump if user types YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(q)) {
      list.push({
        id: `jump-${q}`,
        group: 'Jump to Date',
        label: `Open ${q}`,
        icon: Calendar,
        action: () => {
          setSelectedDate(q);
          fetchEntryByDate(q);
          navigate('/diary');
        },
      });
    }

    const actions = [
      {
        id: 'new-today',
        group: 'Quick Actions',
        label: "Write Today's Entry",
        keywords: 'new today diary write',
        icon: Plus,
        action: () => {
          const today = getTodayStr();
          setSelectedDate(today);
          fetchEntryByDate(today);
          navigate('/diary');
        },
      },
      {
        id: 'zen',
        group: 'Quick Actions',
        label: zenMode ? 'Exit Zen Focus Mode' : 'Enter Zen Focus Mode',
        keywords: 'focus zen calm hide sidebar',
        icon: Maximize2,
        action: () => {
          navigate('/diary');
          toggleZenMode();
        },
      },
      {
        id: 'go-diary',
        group: 'Navigate',
        label: 'My Diary',
        keywords: 'editor write home',
        icon: BookOpen,
        action: () => navigate('/diary'),
      },
      {
        id: 'go-entries',
        group: 'Navigate',
        label: 'All Entries',
        keywords: 'history list filter search',
        icon: Calendar,
        action: () => navigate('/entries'),
      },
      {
        id: 'go-insights',
        group: 'Navigate',
        label: 'Insights & Year in Pixels',
        keywords: 'stats heatmap analytics streak moods',
        icon: BarChart3,
        action: () => navigate('/insights'),
      },
      {
        id: 'go-settings',
        group: 'Navigate',
        label: 'Settings',
        keywords: 'theme font pin cursor export',
        icon: Settings,
        action: () => navigate('/settings'),
      },
    ];

    const themeItems = THEMES.map(t => ({
      id: `theme-${t.id}`,
      group: 'Themes',
      label: t.label,
      keywords: `theme color ${t.id}`,
      icon: Palette,
      action: async () => {
        try {
          await updatePreferences({ theme: t.id, backgroundType: 'theme-default' });
          toast.success(`Switched to ${t.id} theme ✨`);
        } catch {
          toast.error('Could not switch theme.');
        }
      },
    }));

    const paperItems = PAPERS.map(p => ({
      id: `paper-${p.id}`,
      group: 'Paper Style',
      label: p.label,
      keywords: `paper texture ${p.id}`,
      icon: Sparkles,
      action: () => {
        setPaperStyle(p.id);
        navigate('/diary');
        toast.success(`${p.label} enabled`);
      },
    }));

    const entryItems = (entries || []).slice(0, q ? 40 : 6).map(e => ({
      id: `entry-${e._id}`,
      group: 'Entries',
      label: `${e.mood ? e.mood + ' ' : ''}${e.title || 'Untitled Entry'}`,
      subtitle: (() => {
        try { return format(parseISO(e.date), 'MMM d, yyyy'); } catch { return e.date; }
      })(),
      keywords: `${e.title || ''} ${e.date || ''} ${(e.tags || []).join(' ')}`,
      icon: FileText,
      action: () => {
        setSelectedDate(e.date);
        fetchEntryByDate(e.date);
        navigate('/diary');
      },
    }));

    const all = [...actions, ...entryItems, ...themeItems, ...paperItems];
    for (const item of all) {
      if (!q) {
        list.push(item);
      } else {
        const hay = `${item.label} ${item.subtitle || ''} ${item.keywords || ''}`.toLowerCase();
        if (hay.includes(q)) list.push(item);
      }
    }

    // If user typed something, also offer full-text search across entry contents
    if (q && q.length >= 2) {
      list.push({
        id: 'full-search',
        group: 'Search',
        label: `Search all entries for "${query.trim()}"`,
        icon: Search,
        action: () => navigate(`/entries?search=${encodeURIComponent(query.trim())}`),
      });
    }

    return list;
  }, [query, entries, zenMode, navigate, setSelectedDate, fetchEntryByDate, toggleZenMode, updatePreferences, setPaperStyle]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = items[activeIndex];
      if (target) {
        close();
        target.action();
      }
    }
  };

  // Group items while preserving flat index
  let lastGroup = null;

  return (
    <AnimatePresence>
      {commandOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={close}
          className="fixed inset-0 z-[100] bg-black/35 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-xl rounded-2xl overflow-hidden shadow-2xl border ${
              isDark
                ? 'bg-[#1f1a32]/95 border-white/15 text-purple-100'
                : 'bg-white/95 border-pink-200/80 text-purple-800'
            }`}
          >
            {/* Input */}
            <div className={`flex items-center gap-3 px-4 py-3.5 border-b ${isDark ? 'border-white/10' : 'border-pink-100'}`}>
              <Search size={18} className="text-pink-400 flex-shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Jump to a page, date (YYYY-MM-DD), theme, or entry..."
                className="flex-1 bg-transparent outline-none text-sm placeholder-pink-300"
              />
              <kbd className={`text-[10px] px-1.5 py-0.5 rounded border ${isDark ? 'border-white/20 text-purple-300' : 'border-pink-200 text-purple-400'}`}>
                ESC
              </kbd>
            </div>

            {/* List */}
            <div className="max-h-[55vh] overflow-y-auto py-2 px-2">
              {items.length === 0 ? (
                <div className="py-10 text-center text-sm text-purple-400">
                  No matching commands or entries
                </div>
              ) : (
                items.map((item, idx) => {
                  const Icon = item.icon;
                  const showHeader = item.group !== lastGroup;
                  lastGroup = item.group;
                  const isActive = idx === activeIndex;

                  return (
                    <div key={item.id}>
                      {showHeader && (
                        <p className="text-[10px] font-bold uppercase tracking-wider text-purple-400 px-3 pt-2.5 pb-1">
                          {item.group}
                        </p>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => { close(); item.action(); }}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition-colors ${
                          isActive
                            ? isDark
                              ? 'bg-purple-500/30 text-white'
                              : 'bg-gradient-to-r from-pink-100 to-purple-100 text-purple-900'
                            : isDark
                              ? 'text-purple-200 hover:bg-white/5'
                              : 'text-purple-700 hover:bg-pink-50'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon size={15} className={isActive ? 'text-pink-500' : 'text-purple-400'} />
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        <span className="flex items-center gap-2 flex-shrink-0">
                          {item.subtitle && (
                            <span className="text-[11px] text-purple-400">{item.subtitle}</span>
                          )}
                          {isActive && <CornerDownLeft size={13} className="text-pink-400" />}
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className={`px-4 py-2 text-[11px] text-purple-400 border-t flex items-center justify-between ${isDark ? 'border-white/10' : 'border-pink-100'}`}>
              <span>↑↓ navigate · Enter select</span>
              <span>⌘K / Ctrl+K anytime</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
