import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import {
  Save, Trash2, ChevronDown, Sparkles, Calendar,
  Maximize2, Minimize2, Tag, X, Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDiary } from '../../context/DiaryContext';
import RichTextEditor from '../../components/editor/RichTextEditor';
import { OnThisDay } from '../../components/diary/DiaryFeatures';
import toast from 'react-hot-toast';

const FONTS = [
  { label: 'Nunito', value: 'Nunito, sans-serif' },
  { label: 'Playfair Display', value: '"Playfair Display", serif' },
  { label: 'Dancing Script', value: '"Dancing Script", cursive' },
  { label: 'Lato', value: 'Lato, sans-serif' },
  { label: 'Poppins', value: 'Poppins, sans-serif' },
  { label: 'Merriweather', value: 'Merriweather, serif' },
  { label: 'Pacifico', value: 'Pacifico, cursive' },
  { label: 'Quicksand', value: 'Quicksand, sans-serif' },
  { label: 'Comic Sans MS', value: '"Comic Sans MS", "Comic Sans", cursive' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'Caveat', value: 'Caveat, cursive' },
  { label: 'Indie Flower', value: '"Indie Flower", cursive' },
];

const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48];

const MOODS_PRIMARY = ['😊', '😢', '😍', '😤', '😴', '🥳', '😰', '🤔', '😌', '🥺'];

const MOODS_EXTRA = [
  // ── Faces ──────────────────────────────────────
  '😂', '🤣', '😅', '😆', '🥰', '😇', '🤩', '🥲',
  '😑', '😒', '🙄', '😬', '😔', '😪', '🤧', '🥵',
  '🥶', '😱', '🤯', '🤫', '🤭', '🫡', '😎', '🤓',
  '😏', '🙃', '🫠', '🤡', '👻', '🫶', '💪', '🥹',
  // ── Hearts ─────────────────────────────────────
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
  '🤎', '💕', '💞', '💓', '💗', '💖', '💘', '💝',
  '💟', '❣️', '💔', '❤️‍🔥', '❤️‍🩹', '💌', '💋', '🫀',
];

const ALL_MOODS = [...MOODS_PRIMARY, ...MOODS_EXTRA];

const MOOD_LABELS = {
  // Primary
  '😊': 'Happy',        '😢': 'Sad',           '😍': 'In Love',      '😤': 'Angry',
  '😴': 'Sleepy',       '🥳': 'Excited',       '😰': 'Anxious',      '🤔': 'Thoughtful',
  '😌': 'Calm',         '🥺': 'Emotional',
  // Faces extra
  '😂': 'Laughing',     '🤣': 'ROFL',          '😅': 'Relieved',     '😆': 'Grinning',
  '🥰': 'Loved',        '😇': 'Innocent',      '🤩': 'Starstruck',   '🥲': 'Touched',
  '😑': 'Expressionless','😒': 'Unamused',     '🙄': 'Eye-roll',     '😬': 'Grimacing',
  '😔': 'Pensive',      '😪': 'Drowsy',        '🤧': 'Sneezing',     '🥵': 'Hot',
  '🥶': 'Cold',         '😱': 'Shocked',       '🤯': 'Mind-blown',   '🤫': 'Shushing',
  '🤭': 'Oops',         '🫡': 'Saluting',      '😎': 'Cool',         '🤓': 'Nerdy',
  '😏': 'Smirking',     '🙃': 'Upside-down',   '🫠': 'Melting',      '🤡': 'Clown',
  '👻': 'Spooked',      '🫶': 'Heart Hands',   '💪': 'Strong',       '🥹': 'Grateful',
  // Hearts
  '❤️':    'Red Heart',      '🧡': 'Orange Heart',  '💛': 'Yellow Heart',
  '💚':    'Green Heart',    '💙': 'Blue Heart',    '💜': 'Purple Heart',
  '🖤':    'Black Heart',    '🤍': 'White Heart',   '🤎': 'Brown Heart',
  '💕':    'Two Hearts',     '💞': 'Revolving Hearts','💓': 'Beating Heart',
  '💗':    'Growing Heart',  '💖': 'Sparkling Heart','💘': 'Heart with Arrow',
  '💝':    'Heart with Ribbon','💟': 'Heart Decoration','❣️': 'Heart Exclamation',
  '💔':    'Broken Heart',   '❤️‍🔥': 'Heart on Fire', '❤️‍🩹': 'Healing Heart',
  '💌':    'Love Letter',    '💋': 'Kiss',           '🫀': 'Anatomical Heart',
};

