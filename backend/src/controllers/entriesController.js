const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const DiaryEntry = require('../models/DiaryEntry');

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeTags = (tags) => {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim().replace(/^#+/, '').toLowerCase().slice(0, 24);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= 15) break;
    }
  }
  return out;
};

const countWordsFromHtml = (html) => {
  if (!html || typeof html !== 'string') return 0;
  const text = html.replace(/<img[^>]*>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
};

const countPhotosFromHtml = (html) => {
  if (!html || typeof html !== 'string') return 0;
  const matches = html.match(/<img\b/gi);
  return matches ? matches.length : 0;
};

const shiftDateStr = (dateStr, deltaDays) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

const handleEntryError = (res, error, context) => {
  console.error(`${context}:`, error);

  if (error.code === 11000) {
    return res.status(409).json({ success: false, message: 'Entry already exists for this date.' });
  }
  if (error.code === 10334 || /document is larger than|BSONObj size/i.test(error.message || '')) {
    return res.status(413).json({
      success: false,
      message: 'This entry is too large (probably too many big photos). Try removing a photo.',
    });
  }
  if (error.name === 'ValidationError') {
    const msg = Object.values(error.errors || {})[0]?.message || 'Validation failed.';
    return res.status(400).json({ success: false, message: msg });
  }
  if (error.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid entry ID.' });
  }
  return res.status(500).json({ success: false, message: 'Server error. Please try again.' });
};

// @desc    Get all entries for current user
// @route   GET /api/entries
// @access  Private
const getEntries = async (req, res) => {
  try {
    const { month, year, search, mood, tag, includeContent } = req.query;
    let query = { userId: req.user.id };

    // Filter by month/year
    if (month && year) {
      const monthPadded = String(month).padStart(2, '0');
      query.date = { $regex: `^${escapeRegex(year)}-${escapeRegex(monthPadded)}` };
    } else if (year) {
      query.date = { $regex: `^${escapeRegex(year)}` };
    }

    // Filter by mood
    if (mood && String(mood).trim()) {
      query.mood = String(mood).trim();
    }

    // Filter by tag
    if (tag && String(tag).trim()) {
      query.tags = String(tag).trim().replace(/^#+/, '').toLowerCase();
    }

    // Search by title, content, or tags (escape special regex chars so '(' or '[' never 500s)
    if (search && String(search).trim()) {
      const safeSearch = escapeRegex(String(search).trim());
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { content: { $regex: safeSearch, $options: 'i' } },
        { tags: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const projection =
      includeContent === 'true'
        ? 'date title content mood tags createdAt updatedAt'
        : 'date title mood tags createdAt updatedAt';

    const entries = await DiaryEntry.find(query)
      .sort({ date: -1 })
      .select(projection);

    res.json({ success: true, count: entries.length, entries });
  } catch (error) {
    return handleEntryError(res, error, 'Get entries error');
  }
};

// @desc    Get single entry by ID
// @route   GET /api/entries/:id
// @access  Private
const getEntry = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid entry ID.' });
    }

    const entry = await DiaryEntry.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!entry) {
      return res.status(404).json({ success: false, message: 'Entry not found.' });
    }

    res.json({ success: true, entry });
  } catch (error) {
    return handleEntryError(res, error, 'Get entry error');
  }
};

// @desc    Get entry by date
// @route   GET /api/entries/date/:date
// @access  Private
const getEntryByDate = async (req, res) => {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.date)) {
      return res.status(400).json({ success: false, message: 'Date must be in YYYY-MM-DD format.' });
    }

    const entry = await DiaryEntry.findOne({
      date: req.params.date,
      userId: req.user.id,
    });

    res.json({ success: true, entry: entry || null });
  } catch (error) {
    return handleEntryError(res, error, 'Get entry by date error');
  }
};

// @desc    Create a new diary entry
// @route   POST /api/entries
// @access  Private
const createEntry = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: errors.array()[0]?.msg || 'Invalid entry data.',
      errors: errors.array(),
    });
  }

  try {
    const { date, title, content, mood, tags, fontFamily, fontSize, backgroundStyle } = req.body;

    // Check for existing entry on same date
    const existing = await DiaryEntry.findOne({ date, userId: req.user.id });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An entry already exists for this date. Use PUT to update it.',
        entryId: existing._id,
      });
    }

    const entry = await DiaryEntry.create({
      userId: req.user.id,
      date,
      title: typeof title === 'string' ? title.slice(0, 200) : '',
      content: typeof content === 'string' ? content : '',
      mood: typeof mood === 'string' ? mood : '',
      tags: normalizeTags(tags),
      fontFamily: typeof fontFamily === 'string' ? fontFamily : '',
      fontSize: Number.isFinite(Number(fontSize)) ? Number(fontSize) : 16,
      backgroundStyle: typeof backgroundStyle === 'string' ? backgroundStyle : '',
    });

    res.status(201).json({ success: true, message: 'Entry saved! 💖', entry });
  } catch (error) {
    return handleEntryError(res, error, 'Create entry error');
  }
};

