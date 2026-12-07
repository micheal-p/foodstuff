import { useEffect, useRef, useState } from 'react';
import { Crosshair, MapPin } from 'lucide-react';

/**
 * Map with a pin fixed in the middle: the customer drags the map until the pin sits on their gate.
 * Leaflet + OpenStreetMap tiles (free). For heavy traffic set VITE_MAP_TILES to a tile provider
 * (MapTiler, Stadia, your own server): OSM's public tiles are for light use only.
 */
const TILES = import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export default function PinMap({ lat, lng, zoom = 16, onMove, onLocate, locating, height = 240 }) {
  const box = useRef(null);
  const map = useRef(null);
  const quiet = useRef(false); // true while we move the map ourselves
  const cb = useRef(onMove); cb.current = onMove;
  const [moving, setMoving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([{ default: L }]) => {
      if (!alive || !box.current) return;
      const m = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: 'center', touchZoom: 'center', doubleClickZoom: 'center' })
        .setView([lat, lng], zoom);
      L.tileLayer(TILES, { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m);
      m.on('movestart', () => { if (!quiet.current) setMoving(true); });
      m.on('moveend', () => {
        setMoving(false);
        if (quiet.current) { quiet.current = false; return; }
        const c = m.getCenter();
        cb.current?.({ lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) });
      });
      map.current = m;
    }).catch(() => setFailed(true));
    return () => { alive = false; map.current?.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A new search result / GPS fix: fly there without counting it as the customer's own move.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const c = m.getCenter();
    if (Math.abs(c.lat - lat) > 1e-5 || Math.abs(c.lng - lng) > 1e-5) { quiet.current = true; m.setView([lat, lng], Math.max(m.getZoom(), zoom)); }
  }, [lat, lng]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return null;
  return (
    <div className="pinmap" style={{ height }}>
      <div ref={box} className="pinmap-map" role="application" aria-label="Map. Drag to put the pin on your exact location." />
      <span className={`pinmap-pin ${moving ? 'up' : ''}`} aria-hidden="true"><MapPin size={38} strokeWidth={2.2} /></span>
      {onLocate && (
        <button type="button" className="pinmap-locate" onClick={onLocate} disabled={locating} aria-label="Go to my current location"><Crosshair size={18} /></button>
      )}
    </div>
  );
}
