import { api } from './api';

/** Free address search + "use my location" (OpenStreetMap via our API: /api/geo/*). */
export const searchPlaces = (q, state, signal) =>
  api(`/geo/search?q=${encodeURIComponent(q)}${state ? `&state=${encodeURIComponent(state)}` : ''}`, { signal }).then((d) => d.results);

export function currentPlace() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Your browser can’t share your location.')); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => api(`/geo/reverse?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}`)
        .then((d) => (d.place?.state ? resolve(d.place) : reject(new Error('We couldn’t work out your address. Please search instead.'))))
        .catch(() => reject(new Error('We couldn’t look up your location. Please search instead.'))),
      (err) => reject(new Error(err.code === 1 ? 'Location permission was blocked. Allow it in your browser, or search instead.' : 'We couldn’t get your location. Please search instead.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });
}
