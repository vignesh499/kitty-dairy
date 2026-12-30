require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const { ensureDB, isDBConnected } = require('./src/config/db');
const authRoutes = require('./src/routes/authRoutes');
const entriesRoutes = require('./src/routes/entriesRoutes');

// Connect to MongoDB (auto-retries on transient errors)
connectDB();

const app = express();

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Serve uploaded background images
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── Health check (doesn't require DB to be ready) ──────────────────────────
app.get('/api/health', (req, res) => {
  const connected = isDBConnected();
  res.status(connected ? 200 : 503).json({
    success: connected,
    db: connected ? 'connected' : 'disconnected',
    message: connected
      ? "Kitty's Diary API is running 💖"
      : 'Database is currently unavailable. Please check MongoDB Atlas.',
    timestamp: new Date(),
  });
});

// ─── Ensure DB is connected before API routes ───────────────────────────────
app.use('/api', async (req, res, next) => {
  if (isDBConnected()) return next();
  const ready = await ensureDB();
  if (!ready) {
    return res.status(503).json({
      success: false,
      message: 'Database is temporarily unavailable (it may be waking up or paused). Please try again in a moment.',
    });
  }
  next();
});

// ─── Routes ─────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/entries', entriesRoutes);

// ─── 404 Handler ────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.' });
});

// ─── Global Error Handler ────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.stack || err.message);

  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'Entry is too large to save. Try removing or resizing a photo.',
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid request payload.',
    });
  }
  if (err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message;
    return res.status(400).json({
      success: false,
      message: firstMsg || 'Validation failed.',
    });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid identifier.',
    });
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

// ─── Start Server ────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📖 Environment: ${process.env.NODE_ENV || 'development'}`);
});

const shutdown = () => {
  server.close(() => {
    mongoose.connection.close(false).finally(() => process.exit(0));
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = app;