// @desc    Update a diary entry
// @route   PUT /api/entries/:id
// @access  Private
const updateEntry = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid entry ID.' });
    }

    const entry = await DiaryEntry.findOne({ _id: req.params.id, userId: req.user.id });

    if (!entry) {
      return res.status(404).json({ success: false, message: 'Entry not found.' });
    }

    const { title, content, mood, tags, fontFamily, fontSize, backgroundStyle } = req.body;

    if (title !== undefined) entry.title = typeof title === 'string' ? title.slice(0, 200) : '';
    if (content !== undefined) entry.content = typeof content === 'string' ? content : '';
    if (mood !== undefined) entry.mood = typeof mood === 'string' ? mood : '';
    if (tags !== undefined) entry.tags = normalizeTags(tags);
    if (fontFamily !== undefined) entry.fontFamily = typeof fontFamily === 'string' ? fontFamily : '';
    if (fontSize !== undefined && Number.isFinite(Number(fontSize))) entry.fontSize = Number(fontSize);
    if (backgroundStyle !== undefined) entry.backgroundStyle = typeof backgroundStyle === 'string' ? backgroundStyle : '';

    await entry.save();

    res.json({ success: true, message: 'Entry updated! ✨', entry });
  } catch (error) {
    return handleEntryError(res, error, 'Update entry error');
  }
};

// @desc    Delete a diary entry
// @route   DELETE /api/entries/:id
// @access  Private
const deleteEntry = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid entry ID.' });
    }

    const entry = await DiaryEntry.findOneAndDelete({ _id: req.params.id, userId: req.user.id });

    if (!entry) {
      return res.status(404).json({ success: false, message: 'Entry not found.' });
    }

    res.json({ success: true, message: 'Entry deleted.' });
  } catch (error) {
    return handleEntryError(res, error, 'Delete entry error');
  }
};

// @desc    Get dates with entries (for calendar highlight)
// @route   GET /api/entries/dates
// @access  Private
const getEntryDates = async (req, res) => {
  try {
    const { month, year } = req.query;
    let query = { userId: req.user.id };

    if (month && year) {
      const monthPadded = String(month).padStart(2, '0');
      query.date = { $regex: `^${escapeRegex(year)}-${escapeRegex(monthPadded)}` };
    }

    const entries = await DiaryEntry.find(query).select('date mood -_id');
    res.json({ success: true, entries });
  } catch (error) {
    return handleEntryError(res, error, 'Get entry dates error');
  }
};

// @desc    Get analytics & Year-in-Pixels stats for current user
// @route   GET /api/entries/stats
// @access  Private
const getStats = async (req, res) => {
  try {
    const entries = await DiaryEntry.find({ userId: req.user.id })
      .sort({ date: 1 })
      .select('date mood tags content -_id')
      .lean();

    const moodMap = new Map();
    const tagMap = new Map();
    const dayOfWeekCounts = [0, 0, 0, 0, 0, 0, 0]; // Sun..Sat
    const yearSet = new Set();
    const dateSet = new Set();
    const heatmap = [];

    let totalWords = 0;
    let totalPhotos = 0;

    for (const e of entries) {
      if (!e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
      const wordCount = countWordsFromHtml(e.content);
      const photoCount = countPhotosFromHtml(e.content);
      totalWords += wordCount;
      totalPhotos += photoCount;

      dateSet.add(e.date);
      yearSet.add(Number(e.date.slice(0, 4)));

      const [y, m, d] = e.date.split('-').map(Number);
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      dayOfWeekCounts[dow] += 1;

      if (e.mood) {
        moodMap.set(e.mood, (moodMap.get(e.mood) || 0) + 1);
      }
      if (Array.isArray(e.tags)) {
        for (const t of e.tags) {
          if (t) tagMap.set(t, (tagMap.get(t) || 0) + 1);
        }
      }

      heatmap.push({ date: e.date, mood: e.mood || '', wordCount });
    }

    // Compute longest streak across all dates
    const sortedDates = Array.from(dateSet).sort();
    let longestStreak = 0;
    let run = 0;
    let prev = null;
    for (const dt of sortedDates) {
      if (prev && shiftDateStr(prev, 1) === dt) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prev = dt;
    }

    // Compute current streak relative to client's local "today" if provided
    const todayParam = typeof req.query.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.today)
      ? req.query.today
      : new Date().toISOString().slice(0, 10);

    let currentStreak = 0;
    const yesterday = shiftDateStr(todayParam, -1);
    let cursor = dateSet.has(todayParam) ? todayParam : (dateSet.has(yesterday) ? yesterday : null);
    while (cursor && dateSet.has(cursor)) {
      currentStreak += 1;
      cursor = shiftDateStr(cursor, -1);
    }

    const moodCounts = Array.from(moodMap.entries())
      .map(([mood, count]) => ({ mood, count }))
      .sort((a, b) => b.count - a.count);

    const tagCounts = Array.from(tagMap.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);

    const years = Array.from(yearSet).sort((a, b) => b - a);
    const currentYear = Number(todayParam.slice(0, 4));
    if (!years.includes(currentYear)) years.unshift(currentYear);

    res.json({
      success: true,
      stats: {
        totalEntries: heatmap.length,
        totalWords,
        totalPhotos,
        currentStreak,
        longestStreak,
        moodCounts,
        tagCounts,
        dayOfWeekCounts,
        heatmap,
        years,
      },
    });
  } catch (error) {
    return handleEntryError(res, error, 'Get stats error');
  }
};

module.exports = { getEntries, getEntry, getEntryByDate, createEntry, updateEntry, deleteEntry, getEntryDates, getStats };
