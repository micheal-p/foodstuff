/**
 * "Add Foodstuff to your phone": Android/Chrome give us an install event we can trigger from a button;
 * iPhone/iPad need the Share → Add to Home Screen steps. We keep the person's choice so we ask once.
 */
const KEY = 'fs_install'; // 'web' = keep using the website (never ask), 'installed', or a "later" timestamp
let deferred = null;
const listeners = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; save('installed'); listeners.forEach((f) => f()); });
}

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
export const isIos = () => /iphone|ipad|ipod/i.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1); // iPadOS says "Mac"
export const isAndroid = () => /android/i.test(ua());
export const inAppBrowser = () => /FBAN|FBAV|Instagram|Line\/|TikTok|Snapchat|Twitter/i.test(ua());
export const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true);
/** Phones and tablets (touch screens), not laptops. */
export const isMobileOrTablet = () => isIos() || isAndroid() || (window.matchMedia?.('(pointer: coarse)').matches && window.innerWidth <= 1366);

export const canPrompt = () => !!deferred;
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

function save(v) { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } }
function read() { try { return localStorage.getItem(KEY); } catch { return 'web'; } }

/** Should we show the prompt on its own? Only on phones/tablets, not installed, not refused. */
export function shouldAsk() {
  if (isStandalone() || !isMobileOrTablet()) return false;
  const v = read();
  if (v === 'web' || v === 'installed') return false;
  if (v && /^\d+$/.test(v) && Date.now() - Number(v) < 7 * 86400e3) return false; // "Not now": ask again in a week
  return true;
}
export const keepWeb = () => save('web');
export const later = () => save(String(Date.now()));

/** Show the browser's own install dialog (Android / Chrome / Edge). */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  if (outcome === 'accepted') save('installed');
  return outcome;
}