export default function DiaryPage() {
  const { user } = useAuth();
  const { selectedDate, currentEntry, entryLoading, fetchEntryByDate, saveEntry, deleteEntry,
          entries, entriesLoaded, fetchEntries, zenMode, setZenMode, toggleZenMode,
          paperStyle, setPaperStyle } = useDiary();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('');
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [editor, setEditor] = useState(null);
  const [showMoreMoods, setShowMoreMoods] = useState(false);
  const autoSaveRef = useRef(null);
  const savingRef = useRef(false);
  const loadedDateRef = useRef(null);

  const isDark = user?.preferences?.theme === 'dark';

  // Existing tags across all entries for quick 1-click reuse
  const suggestedTags = useMemo(() => {
    const counts = new Map();
    for (const e of entries || []) {
      for (const t of e.tags || []) {
        if (t && !tags.includes(t)) counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([t]) => t);
  }, [entries, tags]);

  // Fetch entry for selectedDate on mount / refresh if not already loaded for that date
  useEffect(() => {
    if (!selectedDate) return;
    if (currentEntry?.date === selectedDate) {
      loadedDateRef.current = selectedDate;
      return;
    }
    if (loadedDateRef.current === selectedDate) return;
    loadedDateRef.current = selectedDate;
    fetchEntryByDate(selectedDate);
  }, [selectedDate, currentEntry?.date, fetchEntryByDate]);

  // Load entry fields when selectedDate or currentEntry changes
  useEffect(() => {
    if (currentEntry && currentEntry.date === selectedDate) {
      setTitle(currentEntry.title || '');
      setContent(currentEntry.content || '');
      setMood(currentEntry.mood || '');
      setTags(Array.isArray(currentEntry.tags) ? currentEntry.tags : []);
    } else if (!entryLoading) {
      setTitle('');
      setContent('');
      setMood('');
      setTags([]);
    }
    setTagInput('');
    setIsDirty(false);
  }, [currentEntry, selectedDate, entryLoading]);

  // Fetch all entries once on mount (needed for OnThisDay, Streak, & tag suggestions)
  useEffect(() => {
    if (!entriesLoaded) fetchEntries();
  }, [entriesLoaded, fetchEntries]);

  const handleSave = useCallback(async (isAutoSave = false) => {
    if (!selectedDate || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await saveEntry({ date: selectedDate, title, content, mood, tags });
      setIsDirty(false);
      if (!isAutoSave) toast.success('Entry saved! 💖');
      else toast.success('Auto-saved ✨', { duration: 1500, icon: '💾' });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.friendlyMessage ||
        'Failed to save entry. Please try again.';
      toast.error(msg, { duration: 4000 });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [selectedDate, title, content, mood, tags, saveEntry]);

  // Auto-save logic (every 30 seconds when dirty and non-empty or editing existing entry)
  useEffect(() => {
    if (!isDirty) return;
    const hasContent =
      title.trim().length > 0 ||
      mood.length > 0 ||
      tags.length > 0 ||
      content.replace(/<[^>]+>/g, '').trim().length > 0 ||
      content.includes('<img');
    if (!hasContent && !currentEntry?._id) return;

    autoSaveRef.current = setTimeout(() => {
      handleSave(true);
    }, 30000);
    return () => clearTimeout(autoSaveRef.current);
  }, [isDirty, content, title, mood, tags, currentEntry?._id, handleSave]);

  // Keyboard shortcuts: Ctrl+S / Cmd+S to save, Esc to exit Zen Focus Mode
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave(false);
      } else if (e.key === 'Escape' && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, zenMode, setZenMode]);

  const markDirty = useCallback(() => setIsDirty(true), []);

  const addTag = useCallback((raw) => {
    const clean = String(raw || '').trim().replace(/^#+/, '').toLowerCase().slice(0, 24);
    if (!clean) return;
    setTags(prev => {
      if (prev.includes(clean) || prev.length >= 15) return prev;
      setIsDirty(true);
      return [...prev, clean];
    });
    setTagInput('');
  }, []);

  const removeTag = useCallback((t) => {
    setTags(prev => prev.filter(x => x !== t));
    setIsDirty(true);
  }, []);

  const handleMoodSelect = useCallback((m) => {
    const next = mood === m ? '' : m;
    setMood(next);
    // Insert the emoji at the cursor in the editor
    if (editor && next) {
      editor.chain().focus().insertContent(next + ' ').run();
    }
    setIsDirty(true);
  }, [mood, editor]);

  const handleDelete = async () => {
    if (!currentEntry?._id) return;
    if (!confirm('Delete this diary entry forever? 🥺')) return;
    try {
      await deleteEntry(currentEntry._id);
    } catch (err) {
      toast.error(err.response?.data?.message || err.friendlyMessage || 'Failed to delete entry.');
    }
  };

  const wordCount = content
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const displayDate = selectedDate
    ? format(parseISO(selectedDate), 'EEEE, MMMM d, yyyy')
    : format(new Date(), 'EEEE, MMMM d, yyyy');

  const greetingEmoji = () => {
    const h = new Date().getHours();
    if (h < 6) return '🌙';
    if (h < 12) return '🌸';
    if (h < 17) return '☀️';
    if (h < 21) return '🌅';
    return '⭐';
  };

  return (
    <div className="min-h-screen p-4 lg:p-6 transition-all duration-300">
      <div className={`mx-auto transition-all duration-300 ${zenMode ? 'max-w-3xl pt-2' : 'max-w-4xl'}`}>
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6"
        >
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="flex items-center gap-2 text-purple-400 text-sm mb-1">
                <Calendar size={14} />
                <span>{displayDate}</span>
                {isDirty && (
                  <span className="text-xs text-amber-400 animate-pulse">● unsaved</span>
                )}
              </div>
              <h1 className="text-2xl font-bold font-playfair text-purple-800">
                {zenMode ? '🌿 Focus Mode' : `${greetingEmoji()} ${currentEntry ? 'Edit Entry' : 'New Entry'}`}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <motion.button
                id="zen-mode-btn"
                type="button"
                onClick={toggleZenMode}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                title={zenMode ? 'Exit Focus Mode (Esc)' : 'Enter Focus Mode'}
                className={`btn-ghost flex items-center gap-1.5 text-sm ${zenMode ? 'bg-pink-100/70 text-pink-600' : ''}`}
              >
                {zenMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                <span className="hidden sm:inline">{zenMode ? 'Exit Zen' : 'Zen'}</span>
              </motion.button>
              {!zenMode && currentEntry?._id && (
                <motion.button
                  id="delete-entry-btn"
                  onClick={handleDelete}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="btn-ghost text-rose-400 hover:bg-rose-50 flex items-center gap-1.5"
                >
                  <Trash2 size={15} />
                  <span className="hidden sm:inline">Delete</span>
                </motion.button>
              )}
              <motion.button
                id="save-entry-btn"
                onClick={() => handleSave(false)}
                disabled={saving}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="btn-primary flex items-center gap-2"
              >
                {saving ? (
                  <span className="animate-pulse">Saving...</span>
                ) : (
                  <>
                    <Save size={15} />
                    Save Entry
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* On This Day — user's own memories (hidden in Zen mode) */}
        {!zenMode && <OnThisDay entries={entries} />}

        {/* Editor Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="card p-6 space-y-5"
        >
          {/* Title */}
          <input
            id="entry-title"
            type="text"
            placeholder="Give today a title... ✨"
            value={title}
            onChange={e => { setTitle(e.target.value); markDirty(); }}
            className="w-full text-xl font-semibold font-playfair bg-transparent border-b-2 border-pink-100
                       focus:border-pink-300 outline-none py-2 text-purple-800 placeholder-pink-200
                       transition-colors"
          />

          {/* Toolbar Row: Font + Size + Mood */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="grid grid-cols-2 sm:flex items-center gap-3 w-full sm:w-auto">
              {/* Font Selector */}
              <div className="relative">
                <label className="text-xs text-purple-500 mb-1 block">Font</label>
                <div className="relative">
                  <select
                    id="font-selector"
                    value={editor?.getAttributes('textStyle').fontFamily || ''}
                    onChange={e => {
                      if (editor) editor.chain().focus().setFontFamily(e.target.value).run();
                      markDirty();
                    }}
                    className="appearance-none w-full pl-3 pr-8 py-2 text-sm bg-white/60 border border-pink-200
                               rounded-xl text-purple-700 focus:outline-none focus:ring-2 focus:ring-pink-200
                               cursor-pointer"
                  >
                    <option value="">Default</option>
                    {FONTS.map(f => (
                      <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-pink-400 pointer-events-none" />
                </div>
              </div>

              {/* Font Size */}
              <div className="relative">
                <label className="text-xs text-purple-500 mb-1 block">Size</label>
                <div className="relative">
                  <select
                    id="font-size-selector"
                    value={editor?.getAttributes('textStyle').fontSize?.replace('px', '') || ''}
                    onChange={e => {
                      if (editor) editor.chain().focus().setFontSize(`${e.target.value}px`).run();
                      markDirty();
                    }}
                    className="appearance-none w-full pl-3 pr-8 py-2 text-sm bg-white/60 border border-pink-200
                               rounded-xl text-purple-700 focus:outline-none focus:ring-2 focus:ring-pink-200
                               cursor-pointer"
                  >
                    <option value="">Default</option>
                    {FONT_SIZES.map(s => (
                      <option key={s} value={s}>{s}px</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-pink-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Mood */}
            <div className="w-full sm:flex-1 overflow-hidden">
              <label className={`text-xs mb-1 flex items-center gap-2 ${isDark ? 'text-purple-300' : 'text-purple-500'}`}>
                Mood
                {mood && <span className="text-pink-400 font-semibold">— {MOOD_LABELS[mood]}</span>}
              </label>

              {/* Primary row */}
              <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar py-1 px-1 w-full">
                {MOODS_PRIMARY.map(m => (
                  <button
                    key={m} type="button" id={`mood-${m}`}
                    onClick={() => handleMoodSelect(m)}
                    className={`mood-btn flex-shrink-0 ${mood === m ? 'selected' : ''}`}
                    title={MOOD_LABELS[m]}
                  >
                    {m}
                  </button>
                ))}

                {/* Toggle more button */}
                <button
                  type="button"
                  onClick={() => setShowMoreMoods(v => !v)}
                  title={showMoreMoods ? 'Show less' : 'More emojis'}
                  className={`flex-shrink-0 p-1.5 rounded-xl transition-all duration-200 ml-1
                    ${ isDark
                      ? 'bg-white/10 text-purple-300 hover:bg-white/20'
                      : 'bg-pink-50 text-pink-400 hover:bg-pink-100'
                    }`}
                >
                  <ChevronDown
                    size={16}
                    className={`transition-transform duration-300 ${showMoreMoods ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>

              {/* Expanded emoji grid */}
              <AnimatePresence initial={false}>
                {showMoreMoods && (
                  <motion.div
                    key="more-moods"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden"
                  >
                    <div className={`mt-1 p-3 rounded-xl space-y-3
                      ${ isDark ? 'bg-white/5 border border-white/10' : 'bg-pink-50/80 border border-pink-100' }`}
                    >
                      {/* Expressions */}
                      <div>
                        <p className={`text-xs font-semibold mb-1.5 px-1 ${isDark ? 'text-purple-300' : 'text-purple-400'}`}>
                          😄 Expressions
                        </p>
                        <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                          {MOODS_EXTRA.filter(m => !['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💕','💞','💓','💗','💖','💘','💝','💟','❣️','💔','❤️‍🔥','❤️‍🩹','💌','💋','🫀'].includes(m)).map(m => (
                            <button
                              key={m} type="button"
                              onClick={() => { handleMoodSelect(m); setShowMoreMoods(false); }}
                              className={`mood-btn text-xl p-1.5 ${mood === m ? 'selected' : ''}`}
                              title={MOOD_LABELS[m] || m}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Hearts divider */}
                      <div className={`border-t ${isDark ? 'border-white/10' : 'border-pink-200'}`} />

                      {/* Hearts */}
                      <div>
                        <p className={`text-xs font-semibold mb-1.5 px-1 ${isDark ? 'text-pink-300' : 'text-pink-500'}`}>
                          💕 Hearts
                        </p>
                        <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                          {['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💕','💞','💓','💗','💖','💘','💝','💟','❣️','💔','❤️‍🔥','❤️‍🩹','💌','💋','🫀'].map(m => (
                            <button
                              key={m} type="button"
                              onClick={() => { handleMoodSelect(m); setShowMoreMoods(false); }}
                              className={`mood-btn text-xl p-1.5 ${mood === m ? 'selected' : ''}`}
                              title={MOOD_LABELS[m] || m}
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Rich Text Editor */}
          <RichTextEditor
            content={content}
            onChange={(html) => { setContent(html); markDirty(); }}
            onEditorReady={setEditor}
            paperStyle={paperStyle}
          />

          {/* Tags row */}
          {!zenMode && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Tag size={13} className="text-pink-400 flex-shrink-0" />
              {tags.map(t => (
                <span
                  key={t}
                  className="tag flex items-center gap-1 pr-1.5"
                >
                  #{t}
                  <button
                    type="button"
                    onClick={() => removeTag(t)}
                    className="hover:text-rose-500 transition-colors"
                    aria-label={`Remove tag ${t}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addTag(tagInput);
                }}
                className="inline-flex items-center gap-1"
              >
                <input
                  id="entry-tag-input"
                  type="text"
                  value={tagInput}
                  onChange={e => {
                    const v = e.target.value;
                    if (v.includes(',')) {
                      v.split(',').forEach(part => addTag(part));
                    } else {
                      setTagInput(v);
                    }
                  }}
                  onBlur={() => { if (tagInput.trim()) addTag(tagInput); }}
                  placeholder={tags.length === 0 ? 'Add tags (travel, friends)...' : 'Add tag...'}
                  maxLength={24}
                  className="text-xs px-2.5 py-1 rounded-full bg-white/50 border border-pink-100
                             focus:border-pink-300 focus:outline-none text-purple-700 placeholder-pink-300 w-40"
                />
              </form>
              {suggestedTags.length > 0 && tags.length < 15 && (
                <div className="flex items-center gap-1 flex-wrap">
                  {suggestedTags.slice(0, 4).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => addTag(t)}
                      className="text-[11px] px-2 py-0.5 rounded-full border border-dashed border-pink-200
                                 text-purple-400 hover:text-pink-500 hover:border-pink-400 transition-colors flex items-center gap-0.5"
                    >
                      <Plus size={9} />{t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer hints + Paper Texture picker */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-purple-300">
            <div className="flex items-center gap-3 flex-wrap">
              <span>
                {entryLoading
                  ? 'Loading entry...'
                  : currentEntry?.updatedAt
                    ? `Last saved: ${format(parseISO(currentEntry.updatedAt), 'h:mm a')}`
                    : 'Not saved yet'}
              </span>
              {wordCount > 0 && (
                <span>· {wordCount} {wordCount === 1 ? 'word' : 'words'}</span>
              )}
              <div className="inline-flex items-center gap-1 ml-1">
                {[
                  { id: 'plain', label: 'Plain' },
                  { id: 'lined', label: 'Lined' },
                  { id: 'dots', label: 'Dots' },
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaperStyle(p.id)}
                    className={`px-2 py-0.5 rounded-full text-[11px] transition-all border ${
                      paperStyle === p.id
                        ? 'bg-pink-100 text-pink-600 border-pink-300 font-semibold'
                        : 'border-transparent hover:bg-pink-50/70 text-purple-400'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <span className="flex items-center gap-1">
              <Sparkles size={11} />
              {zenMode ? 'Press Esc to exit Zen · Ctrl/⌘+S' : 'Auto-saves every 30s · Ctrl/⌘+S'}
            </span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
