import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import {
  Flame, Trophy, BookOpen, PenLine, Camera, Sparkles, Tag as TagIcon, CalendarDays,
} from 'lucide-react';
import { entriesAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useDiary } from '../../context/DiaryContext';
import toast from 'react-hot-toast';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const getLocalTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function buildYearWeeks(year) {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  const weeks = [];
  let week = new Array(start.getUTCDay()).fill(null);
  const monthMarkers = [];

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const dayOfMonth = d.getUTCDate();
    if (dayOfMonth === 1) {
      monthMarkers.push({ month: d.getUTCMonth(), weekIndex: weeks.length });
    }
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
    week.push(iso);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return { weeks, monthMarkers };
}

function cellColor(entry, isDark) {
  if (!entry) return isDark ? 'rgba(255,255,255,0.06)' : 'rgba(244,114,182,0.09)';
  const w = entry.wordCount || 0;
  if (w >= 250) return isDark ? '#d946ef' : '#a855f7';
  if (w >= 120) return isDark ? '#c084fc' : '#c084fc';
  if (w >= 40) return isDark ? '#f472b6' : '#f472b6';
  return isDark ? '#f9a8d4' : '#fbcfe8';
}

export default function InsightsPage() {
  const { user } = useAuth();
  const { setSelectedDate, fetchEntryByDate } = useDiary();
  const navigate = useNavigate();
  const isDark = user?.preferences?.theme === 'dark';

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [hovered, setHovered] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const { data } = await entriesAPI.getStats({ today: getLocalTodayStr() });
        if (!active) return;
        setStats(data.stats);
        if (data.stats?.years?.length && !data.stats.years.includes(selectedYear)) {
          setSelectedYear(data.stats.years[0]);
        }
      } catch (err) {
        if (!active) return;
        toast.error(err.response?.data?.message || err.friendlyMessage || 'Could not load insights.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const heatmapMap = useMemo(() => {
    const map = new Map();
    if (stats?.heatmap) {
      for (const item of stats.heatmap) map.set(item.date, item);
    }
    return map;
  }, [stats]);

  const { weeks, monthMarkers } = useMemo(() => buildYearWeeks(selectedYear), [selectedYear]);

  const yearEntriesCount = useMemo(() => {
    if (!stats?.heatmap) return 0;
    const prefix = `${selectedYear}-`;
    return stats.heatmap.filter(h => h.date.startsWith(prefix)).length;
  }, [stats, selectedYear]);

  const maxMood = useMemo(
    () => Math.max(1, ...(stats?.moodCounts?.map(m => m.count) || [1])),
    [stats]
  );

  const maxDow = useMemo(
    () => Math.max(1, ...(stats?.dayOfWeekCounts || [1])),
    [stats]
  );

  const handleDayOpen = (dateStr) => {
    if (!dateStr) return;
    setSelectedDate(dateStr);
    fetchEntryByDate(dateStr);
    navigate('/diary');
  };

  const statCards = stats
    ? [
        { label: 'Total Entries', value: stats.totalEntries, icon: BookOpen, tint: 'from-pink-400 to-rose-400' },
        { label: 'Current Streak', value: `${stats.currentStreak}d`, icon: Flame, tint: 'from-orange-400 to-pink-400' },
        { label: 'Longest Streak', value: `${stats.longestStreak}d`, icon: Trophy, tint: 'from-amber-400 to-purple-400' },
        { label: 'Words Written', value: stats.totalWords.toLocaleString(), icon: PenLine, tint: 'from-purple-400 to-indigo-400' },
        { label: 'Photos Saved', value: stats.totalPhotos, icon: Camera, tint: 'from-fuchsia-400 to-pink-400' },
      ]
    : [];

  return (
    <div className="min-h-screen p-4 lg:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold font-playfair text-purple-800 flex items-center gap-2">
            <Sparkles size={22} className="text-pink-400" />
            Insights & Year in Pixels
          </h1>
          <p className="text-purple-400 text-sm mt-0.5" style={{ fontFamily: '"Caveat", cursive', fontSize: '1.05rem' }}>
            A gentle look back at your story ✨
          </p>
        </motion.div>

        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="card p-4 h-24 animate-pulse" />
              ))}
            </div>
            <div className="card p-6 h-52 animate-pulse" />
          </div>
        ) : !stats || stats.totalEntries === 0 ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card p-12 text-center">
            <div className="text-5xl mb-3">📊</div>
            <h2 className="text-xl font-semibold font-playfair text-purple-800 mb-2">
              Your insights will bloom here
            </h2>
            <p className="text-purple-400 text-sm mb-5">
              Write your first diary entry to unlock your heatmap, streaks, and mood breakdown.
            </p>
            <button onClick={() => navigate('/diary')} className="btn-primary">
              Start Writing 💖
            </button>
          </motion.div>
        ) : (
          <>
            {/* KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {statCards.map((c, i) => {
                const Icon = c.icon;
                return (
                  <motion.div
                    key={c.label}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="card p-4 flex flex-col justify-between"
                  >
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${c.tint} flex items-center justify-center text-white shadow-sm mb-3`}>
                      <Icon size={17} />
                    </div>
                    <div>
                      <p className="text-2xl font-bold font-playfair text-purple-800 leading-none">
                        {c.value}
                      </p>
                      <p className="text-xs text-purple-400 mt-1">{c.label}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Year in Pixels / Contribution Heatmap */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="card p-5 sm:p-6"
            >
              <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                <div>
                  <h2 className="text-lg font-semibold font-playfair text-purple-800 flex items-center gap-2">
                    <CalendarDays size={18} className="text-pink-400" />
                    {selectedYear} Writing Heatmap
                  </h2>
                  <p className="text-xs text-purple-400 mt-0.5">
                    {yearEntriesCount} {yearEntriesCount === 1 ? 'day' : 'days'} captured in {selectedYear} · click any square to open that day
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(stats.years || [selectedYear]).map(yr => (
                    <button
                      key={yr}
                      onClick={() => setSelectedYear(yr)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                        selectedYear === yr
                          ? 'bg-gradient-to-r from-pink-400 to-purple-400 text-white shadow-sm'
                          : isDark
                            ? 'bg-white/10 text-purple-200 hover:bg-white/20'
                            : 'bg-pink-50 text-purple-600 hover:bg-pink-100'
                      }`}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Grid */}
              <div className="overflow-x-auto pb-2 hide-scrollbar">
                <div className="inline-block min-w-max">
                  {/* Month Labels */}
                  <div className="flex mb-1.5 pl-8 relative h-4">
                    {monthMarkers.map(m => (
                      <span
                        key={`${m.month}-${m.weekIndex}`}
                        className="text-[10px] text-purple-400 absolute"
                        style={{ left: `${32 + m.weekIndex * 15}px` }}
                      >
                        {MONTHS[m.month]}
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    {/* Day labels */}
                    <div className="grid grid-rows-7 gap-[3px] pr-1 text-[10px] text-purple-400 w-6">
                      {['', 'M', '', 'W', '', 'F', ''].map((d, i) => (
                        <span key={i} className="leading-[12px] h-[12px] flex items-center">{d}</span>
                      ))}
                    </div>

                    {/* Weeks */}
                    <div className="flex gap-[3px]">
                      {weeks.map((week, wi) => (
                        <div key={wi} className="grid grid-rows-7 gap-[3px]">
                          {week.map((dateStr, di) => {
                            if (!dateStr) {
                              return <div key={di} className="w-[12px] h-[12px]" />;
                            }
                            const item = heatmapMap.get(dateStr);
                            return (
                              <button
                                key={dateStr}
                                type="button"
                                onClick={() => handleDayOpen(dateStr)}
                                onMouseEnter={() => setHovered({ dateStr, item })}
                                onMouseLeave={() => setHovered(null)}
                                aria-label={dateStr}
                                className="w-[12px] h-[12px] rounded-[3px] transition-transform duration-100 hover:scale-125 focus:outline-none focus:ring-1 focus:ring-pink-400"
                                style={{ background: cellColor(item, isDark) }}
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Hover status + Legend */}
              <div className="flex items-center justify-between flex-wrap gap-3 mt-3 pt-3 border-t border-pink-100/70 text-xs text-purple-400">
                <div className="min-h-[18px]">
                  {hovered ? (
                    <span className="font-medium text-purple-600">
                      {format(parseISO(hovered.dateStr), 'EEE, MMM d, yyyy')}
                      {hovered.item
                        ? ` · ${hovered.item.mood || '📝'} ${hovered.item.wordCount} words`
                        : ' · No entry yet (click to write)'}
                    </span>
                  ) : (
                    <span>Hover a square to preview that day</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span>Less</span>
                  {[null, { wordCount: 10 }, { wordCount: 60 }, { wordCount: 150 }, { wordCount: 300 }].map((lvl, idx) => (
                    <span
                      key={idx}
                      className="w-[11px] h-[11px] rounded-[3px] inline-block"
                      style={{ background: cellColor(lvl, isDark) }}
                    />
                  ))}
                  <span>More</span>
                </div>
              </div>
            </motion.div>

            {/* Bottom Grid: Mood Breakdown + Writing Rhythm */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Mood Breakdown */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22 }}
                className="card p-5 sm:p-6"
              >
                <h2 className="text-lg font-semibold font-playfair text-purple-800 mb-4">
                  💖 Mood Breakdown
                </h2>
                {stats.moodCounts.length === 0 ? (
                  <p className="text-sm text-purple-400">Pick a mood on your entries to see trends here.</p>
                ) : (
                  <div className="space-y-3">
                    {stats.moodCounts.slice(0, 8).map((m, i) => {
                      const pct = Math.round((m.count / stats.totalEntries) * 100);
                      const width = Math.max(8, Math.round((m.count / maxMood) * 100));
                      return (
                        <button
                          key={m.mood}
                          type="button"
                          onClick={() => navigate(`/entries?mood=${encodeURIComponent(m.mood)}`)}
                          className="w-full text-left group"
                          title="Filter entries by this mood"
                        >
                          <div className="flex items-center justify-between text-sm mb-1">
                            <span className="flex items-center gap-2 font-medium text-purple-700 group-hover:text-pink-500 transition-colors">
                              <span className="text-lg leading-none">{m.mood}</span>
                              <span>{m.count} {m.count === 1 ? 'entry' : 'entries'}</span>
                            </span>
                            <span className="text-xs text-purple-400">{pct}%</span>
                          </div>
                          <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-pink-50'}`}>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${width}%` }}
                              transition={{ duration: 0.6, delay: 0.1 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                              className="h-full rounded-full bg-gradient-to-r from-pink-400 to-purple-400 group-hover:from-pink-500 group-hover:to-purple-500"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>

              {/* Writing Rhythm */}
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28 }}
                className="card p-5 sm:p-6 flex flex-col"
              >
                <h2 className="text-lg font-semibold font-playfair text-purple-800 mb-4">
                  📅 Writing Rhythm
                </h2>
                <div className="flex items-end justify-between gap-2 flex-1 min-h-[160px] pt-4">
                  {stats.dayOfWeekCounts.map((count, i) => {
                    const hPct = count === 0 ? 6 : Math.max(14, Math.round((count / maxDow) * 100));
                    const isTop = count > 0 && count === maxDow;
                    return (
                      <div key={WEEKDAYS[i]} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                        <span className="text-[11px] font-semibold text-purple-500">{count}</span>
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${hPct}%` }}
                          transition={{ duration: 0.55, delay: 0.1 + i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                          className={`w-full max-w-[36px] rounded-t-xl ${
                            count === 0
                              ? isDark ? 'bg-white/10' : 'bg-pink-100/60'
                              : isTop
                                ? 'bg-gradient-to-t from-pink-500 to-purple-400 shadow-glow'
                                : 'bg-gradient-to-t from-pink-300 to-purple-300'
                          }`}
                        />
                        <span className="text-xs text-purple-400">{WEEKDAYS[i]}</span>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            </div>

            {/* Top Tags */}
            {stats.tagCounts.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.34 }}
                className="card p-5 sm:p-6"
              >
                <h2 className="text-lg font-semibold font-playfair text-purple-800 mb-3 flex items-center gap-2">
                  <TagIcon size={17} className="text-pink-400" />
                  Your Tags
                </h2>
                <div className="flex flex-wrap gap-2">
                  {stats.tagCounts.map(t => (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => navigate(`/entries?tag=${encodeURIComponent(t.tag)}`)}
                      className="tag hover:scale-105 hover:bg-pink-200 transition-all flex items-center gap-1.5 py-1.5 px-3"
                    >
                      <span>#{t.tag}</span>
                      <span className="opacity-65 text-[10px]">{t.count}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
