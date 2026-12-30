import { createContext, useContext, useState, useCallback, useRef } from 'react';
import { entriesAPI } from '../api';
import toast from 'react-hot-toast';

const DiaryContext = createContext(null);

const getLocalDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const DiaryProvider = ({ children }) => {
  const [entries, setEntries] = useState([]);
  const [entriesLoaded, setEntriesLoaded] = useState(false);
  const [currentEntry, setCurrentEntry] = useState(null);
  const [calendarDates, setCalendarDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateStr());
  const [loading, setLoading] = useState(false);
  const [entryLoading, setEntryLoading] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [paperStyle, setPaperStyleState] = useState(() => {
    try {
      return localStorage.getItem('kitty_paper_style') || 'plain';
    } catch {
      return 'plain';
    }
  });
  const latestDateReqRef = useRef(0);

  const setPaperStyle = useCallback((style) => {
    setPaperStyleState(style);
    try { localStorage.setItem('kitty_paper_style', style); } catch {}
  }, []);

  const toggleZenMode = useCallback(() => setZenMode(v => !v), []);

  const upsertLocalEntry = useCallback((saved) => {
    if (!saved) return;
    // Update calendar dates with latest mood
    setCalendarDates(prev => {
      const idx = prev.findIndex(e => e.date === saved.date);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = { date: saved.date, mood: saved.mood || '' };
        return next;
      }
      return [...prev, { date: saved.date, mood: saved.mood || '' }];
    });
    // Update entries summary list so Streak, On This Day, and All Entries stay fresh
    const summary = {
      _id: saved._id,
      date: saved.date,
      title: saved.title,
      mood: saved.mood,
      tags: saved.tags || [],
      createdAt: saved.createdAt,
      updatedAt: saved.updatedAt,
    };
    setEntries(prev => {
      const idx = prev.findIndex(e => e._id === saved._id || e.date === saved.date);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = summary;
        return next;
      }
      return [summary, ...prev].sort((a, b) => (a.date < b.date ? 1 : -1));
    });
  }, []);

  const fetchEntries = useCallback(async (params = {}) => {
    try {
      setLoading(true);
      const { data } = await entriesAPI.getAll(params);
      setEntries(data.entries || []);
      if (!params.search && !params.month && !params.year) {
        setEntriesLoaded(true);
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || err.friendlyMessage || 'Could not load entries.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchCalendarDates = useCallback(async (month, year) => {
    try {
      const { data } = await entriesAPI.getDates({ month, year });
      setCalendarDates(data.entries || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const fetchEntryByDate = useCallback(async (date) => {
    const reqId = ++latestDateReqRef.current;
    try {
      setEntryLoading(true);
      const { data } = await entriesAPI.getByDate(date);
      // Ignore stale responses if the user clicked another date rapidly
      if (reqId !== latestDateReqRef.current) return null;
      setCurrentEntry(data.entry);
      return data.entry;
    } catch (err) {
      if (reqId !== latestDateReqRef.current) return null;
      console.error(err);
      toast.error(err.response?.data?.message || err.friendlyMessage || 'Could not load entry.');
      return null;
    } finally {
      if (reqId === latestDateReqRef.current) {
        setEntryLoading(false);
      }
    }
  }, []);

  const saveEntry = useCallback(async (entryData) => {
    try {
      // Only treat currentEntry as existing when it matches the date being saved
      const matchesCurrent = currentEntry?._id && currentEntry.date === entryData.date;
      if (matchesCurrent) {
        const { data } = await entriesAPI.update(currentEntry._id, entryData);
        setCurrentEntry(data.entry);
        upsertLocalEntry(data.entry);
        return { success: true, entry: data.entry };
      } else {
        const { data } = await entriesAPI.create(entryData);
        setCurrentEntry(data.entry);
        upsertLocalEntry(data.entry);
        return { success: true, entry: data.entry };
      }
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.entryId) {
        const { data } = await entriesAPI.update(err.response.data.entryId, entryData);
        setCurrentEntry(data.entry);
        upsertLocalEntry(data.entry);
        return { success: true, entry: data.entry };
      }
      throw err;
    }
  }, [currentEntry, upsertLocalEntry]);

  const deleteEntry = useCallback(async (id) => {
    await entriesAPI.delete(id);
    const deletedDate = currentEntry?.date;
    setCurrentEntry(null);
    if (deletedDate) {
      setCalendarDates(prev => prev.filter(e => e.date !== deletedDate));
    }
    setEntries(prev => prev.filter(e => e._id !== id));
    toast.success('Entry deleted.');
  }, [currentEntry]);

  const searchEntries = useCallback(async (search) => {
    try {
      setLoading(true);
      const { data } = await entriesAPI.getAll({ search });
      setEntries(data.entries || []);
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || err.friendlyMessage || 'Search failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <DiaryContext.Provider value={{
      entries, entriesLoaded, currentEntry, calendarDates, selectedDate, loading, entryLoading,
      zenMode, setZenMode, toggleZenMode, commandOpen, setCommandOpen, paperStyle, setPaperStyle,
      setSelectedDate, fetchEntries, fetchCalendarDates, fetchEntryByDate,
      saveEntry, deleteEntry, searchEntries, setCurrentEntry
    }}>
      {children}
    </DiaryContext.Provider>
  );
};

export const useDiary = () => {
  const ctx = useContext(DiaryContext);
  if (!ctx) throw new Error('useDiary must be used within DiaryProvider');
  return ctx;
};
