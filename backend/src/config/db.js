const mongoose = require('mongoose');

let connectPromise = null;
let retryTimer = null;
let retryDelayMs = 3000;
let listenersAttached = false;

const isDBConnected = () => mongoose.connection.readyState === 1;

const scheduleReconnect = () => {
  if (retryTimer || isDBConnected()) return;
  const delay = retryDelayMs;
  retryDelayMs = Math.min(retryDelayMs * 2, 30000);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectDB().catch(() => {});
  }, delay);
  if (retryTimer.unref) retryTimer.unref();
};

const attachListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    retryDelayMs = 3000;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    console.log(`✅ MongoDB Connected: ${mongoose.connection.host}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('⚠️ MongoDB disconnected. Scheduling reconnect...');
    scheduleReconnect();
  });

  mongoose.connection.on('error', (err) => {
    console.error(`❌ MongoDB Error: ${err.message}`);
  });
};

const connectDB = async () => {
  if (isDBConnected()) return mongoose.connection;
  if (connectPromise) return connectPromise;

  if (!process.env.MONGO_URI) {
    console.error('❌ MONGO_URI is not set in environment variables!');
    return null;
  }

  attachListeners();

  connectPromise = mongoose
    .connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10,
    })
    .then((conn) => {
      connectPromise = null;
      return conn;
    })
    .catch((error) => {
      connectPromise = null;
      console.error(`❌ MongoDB Connection Error: ${error.message}`);
      scheduleReconnect();
      return null;
    });

  return connectPromise;
};

// Ensures DB is connected before serving an API request (recovers lazily after sleep/blips)
const ensureDB = async () => {
  if (isDBConnected()) return true;
  await connectDB();
  return isDBConnected();
};

module.exports = connectDB;
module.exports.ensureDB = ensureDB;
module.exports.isDBConnected = isDBConnected;
