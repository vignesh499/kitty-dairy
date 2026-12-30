import { useEffect, useState, useRef, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import { Search, X, ChevronRight, Calendar, Filter, Tag as TagIcon } from 'lucide-react';
import { useDiary } from '../../context/DiaryContext';

const MOOD_BG = {
  '😊': 'from-yellow-100 to-orange-100',
  '😢': 'from-blue-100 to-indigo-100',
  '😍': 'from-pink-100 to-rose-100',
  '😤': 'from-red-100 to-orange-100',
  '😴': 'from-slate-100 to-blue-100',
  '🥳': 'from-purple-100 to-pink-100',
  '😰': 'from-green-100 to-teal-100',
  '🤔': 'from-violet-100 to-purple-100',
  '😌': 'from-emerald-100 to-teal-100',
  '🥺': 'from-rose-100 to-pink-100',
};

export default function EntriesPage() {
  const { entries, loading, fetchEntries, searchEntries, setSelectedDate, fetchEntryByDate } = useDiary();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [activeSearch, setActiveSearch] = useState(searchParams.get('search') || '');
  const [selectedMood, setSelectedMood] = useState(searchParams.get('mood') || '');
  const [selectedTag, setSelectedTag] = useState(searchParams.get('tag') || '');
  const [selectedMonth, setSelectedMonth] = useState(searchParams.get('month') || '');
  const debounceRef = useRef(null);
  const firstRenderRef = useRef(true);

  // Sync URL query params → state (e.g., clicking a mood or tag from Insights / Sidebar)
  useEffect(() => {
    const q = searchParams.get('search') || '';
    const m = searchParams.get('mood') || '';
    const t = searchParams.get('tag') || '';
    const mo = searchParams.get('month') || '';

    setSelectedMood(m);
    setSelectedTag(t);
    setSelectedMonth(mo);

    if (q !== activeSearch) {
      setSearchQuery(q);
      setActiveSearch(q);
      if (q) searchEntries(q);
      else fetchEntries();
    } else if (!q && firstRenderRef.current) {
      fetchEntries();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Smooth debounced search-as-you-type (searches title, content, and tags on backend)
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const trimmed = searchQuery.trim();
      if (trimmed === activeSearch) return;
      setActiveSearch(trimmed);
      if (trimmed) searchEntries(trimmed);
      else fetchEntries();
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [searchQuery, activeSearch, searchEntries, fetchEntries]);

  const updateFilterParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setActiveSearch(trimmed);
    updateFilterParam('search', trimmed);
    if (trimmed) searchEntries(trimmed);
    else fetchEntries();
  };

  const handleClearAll = () => {
    setSearchQuery('');
    setActiveSearch('');
    setSelectedMood('');
    setSelectedTag('');
    setSelectedMonth('');
    setSearchParams({}, { replace: true });
    fetchEntries();
  };

  const handleEntryClick = (entry) => {
    setSelectedDate(entry.date);
    fetchEntryByDate(entry.date);
    navigate('/diary');
  };

  // Derive available moods, tags, and months from loaded entries
  const { availableMoods, availableTags, availableMonths } = useMemo(() => {
    const moodSet = new Set();
    const tagCounts = new Map();
    const monthSet = new Set();

    for (const e of entries) {
      if (e.mood) moodSet.add(e.mood);
      if (e.date && e.date.length >= 7) monthSet.add(e.date.slice(0, 7));
      if (Array.isArray(e.tags)) {
        for (const t of e.tags) {
          if (t) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
        }
      }
    }

    // Ensure active filter values remain visible as removable pills even if 0 matches
    if (selectedMood) moodSet.add(selectedMood);
    if (selectedTag && !tagCounts.has(selectedTag)) tagCounts.set(selectedTag, 0);
    if (selectedMonth) monthSet.add(selectedMonth);

    return {
      availableMoods: Array.from(moodSet),
      availableTags: Array.from(tagCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([t]) => t),
      availableMonths: Array.from(monthSet).sort((a, b) => (a < b ? 1 : -1)),
    };
  }, [entries, selectedMood, selectedTag, selectedMonth]);

  // Instant client-side filtering for mood, tag, and month
  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      if (selectedMood && e.mood !== selectedMood) return false;
      if (selectedTag && !(Array.isArray(e.tags) && e.tags.includes(selectedTag))) return false;
      if (selectedMonth && !e.date?.startsWith(selectedMonth)) return false;
      return true;
    });
  }, [entries, selectedMood, selectedTag, selectedMonth]);

  const hasFilters = Boolean(activeSearch || selectedMood || selectedTag || selectedMonth);

  const formatMonthLabel = (ym) => {
    try {
      return format(parseISO(`${ym}-01`), 'MMM yyyy');
    } catch {
      return ym;
    }
  };

  return (
    <div className="min-h-screen p-4 lg:p-6">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex items-end justify-between gap-3 flex-wrap"
        >
          <div>
            <h1 className="text-2xl font-bold font-playfair text-purple-800 mb-1">
              📚 All Entries
            </h1>
            <p className="text-purple-400 text-sm" style={{ fontFamily: '"Caveat", cursive', fontSize: '1rem' }}>
              {filteredEntries.length}
              {hasFilters && filteredEntries.length !== entries.length ? ` of ${entries.length}` : ''}{' '}
              {filteredEntries.length === 1 ? 'memory' : 'memories'} ✨
            </p>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-xs font-semibold text-pink-500 hover:text-pink-600 underline underline-offset-2"
            >
              Clear all filters
            </button>
          )}
        </motion.div>

        {/* Search */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="mb-4"
        >
          <form onSubmit={handleSearch} className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-pink-400" />
            <input
              id="entries-search"
              type="text"
              placeholder="Search titles, content, or #tags..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="input-field pl-11 pr-12"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveSearch('');
                  updateFilterParam('search', '');
                  fetchEntries();
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-pink-400 hover:text-pink-600"
              >
                <X size={16} />
              </button>
            )}
          </form>
        </motion.div>

        {/* Filter Pills (Month / Mood / Tag) */}
        {(availableMonths.length > 0 || availableMoods.length > 0 || availableTags.length > 0) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="mb-6 space-y-2.5"
          >
            {/* Month dropdown + Mood pills */}
            <div className="flex items-center gap-2 flex-wrap">
              <Filter size={13} className="text-purple-400 flex-shrink-0" />
              {availableMonths.length > 0 && (
                <select
                  aria-label="Filter by month"
                  value={selectedMonth}
                  onChange={e => {
                    setSelectedMonth(e.target.value);
                    updateFilterParam('month', e.target.value);
                  }}
                  className="text-xs px-3 py-1.5 rounded-full bg-white/60 border border-pink-200
                             text-purple-700 focus:outline-none focus:ring-2 focus:ring-pink-200 cursor-pointer"
                >
                  <option value="">All Months</option>
                  {availableMonths.map(ym => (
                    <option key={ym} value={ym}>{formatMonthLabel(ym)}</option>
                  ))}
                </select>
              )}

              {availableMoods.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar py-0.5">
                  {availableMoods.map(m => {
                    const active = selectedMood === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          const next = active ? '' : m;
                          setSelectedMood(next);
                          updateFilterParam('mood', next);
                        }}
                        className={`text-base px-2 py-0.5 rounded-full border transition-all flex-shrink-0 ${
                          active
                            ? 'bg-gradient-to-r from-pink-400 to-purple-400 border-transparent scale-110 shadow-sm'
                            : 'bg-white/60 border-pink-100 hover:border-pink-300'
                        }`}
                        title={active ? 'Remove mood filter' : `Filter by ${m}`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tag pills */}
            {availableTags.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <TagIcon size={12} className="text-pink-400 flex-shrink-0 mr-0.5" />
                {availableTags.slice(0, 14).map(t => {
                  const active = selectedTag === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        const next = active ? '' : t;
                        setSelectedTag(next);
                        updateFilterParam('tag', next);
                      }}
                      className={`text-xs px-2.5 py-1 rounded-full transition-all border ${
                        active
                          ? 'bg-gradient-to-r from-pink-400 to-purple-400 text-white border-transparent font-semibold shadow-sm'
                          : 'bg-pink-50/80 text-pink-600 border-pink-100 hover:border-pink-300'
                      }`}
                    >
                      #{t}
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* Entries */}
        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="card p-5 animate-pulse">
                <div className="h-4 bg-pink-100 rounded w-1/3 mb-2" />
                <div className="h-3 bg-pink-50 rounded w-2/3" />
              </div>
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16"
          >
            <div className="text-6xl mb-4 animate-float inline-block">📖</div>
            <h3 className="text-xl font-semibold font-playfair text-purple-700 mb-2">
              {hasFilters ? 'No matching entries' : 'No entries yet'}
            </h3>
            <p className="text-purple-400 text-sm mb-4">
              {hasFilters
                ? 'Try clearing a filter or searching something else 💕'
                : 'Start writing your first diary entry! 🌸'}
            </p>
            {hasFilters && (
              <button onClick={handleClearAll} className="btn-secondary text-sm py-2 px-4">
                Reset Filters
              </button>
            )}
          </motion.div>
        ) : (
          <div className="space-y-3">
            {filteredEntries.map((entry, i) => (
              <motion.div
                key={entry._id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.3), ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ x: 6, transition: { duration: 0.18 } }}
                onClick={() => handleEntryClick(entry)}
                className={`card p-5 cursor-pointer border border-white/60 hover:border-pink-200
                            hover:shadow-glow transition-all duration-200 group
                            ${entry.mood ? `bg-gradient-to-r ${MOOD_BG[entry.mood] || 'from-white to-pink-50'} bg-opacity-40` : ''}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Calendar size={13} className="text-pink-400 flex-shrink-0" />
                      <span
                        className="text-purple-400 font-medium"
                        style={{ fontFamily: '"Caveat", cursive', fontSize: '1rem' }}
                      >
                        {format(parseISO(entry.date), 'EEEE, MMMM d, yyyy')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {entry.mood && <span className="text-lg">{entry.mood}</span>}
                      <h3 className="font-semibold font-playfair text-purple-800 truncate">
                        {entry.title || 'Untitled Entry'}
                      </h3>
                    </div>
                    {entry.tags?.length > 0 && (
                      <div className="flex gap-1.5 mt-2 flex-wrap">
                        {entry.tags.map(tag => (
                          <span
                            key={tag}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedTag(tag);
                              updateFilterParam('tag', tag);
                            }}
                            className="tag hover:bg-pink-200 transition-colors"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <ChevronRight size={18} className="text-pink-300 group-hover:text-pink-500 transition-colors flex-shrink-0 ml-3" />
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
