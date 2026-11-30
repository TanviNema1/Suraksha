const TOKEN_KEY = 'suraksha_jwt';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  if (res.status === 401) {
    clearToken();
    throw new Error('Session expired. Please sign in again.');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request('/api/auth/me'),
  getEvents: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, v);
    });
    return request(`/api/events?${qs.toString()}`);
  },
  acknowledgeEvent: (id, note = '', falseAlarm = false) =>
    request(`/api/events/${id}/acknowledge`, {
      method: 'POST',
      body: JSON.stringify({ note, false_alarm: falseAlarm }),
    }),
  getStats: () => request('/api/stats'),
  getDevices: () => request('/api/devices'),
  addDevice: (device_id, location_name) =>
    request('/api/devices', {
      method: 'POST',
      body: JSON.stringify({ device_id, location_name }),
    }),
  rotateDeviceKey: (device_id) =>
    request(`/api/devices/${device_id}/rotate-key`, { method: 'POST' }),
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getContacts: () => request('/api/contacts'),
  addContact: (payload) =>
    request('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteContact: (id) =>
    request(`/api/contacts/${id}`, { method: 'DELETE' }),
};

export function createWebSocket(onMessage, onStatusChange) {
  const token = getToken();
  if (!token) return null;

  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const wsUrl = `${proto}://${window.location.host}/ws?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => onStatusChange?.('connected');
  ws.onclose = () => onStatusChange?.('disconnected');
  ws.onerror = () => onStatusChange?.('error');
  ws.onmessage = (evt) => {
    try {
      const data = JSON.parse(evt.data);
      onMessage?.(data);
    } catch {
      // ignore malformed messages
    }
  };
  return ws;
}
