const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const DiaryEntry = require('../models/DiaryEntry');

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
    const { month, year, search, includeContent } = req.query;
    let query = { userId: req.user.id };

    // Filter by month/year
    if (month && year) {
      const monthPadded = String(month).padStart(2, '0');
      query.date = { $regex: `^${escapeRegex(year)}-${escapeRegex(monthPadded)}` };
    } else if (year) {
      query.date = { $regex: `^${escapeRegex(year)}` };
    }

    // Search by title or content (escape special regex chars so '(' or '[' never 500s)
    if (search && String(search).trim()) {
      const safeSearch = escapeRegex(String(search).trim());
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { content: { $regex: safeSearch, $options: 'i' } },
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
      tags: Array.isArray(tags) ? tags : [],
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
    if (tags !== undefined) entry.tags = Array.isArray(tags) ? tags : [];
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

module.exports = { getEntries, getEntry, getEntryByDate, createEntry, updateEntry, deleteEntry, getEntryDates };
