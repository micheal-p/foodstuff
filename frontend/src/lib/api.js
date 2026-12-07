// Thin client for the PHP API. In development Vite proxies /api to the PHP server.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'fs_token';

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } },
};

export class ApiError extends Error {
  constructor(status, message, errors = {}) { super(message); this.status = status; this.errors = errors; }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function api(path, { method = 'GET', body, form, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'Can’t reach Foodstuff right now. Check your connection and try again.');
  }
  let data;
  try { data = await res.json(); } catch (e) {
    if (e.name === 'AbortError') throw e; // the request was cancelled while reading: never treat as empty data
    if (res.ok) throw new ApiError(res.status, 'Something went wrong. Please try again.');
    data = {};
  }
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, data.message || 'Something went wrong.', data.errors || {});
  }
  return data;
}

export const naira = (n) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T'));
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
}

export function clock(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T'));
  return d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(' ', '');
}

export function dateLabel(iso) {
  if (!iso) return '';
  return new Date(iso.replace(' ', 'T')).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Delivery slots for the next three days. */
export function deliverySlots() {
  const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return d; };
  const fmt = (d) => d.toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric' });
  const hour = new Date().getHours();
  const slots = [];
  if (hour < 16) slots.push({ day: 'Today', time: '6–8pm' });
  slots.push({ day: 'Tomorrow', time: '9am–12pm' }, { day: 'Tomorrow', time: '4–7pm' }, { day: fmt(day(2)), time: 'Any time' });
  return slots.map((s) => ({ ...s, value: `${s.day}, ${s.time}` }));
}
