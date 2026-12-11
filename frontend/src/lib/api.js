// Thin client for the PHP API. In development Vite proxies /api to the PHP server.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'fs_token';

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t) => { cache.clear(); try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } },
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
    if (res.status === 503 && data.maintenance) window.dispatchEvent(new Event('fs:maintenance'));
    throw new ApiError(res.status, data.message || 'Something went wrong.', data.errors || {});
  }
  return data;
}

/*
 * Page data kept in memory for this visit, so going back to a page (or opening one we fetched ahead
 * on hover / touch) shows instantly while a fresh copy loads in the background.
 * Keyed by the signed-in account, so one person never sees another's data.
 */
const cache = new Map();
const MAX_CACHED = 80;
const cacheKey = (path) => `${(tokenStore.get() || '').slice(-12)}|${path}`;
export const cached = (path) => cache.get(cacheKey(path))?.data;
export function remember(path, data) {
  cache.delete(cacheKey(path));
  cache.set(cacheKey(path), { data, at: Date.now() });
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
}
export const forgetAll = () => cache.clear();
const inflight = new Map();

/** Fetch a page's data ahead of time (e.g. when a finger touches a product card). */
export function prefetch(path) {
  const k = cacheKey(path);
  const hit = cache.get(k);
  if ((hit && Date.now() - hit.at < 30_000) || inflight.has(k)) return;
  inflight.set(k, api(path).then((d) => remember(path, d)).catch(() => {}).finally(() => inflight.delete(k)));
}

export const naira = (n) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');

/** Delete from the back office after a confirm. Resolves to a message, or null if cancelled. */
export async function confirmDelete(url, what) {
  if (!window.confirm(`Delete ${what}?\n\nIf it has past orders it is hidden instead, so receipts stay correct.`)) return null;
  const r = await api(url, { method: 'DELETE' });
  return r.result === 'archived' ? `${what} has past orders, so it was hidden instead of deleted.` : `${what} deleted.`;
}

export const initials = (name = '') => (name.match(/\p{L}[\p{L}'’-]*/gu) || []).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';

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
/** "₦5,000 – ₦7,000" for a market price range (perishables), else the one price. */
export const priceText = (x) => (x?.price_min && x.price_min < x.price ? `${naira(x.price_min)} – ${naira(x.price)}` : naira(x?.price));

export function deliverySlots() {
  // Same rule as the server (Orders::slots): before 2pm Lagos time, same day; after that, tomorrow morning.
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Africa/Lagos' }).format(new Date()));
  return (hour < 14 ? ['Today (same day)', 'Tomorrow morning'] : ['Tomorrow morning']).map((value) => ({ value }));
}
