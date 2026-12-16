const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'wg_auth_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (response.status === 401 && !path.startsWith('/api/auth/login')) {
    clearToken();
  }

  if (!response.ok) {
    const message = data?.error || response.statusText || 'Request failed';
    throw new Error(message);
  }

  return data;
}

export const api = {
  login: (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  listInstances: () => request('/api/instances'),
  createInstance: (body) =>
    request('/api/instances', { method: 'POST', body: JSON.stringify(body) }),
  getInstance: (id) => request(`/api/instances/${id}`),
  syncInstance: (id) => request(`/api/instances/${id}/sync`, { method: 'POST' }),
  reconnectInstance: (id) => request(`/api/instances/${id}/reconnect`, { method: 'POST' }),
  deleteInstance: (id) => request(`/api/instances/${id}`, { method: 'DELETE' }),
  listConversations: (id) => request(`/api/instances/${id}/conversations`),
  listMessages: (id, remoteJid) =>
    request(`/api/instances/${id}/messages?remoteJid=${encodeURIComponent(remoteJid)}`),
  sendMessage: (id, body) =>
    request(`/api/instances/${id}/messages`, { method: 'POST', body: JSON.stringify(body) }),
  getBotConfig: (id) => request(`/api/instances/${id}/bot-config`),
  updateBotConfig: (id, body) =>
    request(`/api/instances/${id}/bot-config`, { method: 'PUT', body: JSON.stringify(body) }),
  getLists: (id) => request(`/api/instances/${id}/lists`),
  addWhitelist: (id, jid) =>
    request(`/api/instances/${id}/whitelist`, { method: 'POST', body: JSON.stringify({ jid }) }),
  removeWhitelist: (id, entryId) =>
    request(`/api/instances/${id}/whitelist/${entryId}`, { method: 'DELETE' }),
  addBlacklist: (id, jid) =>
    request(`/api/instances/${id}/blacklist`, { method: 'POST', body: JSON.stringify({ jid }) }),
  removeBlacklist: (id, entryId) =>
    request(`/api/instances/${id}/blacklist/${entryId}`, { method: 'DELETE' }),
  listPaused: (id) => request(`/api/instances/${id}/paused-chats`),
  pauseChat: (id, remoteJid) =>
    request(`/api/instances/${id}/paused-chats`, {
      method: 'POST',
      body: JSON.stringify({ remoteJid }),
    }),
  resumeChat: (id, remoteJid) =>
    request(`/api/instances/${id}/paused-chats?remoteJid=${encodeURIComponent(remoteJid)}`, {
      method: 'DELETE',
    }),
  listModels: () => request('/api/models'),
  modelSuggestions: () => request('/api/models/suggestions'),
  createModel: (body) => request('/api/models', { method: 'POST', body: JSON.stringify(body) }),
  updateModel: (id, body) =>
    request(`/api/models/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteModel: (id) => request(`/api/models/${id}`, { method: 'DELETE' }),
  getBotDiagnostics: (id) => request(`/api/instances/${id}/bot-diagnostics`),
  listBotEvents: (id, { limit = 100, level } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (level) params.set('level', level);
    return request(`/api/instances/${id}/bot-events?${params}`);
  },
  clearBotEvents: (id) => request(`/api/instances/${id}/bot-events`, { method: 'DELETE' }),
};
