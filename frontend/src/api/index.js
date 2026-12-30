import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor — attach JWT
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('kitty_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 only for expired/invalid sessions,
// NOT for wrong password on login/signup or wrong PIN on verify-pin
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    const isAuthAttempt =
      url.includes('/auth/login') ||
      url.includes('/auth/signup') ||
      url.includes('/auth/verify-pin');

    if (error.response?.status === 401 && !isAuthAttempt) {
      localStorage.removeItem('kitty_token');
      localStorage.removeItem('kitty_user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    // Friendly message when the backend is waking up or unreachable
    if (!error.response && error.code !== 'ERR_CANCELED') {
      error.friendlyMessage =
        error.code === 'ECONNABORTED'
          ? 'Server took too long to respond. It may be waking up — please try again.'
          : 'Cannot reach the server. Please check your connection and try again.';
    }
    return Promise.reject(error);
  }
);

// ─── Auth API ─────────────────────────────────────────────────────────────
export const authAPI = {
  signup: (data) => api.post('/auth/signup', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updatePreferences: (preferences) => api.put('/auth/preferences', { preferences }),
  setPin: (pin) => api.put('/auth/pin', { pin }),
  verifyPin: (pin) => api.post('/auth/verify-pin', { pin }),
};

// ─── Entries API ───────────────────────────────────────────────────────────
export const entriesAPI = {
  getAll: (params) => api.get('/entries', { params }),
  getById: (id) => api.get(`/entries/${id}`),
  getByDate: (date) => api.get(`/entries/date/${date}`),
  getDates: (params) => api.get('/entries/dates', { params }),
  getStats: (params) => api.get('/entries/stats', { params }),
  create: (data) => api.post('/entries', data),
  update: (id, data) => api.put(`/entries/${id}`, data),
  delete: (id) => api.delete(`/entries/${id}`),
};

export default api;
