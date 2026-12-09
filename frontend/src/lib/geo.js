import { api } from './api';

/** Free address search + "use my location" (OpenStreetMap via our API: /api/geo/*). */
export const searchPlaces = (q, state, signal) =>
  api(`/geo/search?q=${encodeURIComponent(q)}${state ? `&state=${encodeURIComponent(state)}` : ''}`, { signal }).then((d) => d.results);

const fail = (code, message) => Object.assign(new Error(message), { code });

/** The browser's location permission: 'granted' | 'denied' | 'prompt', or null if the browser won't say (older Safari). */
export async function locationPermission() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return null; }
}

/** Calls fn when location permission changes (e.g. the customer allowed it in settings). Returns an unsubscribe. */
export function onPermissionChange(fn) {
  let status; let stopped = false;
  navigator.permissions?.query({ name: 'geolocation' }).then((s) => { if (stopped) return; status = s; s.onchange = () => fn(s.state); }).catch(() => {});
  return () => { stopped = true; if (status) status.onchange = null; };
}

/** The customer's address from GPS. Errors carry .code: 'denied' | 'off' | 'lookup' | 'unsupported'. */
export function currentPlace() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(fail('unsupported', 'Your browser can’t share your location. Please search instead.')); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => api(`/geo/reverse?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}`)
        .then((d) => (d.place?.state ? resolve(d.place)
          : reject(fail('lookup', 'We found you, but you look outside our delivery areas. Search your area to check.'))))
        .catch(() => reject(fail('lookup', 'We couldn’t look up your location. Please search instead.'))),
      (err) => reject(err.code === 1 ? fail('denied', 'Location is blocked for Foodstuff.')
        : fail('off', err.code === 2 ? 'Your device’s location seems to be off.' : 'Finding you took too long.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });
}

/** Step-by-step help to turn location back on, for the customer's own phone or browser. */
export function locationSteps(code) {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const chromeIos = ios && /CriOS/.test(ua);
  const firefox = /Firefox|FxiOS/.test(ua);
  const safariMac = !ios && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua);
  if (code === 'off') {
    if (ios) return ['Open the Settings app → Privacy & Security → Location Services and turn it on.', 'Come back here and tap Try again.'];
    if (android) return ['Swipe down from the top of your screen and turn on Location.', 'Come back here and tap Try again.'];
    return ['Turn on Location Services in your computer’s settings (Privacy → Location).', 'Come back here and click Try again.'];
  }
  if (chromeIos) return ['Open the Settings app → Chrome → Location → choose While Using the App.', 'Come back to Foodstuff. We’ll find you as soon as it’s on.'];
  if (ios) return ['Tap aA (or the page icon) in the address bar → Website Settings → Location → Allow.',
    'Still blocked? Open the Settings app → Privacy & Security → Location Services → Safari Websites → While Using the App.', 'Come back here. We’ll find you as soon as it’s on.'];
  if (android && firefox) return ['Tap the lock icon left of the web address → turn Location on.', 'Then tap Try again.'];
  if (android) return ['Tap the icon left of the web address (a lock or sliders) → Permissions → Location → Allow.',
    'Make sure your phone’s Location is on too (swipe down from the top).', 'Come back here. We’ll find you as soon as it’s on.'];
  if (firefox) return ['Click the icon left of the web address → next to “Location: Blocked”, click × to clear it.', 'Click Try again and choose Allow.'];
  if (safariMac) return ['In the menu bar choose Safari → Settings → Websites → Location.', 'Set this site to Allow, then click Try again.'];
  return ['Click the icon left of the web address (a lock or sliders) → Site settings, or the Location icon.', 'Set Location to Allow. We’ll find you as soon as it’s on.'];
}
